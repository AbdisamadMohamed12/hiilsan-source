import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, DataTable, Badge, Input, Select, LoadingSpinner } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { TrendingUp, TrendingDown, Plus, Trash2 } from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import toast from 'react-hot-toast';

export default function ShareTransactions({ type = 'all' }) {
  const [txns, setTxns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ type: type === 'all' ? '' : type });
  const [shareholders, setShareholders] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    shareholder_id: '',
    amount: '',
    selectedSource: 'cash',
    reference: '',
    description: ''
  });

  const fetchTransactions = () => {
    setLoading(true);
    const params = {};
    if (filters.type) params.type = filters.type;
    api.get('/shareholder-transactions', { params })
      .then(r => { setTxns(r.data); setLoading(false); })
      .catch(() => setLoading(false));
  };

  const fetchShareholders = async () => {
    try {
      const { data } = await api.get('/shareholders');
      setShareholders(data.data || data);
    } catch (e) {
      console.error('Failed to fetch shareholders');
    }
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
    fetchTransactions();
    if (type !== 'all') {
      fetchShareholders();
      fetchBankAccounts();
    }
  }, [filters, type]);

  const handleNew = () => {
    setForm({
      shareholder_id: '',
      amount: '',
      selectedSource: 'cash',
      reference: '',
      description: ''
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.shareholder_id) return toast.error('Please select a shareholder');
    
    setSubmitting(true);
    try {
      const endpoint = type === 'investment' ? '/shareholders/invest' : '/shareholders/withdraw';
      const isBank = form.selectedSource.startsWith('bank_');
      const method = isBank ? 'bank' : 'cash';
      const bank_account_id = isBank ? form.selectedSource.split('_')[1] : null;
      await api.post(endpoint, {
        shareholder_id: form.shareholder_id,
        amount: parseFloat(form.amount),
        method,
        bank_account_id,
        reference: form.reference,
        description: form.description,
      });
      toast.success(`${type === 'investment' ? 'Investment' : 'Withdrawal'} recorded successfully`);
      setShowModal(false);
      fetchTransactions();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to record transaction');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTransaction = async (txn) => {
    const actionLabel = txn.type === 'investment' ? 'investment' : 'withdrawal';
    if (!confirm(`Delete this ${actionLabel} and reverse its financial effect?`)) return;

    try {
      await api.delete(`/shareholder-transactions/${txn.id}`);
      toast.success('Transaction removed');
      fetchTransactions();
      if (type !== 'all') fetchShareholders();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to delete transaction');
    }
  };

  const columns = [
    { header: 'Date', render: r => formatDate(r.date) },
    { header: 'Shareholder', render: r => <span className="font-medium dark:text-white">{r.shareholder?.name}</span> },
    { header: 'Type', render: r => (
      <Badge color={r.type === 'investment' ? 'success' : 'warning'}>
        <span className="flex items-center gap-1">{r.type === 'investment' ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{r.type}</span>
      </Badge>
    )},
    { header: 'Amount', render: r => <span className={`font-bold ${r.type === 'investment' ? 'text-emerald-500' : 'text-rose-500'}`}>{formatCurrency(r.amount)}</span> },
    { header: 'Method', render: r => <Badge>{r.method}</Badge> },
    { header: 'Reference', render: r => <span className="text-xs font-mono text-dark-400">{r.reference || '-'}</span> },
    { header: 'Description', key: 'description' },
    { header: 'Action', render: r => (
      <button
        type="button"
        onClick={() => handleDeleteTransaction(r)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 transition hover:bg-rose-100"
        title="Delete transaction"
      >
        <Trash2 size={14} />
      </button>
    ) },
  ];

  const title = type === 'investment' ? 'Investments' : type === 'withdrawal' ? 'Withdrawals' : 'Share Transactions';

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title={title} subtitle={`${txns.length} transactions`}>
        {type !== 'all' && (
          <Button icon={Plus} onClick={handleNew} variant={type === 'investment' ? 'success' : 'warning'}>
            New {type === 'investment' ? 'Investment' : 'Withdrawal'}
          </Button>
        )}
      </PageHeader>
      {type === 'all' && (
        <Card>
          <Select label="Filter by Type" className="w-48" value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}
            options={[{ value: '', label: 'All' }, { value: 'investment', label: 'Investments' }, { value: 'withdrawal', label: 'Withdrawals' }]} />
        </Card>
      )}
      <Card noPad><DataTable columns={columns} data={txns} loading={loading} emptyMessage="No transactions" /></Card>

      <Modal 
        isOpen={showModal} 
        onClose={() => setShowModal(false)} 
        title={type === 'investment' ? 'Record New Investment' : 'Record New Withdrawal'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="txnForm" loading={submitting} variant={type === 'investment' ? 'success' : 'warning'}>
              Record {type === 'investment' ? 'Investment' : 'Withdrawal'}
            </Button>
          </>
        }
      >
        <form id="txnForm" onSubmit={handleSubmit} className="space-y-4">
          <Select 
            label="Shareholder *" 
            required 
            value={form.shareholder_id} 
            onChange={e => setForm(f => ({ ...f, shareholder_id: e.target.value }))}
            options={[
              { value: '', label: 'Select Shareholder' },
              ...shareholders.map(s => ({ value: s.id, label: s.name }))
            ]}
          />
          <Input 
            label="Amount *" 
            type="number" 
            step="0.01" 
            required 
            value={form.amount} 
            onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
            placeholder="0.00"
          />
          <Select 
            label="Payment Method" 
            value={form.selectedSource} 
            onChange={e => setForm(f => ({ ...f, selectedSource: e.target.value }))}
            options={[
              { value: 'cash', label: 'Cash' },
              ...bankAccounts.map(account => ({
                value: `bank_${account.id}`,
                label: `Bank - ${account.bank_name || account.name}`
              }))
            ]}
          />
          <Input 
            label="Reference" 
            value={form.reference} 
            onChange={e => setForm(f => ({ ...f, reference: e.target.value }))}
            placeholder="Cheque No, Txn ID, etc."
          />
          <Input 
            label="Description" 
            value={form.description} 
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="Additional notes..."
          />
        </form>
      </Modal>
    </div>
  );
}
