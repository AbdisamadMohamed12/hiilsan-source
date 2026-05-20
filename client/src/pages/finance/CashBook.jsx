import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input, Select } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { Plus, Search, DollarSign } from 'lucide-react';
import toast from 'react-hot-toast';

export default function CashBook() {
  const [txns, setTxns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [type, setType] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ type: 'in', amount: '', description: '', reference: '', date: new Date().toISOString().split('T')[0], category: 'adjustment' });

  const fetchTxns = async () => {
    setLoading(true);
    try { const { data } = await api.get('/cash-transactions', { params: { page, limit: 15, type } }); setTxns(data.data); setMeta({ total: data.total, pages: data.pages, page: data.page, totalIn: data.totalIn, totalOut: data.totalOut, cashInHand: data.cashInHand }); } catch (e) {}
    setLoading(false);
  };

  useEffect(() => { fetchTxns(); }, [page, type]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try { await api.post('/cash-transactions', form); toast.success('Cash transaction recorded'); setShowModal(false); fetchTxns(); } catch (e) { toast.error('Error'); }
  };

  const columns = [
    { header: 'Date', render: r => formatDate(r.date) },
    { header: 'Reference', key: 'reference' },
    { header: 'Description', key: 'description' },
    { header: 'Category', render: r => <span className="capitalize">{r.category}</span> },
    { header: 'Type', render: r => <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.type === 'in' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : r.type === 'out' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'}`}>{r.type === 'in' ? 'Cash In' : r.type === 'out' ? 'Cash Out' : 'Adjustment'}</span> },
    { header: 'Amount', render: r => <span className={`font-semibold ${r.type === 'in' ? 'text-emerald-600 dark:text-emerald-400' : r.type === 'out' ? 'text-rose-600 dark:text-rose-400' : ''}`}>{formatCurrency(r.amount)}</span> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-900 dark:text-white">Cash Book</h1>
          <p className="text-sm text-dark-500 mt-1">Track all physical cash movements</p>
        </div>
        <div className="flex items-center gap-4 bg-white dark:bg-dark-800 p-3 rounded-2xl border border-dark-200 dark:border-dark-700">
          <div className="text-center px-4 border-r border-dark-200 dark:border-dark-700"><p className="text-xs text-dark-500 font-medium uppercase">Total In</p><p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(meta.totalIn)}</p></div>
          <div className="text-center px-4 border-r border-dark-200 dark:border-dark-700"><p className="text-xs text-dark-500 font-medium uppercase">Total Out</p><p className="text-lg font-bold text-rose-600 dark:text-rose-400">{formatCurrency(meta.totalOut)}</p></div>
          <div className="text-center px-4"><p className="text-xs text-dark-500 font-medium uppercase">Cash in Hand</p><p className="text-xl font-bold text-primary-600 dark:text-primary-400">{formatCurrency(meta.cashInHand)}</p></div>
        </div>
        <Button icon={Plus} onClick={() => { setForm({ type: 'in', amount: '', description: '', reference: '', date: new Date().toISOString().split('T')[0], category: 'adjustment' }); setShowModal(true); }}>Add Transaction</Button>
      </div>
      <Card>
        <div className="flex items-center gap-3">
          <select value={type} onChange={e => { setType(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent dark:text-white outline-none">
            <option value="">All Transactions</option><option value="in">Cash In Only</option><option value="out">Cash Out Only</option>
          </select>
        </div>
      </Card>
      <Card noPad><DataTable columns={columns} data={txns} loading={loading} /><Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} /></Card>
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Record Cash Transaction" size="md" footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="cashForm">Save</Button></>}>
        <form id="cashForm" onSubmit={handleSubmit} className="space-y-4">
          <Select label="Type *" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))} options={[{ value: 'in', label: 'Cash In (Receive)' }, { value: 'out', label: 'Cash Out (Spend)' }, { value: 'adjustment', label: 'Adjustment' }]} required />
          <Input label="Amount *" type="number" step="0.01" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required />
          <Input label="Date *" type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} required />
          <Input label="Description *" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} required />
          <Input label="Reference" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} placeholder="Optional" />
        </form>
      </Modal>
    </div>
  );
}
