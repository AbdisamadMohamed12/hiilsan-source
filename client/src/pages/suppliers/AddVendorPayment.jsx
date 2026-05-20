import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Input, Select, DataTable } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { Save, X, Building2, DollarSign, History, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';

export default function AddVendorPayment() {
  const navigate = useNavigate();
  const location = useLocation();
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [supplierId, setSupplierId] = useState(location.state?.selectedSupplierId || '');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [selectedSource, setSelectedSource] = useState('cash');
  
  // Detail State
  const [supplierDetail, setSupplierDetail] = useState(null);
  const [recentPayments, setRecentPayments] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);

  useEffect(() => {
    api.get('/bank-accounts').then(r => {
      const banks = r.data.data || r.data || [];
      setBankAccounts(banks);
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    api.get('/suppliers?limit=1000').then(r => {
      setSuppliers(r.data.data || []);
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (supplierId) {
      setLoading(true);
      api.get(`/suppliers/${supplierId}`).then(r => {
        setSupplierDetail(r.data);
        setAmount(r.data.balance || '');
      });
      // Get vendor statement/history
      api.get(`/suppliers/${supplierId}/statement`).then(r => {
        setRecentPayments((r.data.payments || []).slice(0, 5));
      }).catch(() => {}).finally(() => setLoading(false));
    } else {
      setSupplierDetail(null);
      setRecentPayments([]);
    }
  }, [supplierId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supplierId) return toast.error('Please select a supplier');
    if (!amount || parseFloat(amount) <= 0) return toast.error('Please enter a valid amount');

    setSubmitting(true);
    const isBank = selectedSource.startsWith('bank_');
    const method = isBank ? 'bank' : 'cash';
    const bank_account_id = isBank ? selectedSource.split('_')[1] : null;
    const payAmount = parseFloat(amount);

    if (isBank) {
      const selectedBank = bankAccounts.find((account) => String(account.id) === String(bank_account_id));
      const availableBalance = parseFloat(selectedBank?.balance || 0);
      if (!selectedBank) {
        setSubmitting(false);
        return toast.error('Selected bank account was not found');
      }
      if (payAmount > availableBalance) {
        setSubmitting(false);
        return toast.error(`Insufficient amount in ${selectedBank.bank_name || selectedBank.name}. Available: ${formatCurrency(availableBalance)}`);
      }
    }

    try {
      await api.post(`/suppliers/${supplierId}/payment`, {
        amount: payAmount,
        method,
        bank_account_id,
        reference,
        notes: note
      });
      toast.success('Supplier payment recorded successfully');
      navigate('/vendor-payments');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader title="Record Vendor Payment" subtitle="Pay suppliers to reduce Accounts Payable (AP) debt">
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate('/vendor-payments')} icon={X}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} loading={submitting} icon={Save}>Send Payment</Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-6">
          <Card title="Payment Details">
            <form id="paymentForm" onSubmit={handleSubmit} className="space-y-4">
              <Select
                label="Supplier *"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                options={[
                  { value: '', label: 'Select Supplier' },
                  ...suppliers.map(s => ({ value: s.id, label: `${s.name} (Owns: ${formatCurrency(s.balance)})` }))
                ]}
                required
              />

              <div className="grid grid-cols-1 gap-4">
                <Select
                  label="Payment Source *"
                  value={selectedSource}
                  onChange={(e) => setSelectedSource(e.target.value)}
                  options={[
                    { value: 'cash', label: 'Cash on hand' },
                    ...bankAccounts.map(a => ({ value: `bank_${a.id}`, label: `Bank - ${a.bank_name || a.name} (${formatCurrency(a.balance)})` }))
                  ]}
                  required
                />
                <Input
                  label="Amount Paid *"
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <Input
                label="Reference / Check #"
                placeholder="TRX-9988, Check #, etc."
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />

              <div className="space-y-1">
                <label className="text-xs font-semibold text-dark-500 uppercase tracking-wider">Internal Remarks</label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full h-24 p-3 rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 text-sm focus:border-primary-500 outline-none dark:text-white"
                  placeholder="Notes for recording this supplier payment..."
                />
              </div>
            </form>
          </Card>
        </div>

        <div className="space-y-6">
          {supplierDetail ? (
            <Card title="Supplier Financials" className="bg-primary-50 dark:bg-primary-900/10 border-primary-100 dark:border-primary-900/30">
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-dark-900 flex items-center justify-center text-white shadow-lg">
                    <Building2 size={24} />
                  </div>
                  <div>
                    <h3 className="font-bold text-dark-900 dark:text-white uppercase tracking-tight">{supplierDetail.name}</h3>
                    <p className="text-xs text-dark-500">{supplierDetail.company || 'Private Vendor'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-3 rounded-xl bg-white dark:bg-dark-800 border border-dark-100 dark:border-dark-700">
                    <p className="text-[10px] font-bold text-dark-400 uppercase">Total Payable</p>
                    <p className="text-lg font-black text-rose-500">{formatCurrency(supplierDetail.balance)}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-dark-800 border border-dark-100 dark:border-dark-700">
                    <p className="text-[10px] font-bold text-dark-400 uppercase">Paid Out YTD</p>
                    <p className="text-lg font-black text-emerald-600 font-mono italic">--</p>
                  </div>
                </div>

                {parseFloat(amount) > 0 && (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600">
                    <div className="flex justify-between items-center text-sm font-bold uppercase tracking-tight">
                      <span>Balance Remaining:</span>
                      <span className="text-lg">{formatCurrency(supplierDetail.balance - parseFloat(amount || 0))}</span>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <Card className="flex flex-col items-center justify-center py-12 text-dark-400 opacity-50 border-dashed">
              <Building2 size={48} className="mb-4" />
              <p className="text-sm font-medium">Select a supplier to see AP balance</p>
            </Card>
          )}

          {recentPayments.length > 0 && (
            <Card title="Previous Creditor Payments">
              <div className="space-y-3">
                {recentPayments.map((p, i) => (
                  <div key={i} className="flex justify-between items-center p-2 rounded-lg hover:bg-dark-50 dark:hover:bg-dark-700/50">
                    <div>
                      <p className="text-sm font-semibold text-dark-700 dark:text-white">{formatCurrency(p.amount)}</p>
                      <p className="text-[10px] text-dark-400 uppercase">{formatDate(p.date)} • {p.method}</p>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center text-primary-600">
                      <ShieldCheck size={14} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
