import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, Input, Select, LoadingSpinner, StatCard } from '../../components/ui';
import { ArrowLeftRight, Landmark } from 'lucide-react';
import { formatCurrency } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function BankTransfer() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ from_id: '', to_id: '', amount: '', description: '', reference: '' });

  useEffect(() => { 
    const load = async () => {
      try {
        const r = await api.get('/bank-accounts');
        setAccounts(r.data.data || r.data || []);
      } catch (e) { toast.error('Failed to load accounts'); }
      setLoading(false);
    };
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.from_id === form.to_id) return toast.error('Cannot transfer to the same account');
    try {
      await api.post('/bank-transactions', { 
        bank_account_id: form.from_id, 
        type: 'transfer', 
        amount: parseFloat(form.amount), 
        description: `Transfer to ${accounts.find(a => a.id === parseInt(form.to_id))?.name}: ${form.description}`, 
        reference: form.reference, 
        to_bank_account_id: form.to_id 
      });
      toast.success('Transfer completed');
      setShowModal(false);
      const r = await api.get('/bank-accounts');
      setAccounts(r.data.data || r.data || []);
    } catch (e) { toast.error(e.response?.data?.message || 'Transfer failed'); }
  };

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Bank Transfer" subtitle="Move funds between accounts">
        <Button icon={ArrowLeftRight} onClick={() => { setForm({ from_id: '', to_id: '', amount: '', description: '', reference: '' }); setShowModal(true); }}>New Transfer</Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {accounts.map(acc => (
          <Card key={acc.id} className="hover:shadow-lg transition-shadow">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
                <Landmark size={28} className="text-white" />
              </div>
              <div className="flex-1">
                <p className="font-bold text-lg dark:text-white">{acc.name}</p>
                <p className="text-xs text-dark-400">{acc.bank_name} • {acc.account_number}</p>
                <p className="text-xl font-bold mt-1 text-primary-600 dark:text-primary-400">{formatCurrency(acc.balance)}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Bank to Bank Transfer"
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="transferForm" icon={ArrowLeftRight}>Transfer</Button></>}>
        <form id="transferForm" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">From Account *</label>
            <select value={form.from_id} onChange={e => setForm(f => ({ ...f, from_id: e.target.value }))} required
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
              <option value="">Select Source</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({formatCurrency(a.balance)})</option>)}
            </select>
          </div>
          <div className="flex justify-center"><ArrowLeftRight className="text-primary-500" size={24} /></div>
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">To Account *</label>
            <select value={form.to_id} onChange={e => setForm(f => ({ ...f, to_id: e.target.value }))} required
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
              <option value="">Select Destination</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({formatCurrency(a.balance)})</option>)}
            </select>
          </div>
          <Input label="Amount *" type="number" step="0.01" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required />
          <Input label="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          <Input label="Reference" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
