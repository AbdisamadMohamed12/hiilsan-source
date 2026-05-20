import { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, Input, DataTable, LoadingSpinner } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { Landmark, PlusCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export default function BankDeposit() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [form, setForm] = useState({
    bank_account_id: '',
    amount: '',
    date: new Date().toISOString().split('T')[0],
    reference: '',
    description: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [accountRes, depositRes] = await Promise.all([
        api.get('/bank-accounts'),
        api.get('/bank-transactions?type=deposit&limit=500'),
      ]);

      const accountList = accountRes.data?.data || accountRes.data || [];
      const depositList = depositRes.data?.data || depositRes.data || [];
      setAccounts(accountList);
      setDeposits(depositList.filter((row) => String(row.type || '').toLowerCase() === 'deposit'));
    } catch (error) {
      toast.error('Failed to load bank deposits');
      setAccounts([]);
      setDeposits([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const totalDeposited = useMemo(
    () => deposits.reduce((sum, row) => sum + toNumber(row.amount), 0),
    [deposits]
  );

  const handleNew = () => {
    setForm({
      bank_account_id: accounts?.[0]?.id ? String(accounts[0].id) : '',
      amount: '',
      date: new Date().toISOString().split('T')[0],
      reference: '',
      description: '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.bank_account_id) return toast.error('Please select a bank account');
    if (toNumber(form.amount) <= 0) return toast.error('Amount must be greater than zero');

    setSaving(true);
    try {
      await api.post('/bank-transactions', {
        bank_account_id: Number(form.bank_account_id),
        type: 'deposit',
        amount: toNumber(form.amount),
        date: form.date,
        reference: form.reference?.trim() || null,
        description: form.description?.trim() || 'Bank deposit',
      });
      toast.success('Deposit recorded');
      setShowModal(false);
      await loadData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to record deposit');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      header: 'Date',
      render: (row) => <span className="font-medium">{formatDate(row.date || row.created_at || row.createdAt)}</span>,
    },
    {
      header: 'Bank Account',
      render: (row) => (
        <div className="flex items-center gap-2">
          <Landmark size={16} className="text-emerald-600" />
          <span>{row.bankAccount?.bank_name || row.bankAccount?.name || '-'}</span>
        </div>
      ),
    },
    {
      header: 'Reference',
      render: (row) => row.reference || '-',
    },
    {
      header: 'Description',
      render: (row) => row.description || '-',
    },
    {
      header: 'Amount',
      render: (row) => <span className="font-semibold text-emerald-700">{formatCurrency(row.amount)}</span>,
    },
    {
      header: 'Deposited By',
      render: (row) => row.user?.name || 'Unknown',
    },
  ];

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6">
      <PageHeader title="Bank Deposit" subtitle="Record deposits to bank accounts instantly">
        <Button icon={PlusCircle} onClick={handleNew}>New Deposit</Button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Bank Accounts</p>
          <p className="mt-2 text-3xl font-black text-[#0f172a]">{accounts.length}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Deposit Entries</p>
          <p className="mt-2 text-3xl font-black text-[#0f172a]">{deposits.length}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total Deposited</p>
          <p className="mt-2 text-3xl font-black text-emerald-700">{formatCurrency(totalDeposited)}</p>
        </Card>
      </div>

      <Card title="Deposit History" noPad>
        <DataTable columns={columns} data={deposits} loading={loading} emptyMessage="No deposits recorded yet" />
      </Card>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Record Bank Deposit"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="bankDepositForm" loading={saving}>Save Deposit</Button>
          </>
        }
      >
        <form id="bankDepositForm" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-dark-700 dark:text-dark-300">Bank Account *</label>
            <select
              value={form.bank_account_id}
              onChange={(e) => setForm((f) => ({ ...f, bank_account_id: e.target.value }))}
              required
              className="w-full rounded-2xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm outline-none focus:border-primary-500"
            >
              <option value="">Select account</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.bank_name || a.name} ({formatCurrency(a.balance)})
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Deposit Amount *"
            type="number"
            step="0.01"
            min="0.01"
            value={form.amount}
            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            required
          />
          <Input
            label="Date *"
            type="date"
            value={form.date}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            required
          />
          <Input
            label="Reference"
            value={form.reference}
            onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))}
            placeholder="Deposit slip / transaction ID"
          />
          <Input
            label="Description"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Short note about this deposit"
          />
        </form>
      </Modal>
    </div>
  );
}
