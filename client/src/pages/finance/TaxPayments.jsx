import { useEffect, useMemo, useState } from 'react';
import { Button, Card, DataTable, Input, LoadingSpinner, Modal, PageHeader, Select } from '../../components/ui';
import api from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { Landmark, PlusCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const today = () => new Date().toISOString().split('T')[0];
const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export default function TaxPayments() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [summary, setSummary] = useState({ collected: 0, remitted: 0, payable: 0, ledger_balance: 0 });
  const [payments, setPayments] = useState([]);
  const [form, setForm] = useState({
    source: '',
    amount: '',
    date: today(),
    reference: '',
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [taxRes, bankRes] = await Promise.all([
        api.get('/tax/report'),
        api.get('/bank-accounts'),
      ]);
      setSummary(taxRes.data?.summary || { collected: 0, remitted: 0, payable: 0, ledger_balance: 0 });
      setPayments(taxRes.data?.payments || []);
      setAccounts(bankRes.data?.data || []);
    } catch (error) {
      toast.error('Failed to load tax report');
      setSummary({ collected: 0, remitted: 0, payable: 0, ledger_balance: 0 });
      setPayments([]);
      setAccounts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleNew = () => {
    const taxAccount = accounts
      .filter((a) => (a?.status || 'active') === 'active')
      .find((a) => String(a?.bank_name || a?.name || '').toLowerCase() === 'tax account');

    setForm({
      source: taxAccount ? `bank_${taxAccount.id}` : '',
      amount: '',
      date: today(),
      reference: '',
      notes: '',
    });
    setShowModal(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (toNumber(form.amount) <= 0) return toast.error('Amount must be greater than zero');

    const isBank = String(form.source || '').startsWith('bank_');
    const method = 'bank';
    const bankAccountId = isBank ? Number(String(form.source).split('_')[1]) : null;

    if (!bankAccountId) return toast.error('Select a valid bank account');

    setSaving(true);
    try {
      await api.post('/tax/payments', {
        method,
        bank_account_id: bankAccountId,
        amount: toNumber(form.amount),
        date: form.date,
        reference: form.reference?.trim() || null,
        notes: form.notes?.trim() || null,
      });
      toast.success('Tax payment recorded');
      setShowModal(false);
      await loadData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to record tax payment');
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo(() => ([
    {
      header: 'Date',
      render: (row) => <span className="font-medium">{formatDate(row.date || row.created_at || row.createdAt)}</span>,
    },
    {
      header: 'Method',
      render: (row) => (row.method || '-').toUpperCase(),
    },
    {
      header: 'Bank/Cash',
      render: (row) => row.bankAccount?.bank_name || row.bankAccount?.name || 'Cash In Hand',
    },
    {
      header: 'Reference',
      render: (row) => row.reference || '-',
    },
    {
      header: 'Amount',
      render: (row) => <span className="font-semibold text-emerald-700">{formatCurrency(row.amount)}</span>,
    },
  ]), []);

  if (loading) return <LoadingSpinner size="lg" />;

  const sourceOptions = accounts
    .filter((a) => (a?.status || 'active') === 'active')
    .filter((a) => {
      const name = String(a?.bank_name || a?.name || '').toLowerCase();
      return name !== 'cash on hand';
    })
    .map((a) => ({
      value: `bank_${a.id}`,
      label: `Bank - ${a.bank_name || a.name} (${formatCurrency(a.balance || 0)})`,
    }));

  const sourceOptionsWithPlaceholder = [
    { value: '', label: 'Select account' },
    ...sourceOptions,
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Tax Payments" subtitle="Track collected tax and remit payable balances to government">
        <Button icon={PlusCircle} onClick={handleNew}>Pay Tax</Button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Tax Collected</p>
          <p className="mt-2 text-3xl font-black text-[#0f172a]">{formatCurrency(summary.collected)}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Tax Remitted</p>
          <p className="mt-2 text-3xl font-black text-emerald-700">{formatCurrency(summary.remitted)}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Tax Payable</p>
          <p className="mt-2 text-3xl font-black text-amber-700">{formatCurrency(summary.payable)}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Ledger Balance (2010)</p>
          <p className="mt-2 text-3xl font-black text-[#0f172a]">{formatCurrency(summary.ledger_balance)}</p>
        </Card>
      </div>

      <Card title="Tax Payment History" noPad>
        <DataTable columns={columns} data={payments} loading={loading} emptyMessage="No tax payments recorded yet" />
      </Card>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Record Tax Payment"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="taxPaymentForm" loading={saving}>Save Payment</Button>
          </>
        )}
      >
        <form id="taxPaymentForm" onSubmit={submit} className="space-y-4">
          <Select
            label="Payment Source *"
            value={form.source}
            onChange={(e) => setForm((prev) => ({ ...prev, source: e.target.value }))}
            options={sourceOptionsWithPlaceholder}
          />
          <Input
            label="Amount *"
            type="number"
            min="0.01"
            step="0.01"
            value={form.amount}
            onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
            required
          />
          <Input
            label="Date *"
            type="date"
            value={form.date}
            onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
            required
          />
          <Input
            label="Reference"
            value={form.reference}
            onChange={(e) => setForm((prev) => ({ ...prev, reference: e.target.value }))}
            placeholder="Government receipt / transfer ID"
          />
          <Input
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Any notes for this remittance"
          />
        </form>
      </Modal>
    </div>
  );
}
