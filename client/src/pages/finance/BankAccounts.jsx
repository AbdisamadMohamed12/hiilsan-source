import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Input } from '../../components/ui';
import { formatCurrency } from '../../utils/helpers';
import { Plus, Edit, Landmark } from 'lucide-react';
import toast from 'react-hot-toast';

export default function BankAccounts() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', bank_name: '', account_number: '', balance: 0, status: 'active' });

  const fetchAccounts = async () => {
    setLoading(true);
    try { const { data } = await api.get('/bank-accounts'); setAccounts(data.data); } catch (e) {}
    setLoading(false);
  };

  useEffect(() => { fetchAccounts(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await api.put(`/bank-accounts/${editing.id}`, form); toast.success('Updated'); }
      else { await api.post('/bank-accounts', form); toast.success('Created'); }
      setShowModal(false); setEditing(null); fetchAccounts();
    } catch (e) { toast.error('Error'); }
  };

  const handleEdit = (acc) => { setEditing(acc); setForm({ name: acc.name || '', bank_name: acc.bank_name || '', account_number: acc.account_number || '', balance: acc.balance, status: acc.status }); setShowModal(true); };
  const handleNew = () => { setEditing(null); setForm({ name: '', bank_name: '', account_number: '', balance: 0, status: 'active' }); setShowModal(true); };

  const columns = [
    { header: 'Bank Name', render: r => <div><p className="font-bold dark:text-white flex items-center gap-2 text-lg"><Landmark size={20} className="text-indigo-500" />{r.bank_name || r.name}</p></div> },
    { header: 'Account Number', key: 'account_number' },
    { header: 'Available Balance', render: r => <span className="font-bold text-indigo-600 dark:text-indigo-400">{formatCurrency(r.balance)}</span> },
    { header: 'Actions', render: r => (
      <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Edit size={15} /></button>
    )},
  ];

  const totalBalance = accounts.reduce((s, a) => s + parseFloat(a.balance), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-900 dark:text-white">Bank Accounts</h1>
          <p className="text-sm text-dark-500 dark:text-dark-400 mt-1">Total Bank Balance: <span className="font-semibold text-indigo-600 dark:text-indigo-400">{formatCurrency(totalBalance)}</span></p>
        </div>
        <Button icon={Plus} onClick={handleNew}>Add Account</Button>
      </div>
      <Card noPad><DataTable columns={columns} data={accounts} loading={loading} /></Card>
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Bank Account' : 'Add Bank Account'} footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="accForm">{editing ? 'Update' : 'Create'}</Button></>}>
        <form id="accForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Bank Name *" value={form.bank_name} onChange={e => setForm(f => ({ ...f, bank_name: e.target.value, name: e.target.value }))} required />
          <Input label="Account Number" value={form.account_number} onChange={e => setForm(f => ({ ...f, account_number: e.target.value }))} />
          {!editing && <Input label="Opening Balance" type="number" step="0.01" value={form.balance} onChange={e => setForm(f => ({ ...f, balance: e.target.value }))} />}
        </form>
      </Modal>
    </div>
  );
}
