import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input, Badge, StatCard, Select } from '../../components/ui';
import { Plus, Edit, Trash2, CircleDollarSign } from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function OtherIncome() {
  const [income, setIncome] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ description: '', amount: '', category: 'Service Income', date: new Date().toISOString().split('T')[0], bank_account_id: '', reference: '' });

  const fetch = async () => {
    setLoading(true);
    try { const { data } = await api.get('/other-income', { params: { page, limit: 20 } }); setIncome(data.data); setMeta({ total: data.total, pages: data.pages, page: data.page }); } catch (e) {}
    setLoading(false);
  };

  useEffect(() => {
    fetch();
    api.get('/bank-accounts').then(r => {
      const banks = r.data.data || r.data || [];
      setBankAccounts(banks);
    });
  }, [page]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await api.put(`/other-income/${editing.id}`, form); toast.success('Updated'); }
      else { await api.post('/other-income', form); toast.success('Created'); }
      setShowModal(false); setEditing(null); fetch();
    } catch (e) { toast.error('Error'); }
  };

  const handleEdit = (i) => { setEditing(i); setForm({ description: i.description, amount: i.amount, category: i.category, date: i.date, bank_account_id: i.bank_account_id || '', reference: i.reference || '' }); setShowModal(true); };
  const handleNew = () => { setEditing(null); setForm({ description: '', amount: '', category: 'Service Income', date: new Date().toISOString().split('T')[0], bank_account_id: bankAccounts.length > 0 ? bankAccounts[0].id : '', reference: '' }); setShowModal(true); };
  const handleDelete = async (id) => { if (!confirm('Delete?')) return; try { await api.delete(`/other-income/${id}`); toast.success('Deleted'); fetch(); } catch (e) { toast.error('Failed'); } };

  const total = income.reduce((s, i) => s + parseFloat(i.amount || 0), 0);

  const getBankName = (bankId) => {
    const bank = bankAccounts.find(b => b.id === Number(bankId));
    return bank ? (bank.bank_name || bank.name) : 'Cash';
  };

  const columns = [
    { header: 'Date', render: r => formatDate(r.date) },
    { header: 'Description', render: r => <span className="font-medium dark:text-white">{r.description}</span> },
    { header: 'Category', render: r => <Badge color="info">{r.category}</Badge> },
    { header: 'Amount', render: r => <span className="font-bold text-emerald-500">{formatCurrency(r.amount)}</span> },
    { header: 'Account', render: r => <Badge>{getBankName(r.bank_account_id)}</Badge> },
    { header: 'Reference', render: r => <span className="text-xs font-mono text-dark-400">{r.reference || '-'}</span> },
    { header: 'Actions', render: r => (
      <div className="flex gap-1">
        <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Edit size={15} /></button>
        <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500"><Trash2 size={15} /></button>
      </div>
    )},
  ];

  const categories = ['Service Income', 'Commission', 'Rental Income', 'Interest Income', 'Consultation Fee', 'Miscellaneous'];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Other Income" subtitle="Record non-sales revenue"><Button icon={Plus} onClick={handleNew}>Add Income</Button></PageHeader>
      <StatCard title="Total Other Income" value={formatCurrency(total)} icon={CircleDollarSign} color="success" />
      <Card noPad>
        <DataTable columns={columns} data={income} loading={loading} />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Income' : 'Add Other Income'}
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="incForm">{editing ? 'Update' : 'Create'}</Button></>}>
        <form id="incForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Description *" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} required />
          <Input label="Amount *" type="number" step="0.01" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required />
          <Select label="Category" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} options={categories.map(c => ({ value: c, label: c }))} />
          <Input label="Date" type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
          <Select label="Deposit To Account *" value={form.bank_account_id} onChange={e => setForm(f => ({ ...f, bank_account_id: e.target.value }))} options={bankAccounts.map(a => ({ value: a.id, label: `🏦 ${a.bank_name || a.name} ($${a.balance})` }))} required />
          <Input label="Reference" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
