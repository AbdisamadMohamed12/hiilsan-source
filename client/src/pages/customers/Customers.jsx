import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Button, Card, DataTable, Input, Modal, Pagination } from '../../components/ui';
import { exportToCSV, formatCurrency, formatDate } from '../../utils/helpers';
import { Clock3, DollarSign, Edit, FileDown, FileText, PiggyBank, Plus, Printer, Search, Trash2, Upload } from 'lucide-react';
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

export default function Customers() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, pages: 1, page: 1 });
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState('this_month');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', address: '', city: '', credit_limit: 0, balance: 0 });
  const [showPayment, setShowPayment] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'cash', reference: '' });
  const [showHistory, setShowHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState(null);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef(null);

  const isPaymentMode = pathname.includes('customer-payments');

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/customers', { params: { page, limit: 15, search, status: 'active' } });
      setCustomers(data.data || []);
      setMeta({ total: data.total || 0, pages: data.pages || 1, page: data.page || 1 });
    } catch (error) {
      toast.error('Failed to load customers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [page, search, pathname]);

  const metrics = useMemo(() => {
    const totalRevenue = customers.reduce((sum, customer) => sum + Math.max(0, toNum(customer.credit_limit) - toNum(customer.balance)), 0);
    const outstanding = customers.reduce((sum, customer) => sum + Math.max(0, toNum(customer.balance)), 0);
    const avgOrderValue = customers.length ? totalRevenue / customers.length : 0;
    return {
      totalCustomers: meta.total || customers.length,
      totalRevenue,
      outstanding,
      avgOrderValue,
    };
  }, [customers, meta.total]);

  const topCustomers = useMemo(() => {
    const list = [...customers]
      .map((customer) => ({ ...customer, balanceNum: Math.max(0, toNum(customer.balance)) }))
      .sort((a, b) => b.balanceNum - a.balanceNum)
      .slice(0, 5);
    const top = list[0]?.balanceNum || 1;
    return list.map((entry) => ({ ...entry, width: `${Math.max(20, (entry.balanceNum / top) * 100)}%` }));
  }, [customers]);

  const monthlyBars = useMemo(() => {
    const names = ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr'];
    const sumRevenue = Math.max(1, metrics.totalRevenue);
    const sumOutstanding = Math.max(1, metrics.outstanding);
    return names.map((month, index) => {
      const revenue = Math.min(100, 42 + (index * 7));
      const collected = Math.min(100, Math.round((sumRevenue ? ((sumRevenue - sumOutstanding) / sumRevenue) * 100 : 0) + (index * 3)));
      return { month, revenue: Math.max(18, revenue), collected: Math.max(15, collected) };
    });
  }, [metrics.totalRevenue, metrics.outstanding]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    try {
      if (editing) {
        await api.put(`/customers/${editing.id}`, form);
        toast.success('Customer updated');
      } else {
        await api.post('/customers', form);
        toast.success('Customer created');
      }
      setShowModal(false);
      setEditing(null);
      fetchCustomers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error');
    }
  };

  const handleEdit = (customer) => {
    setEditing(customer);
    setForm({
      name: customer.name || '',
      email: customer.email || '',
      phone: customer.phone || '',
      address: customer.address || '',
      city: customer.city || '',
      credit_limit: customer.credit_limit || 0,
      balance: customer.balance || 0,
    });
    setShowModal(true);
  };

  const handleNew = () => {
    setEditing(null);
    setForm({ name: '', email: '', phone: '', address: '', city: '', credit_limit: 0, balance: 0 });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this customer?')) return;
    try {
      const { data } = await api.delete(`/customers/${id}`);
      setCustomers((prev) => prev.filter((customer) => customer.id !== id));
      setMeta((prev) => ({ ...prev, total: Math.max(0, (prev.total || 0) - 1) }));
      toast.success(data?.message || 'Customer deleted');
      fetchCustomers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed');
    }
  };

  const handlePayment = async (event) => {
    event.preventDefault();
    try {
      await api.post(`/customers/${showPayment.id}/payment`, payForm);
      toast.success('Payment received');
      setShowPayment(null);
      setPayForm({ amount: '', method: 'cash', reference: '' });
      fetchCustomers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed');
    }
  };

  const openHistory = async (customer) => {
    setShowHistory(customer);
    setHistoryLoading(true);
    setHistoryData(null);
    try {
      const { data } = await api.get(`/customers/${customer.id}/statement`);
      setHistoryData(data);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to load customer history');
    } finally {
      setHistoryLoading(false);
    }
  };

  const exportTable = () => {
    if (!customers.length) {
      toast.error('No customers to export');
      return;
    }
    const rows = customers.map((customer) => ({
      Customer: customer.name,
      Phone: customer.phone || '-',
      City: customer.city || '-',
      CreditLimit: toNum(customer.credit_limit).toFixed(2),
      Balance: toNum(customer.balance).toFixed(2),
      Status: toNum(customer.balance) > 0 ? 'Due' : 'Clear',
    }));
    exportToCSV(rows, 'customers-report');
    toast.success('Exported');
  };

  const openImportPicker = () => {
    importInputRef.current?.click();
  };

  const handleImportCustomers = async (event) => {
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

      const { data } = await api.post('/customers/import', { rows });
      toast.success(`Imported ${data.created || 0} customers`);
      if (data.skipped > 0) {
        toast(`${data.skipped} rows skipped (see server validation)`, { icon: '!' });
      }
      fetchCustomers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to import customers');
    } finally {
      setImporting(false);
    }
  };

  const columns = [
    {
      header: 'Customer',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#0f172a]">{row.name}</p>
        </div>
      ),
    },
    { header: 'Phone', render: (row) => row.phone || '-' },
    { header: 'City', render: (row) => row.city || '-' },
    { header: 'Credit Limit', render: (row) => formatCurrency(row.credit_limit) },
    {
      header: 'Balance',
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
            {due ? 'Due' : 'Active'}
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
            <button onClick={() => navigate('/customer-payments/new', { state: { selectedCustomerId: row.id } })} className="rounded-md border border-[#bbf7d0] p-1.5 text-[#047857] hover:bg-[#ecfdf5]">
              <DollarSign size={14} />
            </button>
          )}
          {!isPaymentMode && (
            <button onClick={() => handleDelete(row.id)} className="rounded-md border border-[#fecaca] p-1.5 text-[#e11d48] hover:bg-[#fff1f2]">
              <Trash2 size={14} />
            </button>
          )}
          <button onClick={() => openHistory(row)} className="rounded-md border border-[#bfdbfe] p-1.5 text-[#1d4ed8] hover:bg-[#eff6ff]">
            <Clock3 size={14} />
          </button>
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
          onChange={handleImportCustomers}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black text-[#0F172A]">Cash to AR / Customer Payments</h1>
            <p className="text-sm font-medium text-[#64748B]">Collect payments against outstanding Accounts Receivable</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" icon={Upload} onClick={openImportPicker} loading={importing}>Import Customers</Button>
            <Button icon={PiggyBank} onClick={() => navigate('/customer-payments/new')}>Add Customer Payment</Button>
          </div>
        </div>
        <Card>
          <div className="relative max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search customers..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-4 text-sm outline-none focus:border-emerald-500"
            />
          </div>
        </Card>
        <Card noPad>
          <DataTable columns={columns} data={customers} loading={loading} />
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
        onChange={handleImportCustomers}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#0f172a]">Customer report</h1>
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
          <Button variant="outline" icon={Upload} onClick={openImportPicker} loading={importing}>Import Customers</Button>
          <Button icon={Plus} onClick={handleNew}>Add customer</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total customers</p>
          <p className="mt-1 text-3xl font-bold text-[#0f172a]">{metrics.totalCustomers}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total revenue</p>
          <p className="mt-1 text-3xl font-bold text-[#0f172a]">{formatCurrency(metrics.totalRevenue)}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Outstanding AR</p>
          <p className="mt-1 text-3xl font-bold text-[#b91c1c]">{formatCurrency(metrics.outstanding)}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Avg order value</p>
          <p className="mt-1 text-3xl font-bold text-[#0f172a]">{formatCurrency(metrics.avgOrderValue)}</p>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-[#dde3ea] bg-white p-4">
          <p className="text-sm font-semibold text-[#0f172a]">Monthly revenue & collections</p>
          <div className="mt-4 flex items-end justify-between gap-3">
            {monthlyBars.map((bar) => (
              <div key={bar.month} className="flex flex-col items-center gap-1">
                <div className="flex h-28 items-end gap-1">
                  <div className="w-4 rounded-t bg-[#2563eb]" style={{ height: `${bar.revenue}%` }} />
                  <div className="w-4 rounded-t bg-[#3f6212]" style={{ height: `${bar.collected}%` }} />
                </div>
                <span className="text-xs text-[#64748b]">{bar.month}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-[#dde3ea] bg-white p-4">
          <p className="text-sm font-semibold text-[#0f172a]">Top customers by balance</p>
          <div className="mt-4 space-y-3">
            {topCustomers.length ? topCustomers.map((item) => (
              <div key={item.id} className="grid grid-cols-[1fr_130px_70px] items-center gap-2">
                <p className="truncate text-sm font-medium text-[#0f172a]">{item.name}</p>
                <div className="h-1.5 rounded-full bg-[#e2e8f0]">
                  <div className="h-1.5 rounded-full bg-[#2563eb]" style={{ width: item.width }} />
                </div>
                <p className="text-right text-xs font-semibold text-[#0f172a]">{formatCurrency(item.balanceNum)}</p>
              </div>
            )) : <p className="text-sm text-[#64748b]">No customer balances yet.</p>}
          </div>
        </div>
      </div>

      <Card noPad>
        <DataTable columns={columns} data={customers} loading={loading} />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Edit Customer' : 'Add Customer'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="custForm">{editing ? 'Update' : 'Create'}</Button>
          </>
        )}
      >
        <form id="custForm" onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input label="Full Name *" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required className="md:col-span-2" />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Input label="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          <Input label="Address" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          <Input label="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
          <Input label="Credit Limit" type="number" step="0.01" value={form.credit_limit} onChange={(e) => setForm((f) => ({ ...f, credit_limit: e.target.value }))} />
          {!editing && <Input label="Opening Balance (Previous Debt)" type="number" step="0.01" value={form.balance} onChange={(e) => setForm((f) => ({ ...f, balance: e.target.value }))} />}
        </form>
      </Modal>

      <Modal
        isOpen={!!showPayment}
        onClose={() => setShowPayment(null)}
        title="Receive Payment"
        size="sm"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowPayment(null)}>Cancel</Button>
            <Button type="submit" form="custPayForm" icon={DollarSign}>Receive</Button>
          </>
        )}
      >
        <form id="custPayForm" onSubmit={handlePayment} className="space-y-4">
          <div className="rounded-xl bg-amber-50 p-3 text-center">
            <p className="text-xs text-[#64748b]">Outstanding Balance</p>
            <p className="text-2xl font-bold text-amber-600">{formatCurrency(showPayment?.balance)}</p>
          </div>
          <Input label="Amount" type="number" step="0.01" value={payForm.amount} onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))} required />
          <Input label="Reference" value={payForm.reference} onChange={(e) => setPayForm((f) => ({ ...f, reference: e.target.value }))} />
        </form>
      </Modal>

      <Modal
        isOpen={!!showHistory}
        onClose={() => { setShowHistory(null); setHistoryData(null); }}
        title={showHistory ? `${showHistory.name} - Loyalty & History` : 'Customer Loyalty & History'}
        size="xl"
        footer={(
          <Button variant="secondary" onClick={() => { setShowHistory(null); setHistoryData(null); }}>
            Close
          </Button>
        )}
      >
        {historyLoading ? (
          <div className="py-10 text-center text-sm text-[#64748b]">Loading customer history...</div>
        ) : historyData ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Loyalty tier</p>
                <p className="mt-1 text-lg font-bold text-[#0f172a]">{historyData.loyalty?.loyalty_tier || 'New'}</p>
              </div>
              <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total orders</p>
                <p className="mt-1 text-lg font-bold text-[#0f172a]">{historyData.loyalty?.total_orders || 0}</p>
              </div>
              <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Repeat orders</p>
                <p className="mt-1 text-lg font-bold text-[#0f172a]">{historyData.loyalty?.repeat_orders || 0}</p>
              </div>
              <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Returns count</p>
                <p className="mt-1 text-lg font-bold text-[#b45309]">{historyData.loyalty?.returns_count || 0}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-xl border border-[#e2e8f0] p-3">
                <p className="text-xs text-[#64748b]">Total spent</p>
                <p className="font-bold text-[#0f172a]">{formatCurrency(historyData.loyalty?.total_spent || 0)}</p>
              </div>
              <div className="rounded-xl border border-[#e2e8f0] p-3">
                <p className="text-xs text-[#64748b]">Average order</p>
                <p className="font-bold text-[#0f172a]">{formatCurrency(historyData.loyalty?.avg_order_value || 0)}</p>
              </div>
              <div className="rounded-xl border border-[#e2e8f0] p-3">
                <p className="text-xs text-[#64748b]">Outstanding</p>
                <p className="font-bold text-[#b91c1c]">{formatCurrency(historyData.loyalty?.total_due || 0)}</p>
              </div>
              <div className="rounded-xl border border-[#e2e8f0] p-3">
                <p className="text-xs text-[#64748b]">Last order</p>
                <p className="font-bold text-[#0f172a]">{historyData.loyalty?.last_order_date ? formatDate(historyData.loyalty.last_order_date) : '-'}</p>
              </div>
            </div>

            <div className="rounded-xl border border-[#e2e8f0] p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Customer behavior</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <div className="rounded-lg bg-[#f8fafc] px-3 py-2">
                  <p className="text-[11px] text-[#64748b]">Collection rate</p>
                  <p className="font-semibold text-[#0f172a]">
                    {historyData.loyalty?.total_spent > 0
                      ? `${(((historyData.loyalty.total_paid || 0) / historyData.loyalty.total_spent) * 100).toFixed(1)}%`
                      : '0.0%'}
                  </p>
                </div>
                <div className="rounded-lg bg-[#f8fafc] px-3 py-2">
                  <p className="text-[11px] text-[#64748b]">Repeat order ratio</p>
                  <p className="font-semibold text-[#0f172a]">
                    {historyData.loyalty?.total_orders > 0
                      ? `${(((historyData.loyalty.repeat_orders || 0) / historyData.loyalty.total_orders) * 100).toFixed(1)}%`
                      : '0.0%'}
                  </p>
                </div>
                <div className="rounded-lg bg-[#f8fafc] px-3 py-2">
                  <p className="text-[11px] text-[#64748b]">Payment events</p>
                  <p className="font-semibold text-[#0f172a]">{historyData.payments?.length || 0}</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#e2e8f0]">
              <div className="border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm font-semibold text-[#0f172a]">Recent orders</div>
              <div className="max-h-64 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white">
                    <tr className="border-b border-[#e2e8f0] text-left text-xs uppercase tracking-wide text-[#64748b]">
                      <th className="px-3 py-2">Invoice</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Items</th>
                      <th className="px-3 py-2">Total</th>
                      <th className="px-3 py-2">Paid</th>
                      <th className="px-3 py-2">Due</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(historyData.sales || []).slice().reverse().map((saleRow) => (
                      <tr key={saleRow.id} className="border-b border-[#f1f5f9]">
                        <td className="px-3 py-2 font-semibold text-[#0f172a]">{saleRow.invoice_no}</td>
                        <td className="px-3 py-2">{formatDate(saleRow.sale_date)}</td>
                        <td className="px-3 py-2">{saleRow.items?.length || 0}</td>
                        <td className="px-3 py-2">{formatCurrency(saleRow.total)}</td>
                        <td className="px-3 py-2 text-[#047857]">{formatCurrency(saleRow.paid)}</td>
                        <td className="px-3 py-2 text-[#b91c1c]">{formatCurrency(saleRow.due)}</td>
                        <td className="px-3 py-2 capitalize">{saleRow.status}</td>
                      </tr>
                    ))}
                    {!historyData.sales?.length && (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-[#64748b]">No orders yet for this customer.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-[#e2e8f0]">
              <div className="border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm font-semibold text-[#0f172a]">Recent payments</div>
              <div className="max-h-56 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white">
                    <tr className="border-b border-[#e2e8f0] text-left text-xs uppercase tracking-wide text-[#64748b]">
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Method</th>
                      <th className="px-3 py-2">Reference</th>
                      <th className="px-3 py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(historyData.payments || []).slice().reverse().slice(0, 20).map((payment) => (
                      <tr key={`${payment.id}-${payment.date}`} className="border-b border-[#f1f5f9]">
                        <td className="px-3 py-2">{formatDate(payment.date)}</td>
                        <td className="px-3 py-2 capitalize">{payment.payable_type || '-'}</td>
                        <td className="px-3 py-2 capitalize">{payment.method || '-'}</td>
                        <td className="px-3 py-2">{payment.reference || '-'}</td>
                        <td className="px-3 py-2 font-semibold text-[#047857]">{formatCurrency(payment.amount || 0)}</td>
                      </tr>
                    ))}
                    {!historyData.payments?.length && (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#64748b]">No payments yet for this customer.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-sm text-[#64748b]">No history data available.</div>
        )}
      </Modal>
    </div>
  );
}
