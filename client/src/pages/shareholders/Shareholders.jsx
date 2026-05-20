import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input, Badge, StatCard } from '../../components/ui';
import { Plus, Edit, Trash2, Users, DollarSign, TrendingUp, TrendingDown, HandCoins } from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function Shareholders() {
  const [shareholders, setShareholders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', share_percentage: 0 });
  const [showTxn, setShowTxn] = useState(null);
  const [txnForm, setTxnForm] = useState({ amount: '', selectedSource: 'cash', description: '', reference: '' });
  const [bankAccounts, setBankAccounts] = useState([]);
  const [txnType, setTxnType] = useState('investment');

  const fetch = async () => {
    setLoading(true);
    try { const { data } = await api.get('/shareholders'); setShareholders(data.data || data); } catch (e) {}
    setLoading(false);
  };

  const fetchBankAccounts = async () => {
    try {
      const { data } = await api.get('/bank-accounts');
      setBankAccounts(data.data || data || []);
    } catch (e) {
      setBankAccounts([]);
    }
  };

  useEffect(() => {
    fetch();
    fetchBankAccounts();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await api.put(`/shareholders/${editing.id}`, form); toast.success('Updated'); }
      else { await api.post('/shareholders', form); toast.success('Created'); }
      setShowModal(false); setEditing(null); fetch();
    } catch (e) { toast.error('Error'); }
  };

  const handleTxn = async (e) => {
    e.preventDefault();
    try {
      const endpoint = txnType === 'investment' ? '/shareholders/invest' : '/shareholders/withdraw';
      const isBank = txnForm.selectedSource.startsWith('bank_');
      const method = isBank ? 'bank' : 'cash';
      const bank_account_id = isBank ? txnForm.selectedSource.split('_')[1] : null;
      await api.post(endpoint, {
        shareholder_id: showTxn.id,
        amount: parseFloat(txnForm.amount),
        method,
        bank_account_id,
        description: txnForm.description,
        reference: txnForm.reference,
      });
      toast.success(txnType === 'investment' ? 'Investment recorded' : 'Withdrawal recorded');
      setShowTxn(null); fetch();
    } catch (e) { toast.error('Failed'); }
  };

  const handleEdit = (s) => { setEditing(s); setForm({ name: s.name, phone: s.phone || '', email: s.email || '', address: s.address || '', share_percentage: s.share_percentage }); setShowModal(true); };
  const handleNew = () => { setEditing(null); setForm({ name: '', phone: '', email: '', address: '', share_percentage: 0 }); setShowModal(true); };
  const handleDelete = async (id) => { if (!confirm('Delete?')) return; try { await api.delete(`/shareholders/${id}`); toast.success('Deleted'); fetch(); } catch (e) { toast.error('Failed'); } };

  const totalInvested = shareholders.reduce((s, sh) => s + parseFloat(sh.total_invested || 0), 0);
  const totalWithdrawn = shareholders.reduce((s, sh) => s + parseFloat(sh.total_withdrawn || 0), 0);

  const columns = [
    { header: 'Shareholder', render: r => (
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center text-white font-bold text-sm">{r.name?.charAt(0)}</div>
        <div><p className="font-semibold dark:text-white">{r.name}</p><p className="text-xs text-dark-400">{r.phone}</p></div>
      </div>
    )},
    { header: 'Share %', render: r => <Badge color="info">{r.share_percentage}%</Badge> },
    { header: 'Invested', render: r => <span className="font-semibold text-emerald-500">{formatCurrency(r.total_invested)}</span> },
    { header: 'Withdrawn', render: r => <span className="font-semibold text-rose-500">{formatCurrency(r.total_withdrawn)}</span> },
    { header: 'Net Balance', render: r => <span className="font-bold text-primary-600 dark:text-primary-400">{formatCurrency(parseFloat(r.total_invested) - parseFloat(r.total_withdrawn))}</span> },
    { header: 'Status', render: r => <Badge color={r.status === 'active' ? 'success' : 'danger'}>{r.status}</Badge> },
    { header: 'Actions', render: r => (
      <div className="flex items-center gap-1">
        <button onClick={() => { setShowTxn(r); setTxnType('investment'); setTxnForm({ amount: '', selectedSource: 'cash', description: '', reference: '' }); }} className="p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 text-emerald-500" title="Invest"><TrendingUp size={15} /></button>
        <button onClick={() => { setShowTxn(r); setTxnType('withdrawal'); setTxnForm({ amount: '', selectedSource: 'cash', description: '', reference: '' }); }} className="p-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-900/20 text-amber-500" title="Withdraw"><TrendingDown size={15} /></button>
        <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Edit size={15} /></button>
        <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500"><Trash2 size={15} /></button>
      </div>
    )},
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Shareholders / Partners" subtitle="Manage business owners and partners">
        <Button icon={Plus} onClick={handleNew}>Add Shareholder</Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Shareholders" value={shareholders.length} icon={HandCoins} color="indigo" />
        <StatCard title="Total Invested" value={formatCurrency(totalInvested)} icon={TrendingUp} color="success" />
        <StatCard title="Total Withdrawn" value={formatCurrency(totalWithdrawn)} icon={TrendingDown} color="danger" />
      </div>

      <Card noPad><DataTable columns={columns} data={shareholders} loading={loading} /></Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Shareholder' : 'Add Shareholder'}
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="shForm">{editing ? 'Update' : 'Create'}</Button></>}>
        <form id="shForm" onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Full Name *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required className="md:col-span-2" />
          <Input label="Phone" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
          <Input label="Email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
          <Input label="Address" value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} />
          <Input label="Share %" type="number" step="0.01" value={form.share_percentage} onChange={e => setForm(f => ({ ...f, share_percentage: e.target.value }))} />
        </form>
      </Modal>

      <Modal isOpen={!!showTxn} onClose={() => setShowTxn(null)} title={txnType === 'investment' ? `Record Investment - ${showTxn?.name}` : `Record Withdrawal - ${showTxn?.name}`}
        footer={<><Button variant="secondary" onClick={() => setShowTxn(null)}>Cancel</Button><Button type="submit" form="txnForm" variant={txnType === 'investment' ? 'success' : 'warning'}>{txnType === 'investment' ? 'Record Investment' : 'Record Withdrawal'}</Button></>}>
        <form id="txnForm" onSubmit={handleTxn} className="space-y-4">
          <div className="p-4 rounded-xl bg-dark-50 dark:bg-dark-700/50 text-center">
            <p className="text-xs text-dark-400">Current Net Balance</p>
            <p className="text-2xl font-bold text-primary-600 dark:text-primary-400">{formatCurrency(parseFloat(showTxn?.total_invested || 0) - parseFloat(showTxn?.total_withdrawn || 0))}</p>
          </div>
          <Input label="Amount *" type="number" step="0.01" value={txnForm.amount} onChange={e => setTxnForm(f => ({ ...f, amount: e.target.value }))} required />
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Payment Method</label>
            <select value={txnForm.selectedSource} onChange={e => setTxnForm(f => ({ ...f, selectedSource: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
              <option value="cash">Cash</option>
              {bankAccounts.map(account => (
                <option key={account.id} value={`bank_${account.id}`}>
                  Bank - {account.bank_name || account.name}
                </option>
              ))}
            </select>
          </div>
          <Input label="Reference" value={txnForm.reference} onChange={e => setTxnForm(f => ({ ...f, reference: e.target.value }))} />
          <Input label="Description" value={txnForm.description} onChange={e => setTxnForm(f => ({ ...f, description: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
