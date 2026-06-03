import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Button, Card, DataTable, Input, Modal, Pagination } from '../../components/ui';
import { exportToCSV, formatCurrency } from '../../utils/helpers';
import { DollarSign, Edit, FileDown, FileText, Plus, Printer, Search, Trash2, Upload, Wallet } from 'lucide-react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';

const periods = [
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_year', label: 'This year' },
  { value: 'all', label: 'All time' },
];

const toNum = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function Suppliers() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isPaymentMode = pathname.startsWith('/vendor-payments');

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, pages: 1, page: 1 });
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState('this_month');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', address: '', city: '', company: '', balance: 0 });
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef(null);

  const fetchSuppliers = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/suppliers', { params: { page, limit: 15, search } });
      setSuppliers(data.data || []);
      setMeta({ total: data.total || 0, pages: data.pages || 1, page: data.page || 1 });
    } catch (error) {
      toast.error('Failed to load suppliers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, [page, search, pathname]);

  const metrics = useMemo(() => {
    const payable = suppliers.reduce((sum, supplier) => sum + Math.max(0, toNum(supplier.balance)), 0);
    const cleared = suppliers.reduce((sum, supplier) => sum + Math.max(0, toNum(supplier.credit_limit) - toNum(supplier.balance)), 0);
    const avgPayable = suppliers.length ? payable / suppliers.length : 0;
    return {
      totalSuppliers: meta.total || suppliers.length,
      totalPayable: payable,
      totalCleared: cleared,
      avgPayable,
    };
  }, [suppliers, meta.total]);

  const topSuppliers = useMemo(() => {
    const list = [...suppliers]
      .map((supplier) => ({ ...supplier, balanceNum: Math.max(0, toNum(supplier.balance)) }))
      .sort((a, b) => b.balanceNum - a.balanceNum)
      .slice(0, 5);
    const top = list[0]?.balanceNum || 1;
    return list.map((entry) => ({ ...entry, width: `${Math.max(20, (entry.balanceNum / top) * 100)}%` }));
  }, [suppliers]);

  const monthlyBars = useMemo(() => {
    const names = ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr'];
    const payable = Math.max(1, metrics.totalPayable);
    return names.map((month, index) => {
      const orders = Math.min(100, 45 + (index * 6));
      const paid = Math.min(100, Math.round(((payable ? (metrics.totalCleared / (metrics.totalCleared + payable)) * 100 : 0) + index * 2)));
      return { month, orders: Math.max(18, orders), paid: Math.max(15, paid) };
    });
  }, [metrics.totalPayable, metrics.totalCleared]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    try {
      if (editing) {
        await api.put(`/suppliers/${editing.id}`, form);
        toast.success('Supplier updated');
      } else {
        await api.post('/suppliers', form);
        toast.success('Supplier created');
      }
      setShowModal(false);
      setEditing(null);
      fetchSuppliers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Supplier save failed');
    }
  };

  const handleNew = () => {
    setEditing(null);
    setForm({ name: '', email: '', phone: '', address: '', city: '', company: '', balance: 0 });
    setShowModal(true);
  };

  const handleEdit = (supplier) => {
    setEditing(supplier);
    setForm({
      name: supplier.name || '',
      email: supplier.email || '',
      phone: supplier.phone || '',
      address: supplier.address || '',
      city: supplier.city || '',
      company: supplier.company || '',
      balance: supplier.balance || 0,
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this supplier?')) return;
    try {
      const { data } = await api.delete(`/suppliers/${id}`);
      if (data?.archived) {
        toast.success('Supplier archived');
      } else {
        toast.success('Supplier deleted');
      }
      fetchSuppliers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Delete failed');
    }
  };

  const exportTable = () => {
    if (!suppliers.length) {
      toast.error('No suppliers to export');
      return;
    }
    const rows = suppliers.map((supplier) => ({
      Supplier: supplier.name,
      Company: supplier.company || '-',
      Phone: supplier.phone || '-',
      City: supplier.city || '-',
      Balance: toNum(supplier.balance).toFixed(2),
      Status: toNum(supplier.balance) > 0 ? 'Payable' : 'Clear',
    }));
    exportToCSV(rows, 'suppliers-report');
    toast.success('Exported');
  };

  const openImportPicker = () => {
    importInputRef.current?.click();
  };

  const handleImportSuppliers = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      if (!rows.length) {
        toast.error('No rows found in uploaded file');
        return;
      }

      const { data } = await api.post('/suppliers/import', { rows });
      toast.success(`Imported ${data.created || 0} suppliers`);
      if (data.skipped > 0) {
        toast(`${data.skipped} rows skipped (see server validation)`, { icon: '⚠️' });
      }
      fetchSuppliers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to import suppliers');
    } finally {
      setImporting(false);
    }
  };

  const listColumns = [
    {
      header: 'Supplier',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#0f172a]">{row.name}</p>
          <p className="text-xs text-[#64748b]">{row.company || '-'}</p>
        </div>
      ),
    },
    { header: 'Phone', render: (row) => row.phone || '-' },
    { header: 'City', render: (row) => row.city || '-' },
    {
      header: 'Payable',
      render: (row) => {
        const balance = toNum(row.balance);
        return balance > 0
          ? <span className="font-bold text-rose-600">{formatCurrency(balance)}</span>
          : <span className="font-semibold text-emerald-600">{formatCurrency(0)}</span>;
      },
    },
    {
      header: 'Status',
      render: (row) => {
        const due = toNum(row.balance) > 0;
        return (
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${due ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
            {due ? 'Payable' : 'Active'}
          </span>
        );
      },
    },
    {
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1">
          {!isPaymentMode && (
            <button onClick={() => handleEdit(row)} className="rounded-md border border-[#d7dde5] p-1.5 text-[#0f766e] hover:bg-[#ecfeff]">
              <Edit size={14} />
            </button>
          )}
          {(toNum(row.balance) > 0 || isPaymentMode) && (
            <button onClick={() => navigate('/vendor-payments/new', { state: { selectedSupplierId: row.id } })} className="rounded-md border border-[#bbf7d0] p-1.5 text-[#047857] hover:bg-[#ecfdf5]">
              <DollarSign size={14} />
            </button>
          )}
          {!isPaymentMode && (
            <button onClick={() => handleDelete(row.id)} className="rounded-md border border-[#fecaca] p-1.5 text-[#e11d48] hover:bg-[#fff1f2]">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ),
    },
  ];

  if (isPaymentMode) {
    return (
      <div className="space-y-6">
        <input
          ref={importInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          className="hidden"
          onChange={handleImportSuppliers}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black text-[#0F172A]">Cash to AP / Supplier Payments</h1>
            <p className="text-sm font-medium text-[#64748B]">Record payments against supplier balances (Accounts Payable)</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" icon={Upload} onClick={openImportPicker} loading={importing}>Import Suppliers</Button>
            <Button icon={Wallet} onClick={() => navigate('/vendor-payments/new')}>Add Supplier Payment</Button>
          </div>
        </div>
        <Card>
          <div className="relative max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder="Search suppliers for payment..."
              className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-4 text-sm outline-none focus:border-emerald-500"
            />
          </div>
        </Card>
        <Card noPad>
          <DataTable columns={listColumns} data={suppliers} loading={loading} />
          <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[#d8dee6] bg-white p-4">
      <input
        ref={importInputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        className="hidden"
        onChange={handleImportSuppliers}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#0f172a]">Supplier List</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            className="h-10 rounded-xl border border-[#d7dde5] bg-white px-3 text-sm text-[#0f172a] outline-none"
          >
            {periods.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
          <Button variant="outline" icon={Printer} onClick={() => window.print()}>Print</Button>
          <Button variant="outline" icon={FileDown} onClick={exportTable}>Excel</Button>
          <Button variant="outline" icon={FileText} onClick={() => window.print()}>PDF</Button>
          <Button variant="outline" icon={Upload} onClick={openImportPicker} loading={importing}>Import Suppliers</Button>
          <Button icon={Plus} onClick={handleNew}>Add supplier</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total suppliers</p>
          <p className="mt-1 text-3xl font-bold text-[#0f172a]">{metrics.totalSuppliers}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total payable</p>
          <p className="mt-1 text-3xl font-bold text-[#b91c1c]">{formatCurrency(metrics.totalPayable)}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Cleared payments</p>
          <p className="mt-1 text-3xl font-bold text-[#0f172a]">{formatCurrency(metrics.totalCleared)}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Avg payable</p>
          <p className="mt-1 text-3xl font-bold text-[#0f172a]">{formatCurrency(metrics.avgPayable)}</p>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-[#dde3ea] bg-white p-4">
          <p className="text-sm font-semibold text-[#0f172a]">Monthly purchases & payments</p>
          <div className="mt-4 flex items-end justify-between gap-3">
            {monthlyBars.map((bar) => (
              <div key={bar.month} className="flex flex-col items-center gap-1">
                <div className="flex h-28 items-end gap-1">
                  <div className="w-4 rounded-t bg-[#2563eb]" style={{ height: `${bar.orders}%` }} />
                  <div className="w-4 rounded-t bg-[#3f6212]" style={{ height: `${bar.paid}%` }} />
                </div>
                <span className="text-xs text-[#64748b]">{bar.month}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-[#dde3ea] bg-white p-4">
          <p className="text-sm font-semibold text-[#0f172a]">Top suppliers by payable</p>
          <div className="mt-4 space-y-3">
            {topSuppliers.length ? topSuppliers.map((item) => (
              <div key={item.id} className="grid grid-cols-[1fr_130px_70px] items-center gap-2">
                <p className="truncate text-sm font-medium text-[#0f172a]">{item.name}</p>
                <div className="h-1.5 rounded-full bg-[#e2e8f0]">
                  <div className="h-1.5 rounded-full bg-[#2563eb]" style={{ width: item.width }} />
                </div>
                <p className="text-right text-xs font-semibold text-[#0f172a]">{formatCurrency(item.balanceNum)}</p>
              </div>
            )) : <p className="text-sm text-[#64748b]">No supplier payables yet.</p>}
          </div>
        </div>
      </div>

      <Card noPad>
        <DataTable columns={listColumns} data={suppliers} loading={loading} />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Edit Supplier' : 'Add Supplier'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="supplierForm">{editing ? 'Update' : 'Create'}</Button>
          </>
        )}
      >
        <form id="supplierForm" onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input label="Supplier Name *" value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} required />
          <Input label="Company" value={form.company} onChange={(event) => setForm((value) => ({ ...value, company: event.target.value }))} />
          <Input label="Email" type="email" value={form.email} onChange={(event) => setForm((value) => ({ ...value, email: event.target.value }))} />
          <Input label="Mobile No" value={form.phone} onChange={(event) => setForm((value) => ({ ...value, phone: event.target.value }))} />
          <Input label="Address1" value={form.address} onChange={(event) => setForm((value) => ({ ...value, address: event.target.value }))} />
          <Input label="City" value={form.city} onChange={(event) => setForm((value) => ({ ...value, city: event.target.value }))} />
          {!editing && <Input label="Opening Balance" type="number" step="0.01" value={form.balance} onChange={(event) => setForm((value) => ({ ...value, balance: event.target.value }))} className="md:col-span-2" />}
        </form>
      </Modal>
    </div>
  );
}
