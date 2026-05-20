import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input, Select } from '../../components/ui';
import { formatCurrency, formatDate, getStatusColor } from '../../utils/helpers';
import { Plus, Search, Eye, DollarSign, RotateCcw, Trash2, CreditCard, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Purchases() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  
  const isReturnMode = pathname.includes('purchase-return');
  const isCreditMode = pathname.includes('purchase-credit');
  
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [search, setSearch] = useState('');
  const [viewPurchase, setViewPurchase] = useState(null);
  const [showPayment, setShowPayment] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [payForm, setPayForm] = useState({ amount: '', selectedSource: 'cash', reference: '' });

  const title = isReturnMode ? 'Purchase Returns' : isCreditMode ? 'Credit Purchases (AP)' : 'Purchases';
  const subtitle = isReturnMode ? 'Manage returned stock to suppliers' : isCreditMode ? 'Manage Accounts Payable and credit orders' : `${meta.total || 0} purchase records`;
  const buttonLabel = isReturnMode ? 'New Purchase Return' : isCreditMode ? 'Buy as AP (Credit)' : 'New Purchase';
  const buttonIcon = isReturnMode ? RotateCcw : isCreditMode ? CreditCard : Plus;

  const fetchPurchases = async () => {
    setLoading(true);
    const params = { page, limit: 15, search };
    if (isReturnMode) params.status = 'returned';
    
    try { const { data } = await api.get('/purchases', { params }); setPurchases(data.data); setMeta({ total: data.total, pages: data.pages, page: data.page }); } catch (e) {}
    setLoading(false);
  };

  useEffect(() => {
    api.get('/suppliers?limit=100').then(r => setSuppliers(r.data.data || []));
    api.get('/products?limit=500').then(r => setProducts(r.data.data || []));
    api.get('/bank-accounts').then(r => setBankAccounts(r.data.data || r.data || []));
  }, []);

  useEffect(() => { fetchPurchases(); }, [page, search, pathname]);

  const purchaseTotal = 0; // Removed local total calculation as it moves to separate page


  const handlePayment = async (e) => {
    e.preventDefault();
    const isBank = payForm.selectedSource.startsWith('bank_');
    const method = isBank ? 'bank' : 'cash';
    const bank_account_id = isBank ? payForm.selectedSource.split('_')[1] : null;

    try {
      await api.post(`/purchases/${showPayment.id}/payment`, { 
        amount: parseFloat(payForm.amount), 
        method, 
        bank_account_id, 
        reference: payForm.reference 
      });
      toast.success('Payment recorded'); 
      setShowPayment(null); 
      setPayForm({ amount: '', selectedSource: 'cash', reference: '' }); 
      fetchPurchases();
    } catch (e) { toast.error(e.response?.data?.message || 'Error'); }
  };

  const handleReceive = async (purchase) => {
    if (!purchase?.id) return;
    const confirmed = window.confirm(`Mark ${purchase.reference_no} as received and update stock now?`);
    if (!confirmed) return;

    try {
      const { data } = await api.post(`/purchases/${purchase.id}/receive`);
      toast.success(data?.message || 'Purchase received');
      if (viewPurchase?.id === purchase.id && data?.purchase) {
        setViewPurchase(data.purchase);
      }
      fetchPurchases();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to receive purchase');
    }
  };

  const handleCancelPurchase = async (purchase) => {
    if (!purchase?.id) return;
    const confirmed = window.confirm(`Cancel ${purchase.reference_no}? This will mark it as cancelled and reverse pending financial effect.`);
    if (!confirmed) return;

    try {
      const { data } = await api.post(`/purchases/${purchase.id}/cancel`);
      toast.success(data?.message || 'Purchase cancelled');
      if (viewPurchase?.id === purchase.id && data?.purchase) {
        setViewPurchase(data.purchase);
      }
      fetchPurchases();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to cancel purchase');
    }
  };

  const columns = [
    { header: 'Reference', render: r => <span className="font-mono font-medium text-primary-600 dark:text-primary-400">{r.reference_no}</span> },
    { header: 'Date', render: r => formatDate(r.purchase_date) },
    { header: 'Supplier', render: r => r.supplier?.name || '-' },
    { header: 'Total', render: r => <span className="font-semibold">{formatCurrency(r.total)}</span> },
    { header: 'Paid', render: r => formatCurrency(r.paid) },
    { header: 'Due', render: r => parseFloat(r.due) > 0 ? <span className="text-rose-500 font-medium">{formatCurrency(r.due)}</span> : '-' },
    { header: 'Status', render: r => <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(r.payment_status)}`}>{r.payment_status}</span> },
    { header: 'Actions', render: r => (
      <div className="flex items-center gap-1">
        <button onClick={() => setViewPurchase(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Eye size={15} /></button>
        {r.status === 'pending' && (
          <button
            onClick={() => handleReceive(r)}
            className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 text-blue-600"
            title="Mark as received"
          >
            <CheckCircle2 size={15} />
          </button>
        )}
        {r.status === 'pending' && (
          <button
            onClick={() => handleCancelPurchase(r)}
            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-600"
            title="Cancel purchase"
          >
            <Trash2 size={15} />
          </button>
        )}
        {parseFloat(r.due) > 0 && r.status !== 'returned' && (
          <button onClick={() => { setShowPayment(r); setPayForm({ amount: r.due, selectedSource: 'cash', reference: '' }); }} className="p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 text-emerald-500"><DollarSign size={15} /></button>
        )}
      </div>
    )},
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle}>
        <Button icon={buttonIcon} onClick={() => navigate(isReturnMode ? '/purchase-return/new' : isCreditMode ? '/purchase-credit/new' : '/purchases/new')}>{buttonLabel}</Button>
      </PageHeader>
      <Card>
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
          <input type="text" placeholder="Search purchases..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent focus:border-primary-500 outline-none dark:text-white" />
        </div>
      </Card>
      <Card noPad>
        <DataTable columns={columns} data={purchases} loading={loading} />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>


      {/* Payment Modal */}
      <Modal isOpen={!!showPayment} onClose={() => setShowPayment(null)} title="Make Payment" size="sm"
        footer={<><Button variant="secondary" onClick={() => setShowPayment(null)}>Cancel</Button><Button type="submit" form="payForm" icon={DollarSign}>Record Payment</Button></>}>
        <form id="payForm" onSubmit={handlePayment} className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 text-center">
            <p className="text-xs text-dark-400">Amount Due</p><p className="text-2xl font-bold text-amber-600">{formatCurrency(showPayment?.due)}</p>
          </div>
          <Input label="Amount" type="number" step="0.01" value={payForm.amount} onChange={e => setPayForm(f => ({ ...f, amount: e.target.value }))} required />
          <Select 
            label="Payment Source *" 
            value={payForm.selectedSource} 
            onChange={(e) => setPayForm(f => ({ ...f, selectedSource: e.target.value }))}
            options={[
              { value: 'cash', label: '💵 Cash Office' },
              ...bankAccounts.map(a => ({ value: `bank_${a.id}`, label: `🏦 ${a.bank_name || a.name} (${formatCurrency(a.balance)})` }))
            ]}
            required
          />
          <Input label="Reference" value={payForm.reference} onChange={e => setPayForm(f => ({ ...f, reference: e.target.value }))} />
        </form>
      </Modal>

      {/* View Purchase */}
      <Modal isOpen={!!viewPurchase} onClose={() => setViewPurchase(null)} title={`Purchase ${viewPurchase?.reference_no}`} size="lg">
        {viewPurchase && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <div><span className="text-dark-400 block">Date</span><span className="font-medium">{formatDate(viewPurchase.purchase_date)}</span></div>
              <div><span className="text-dark-400 block">Supplier</span><span className="font-medium">{viewPurchase.supplier?.name || '-'}</span></div>
              <div><span className="text-dark-400 block">Status</span><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(viewPurchase.status)}`}>{viewPurchase.status}</span></div>
              <div><span className="text-dark-400 block">Payment</span><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(viewPurchase.payment_status)}`}>{viewPurchase.payment_status}</span></div>
            </div>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-dark-200 dark:border-dark-700"><th className="text-left py-2 text-xs text-dark-500">Product</th><th className="text-right py-2 text-xs text-dark-500">Qty</th><th className="text-right py-2 text-xs text-dark-500">Price</th><th className="text-right py-2 text-xs text-dark-500">Total</th></tr></thead>
              <tbody>{(viewPurchase.items || []).map(item => (
                <tr key={item.id} className="border-b border-dark-100 dark:border-dark-700/50"><td className="py-2">{item.product_name || item.product?.name}</td><td className="text-right">{item.qty}</td><td className="text-right">{formatCurrency(item.price)}</td><td className="text-right font-medium">{formatCurrency(item.total)}</td></tr>
              ))}</tbody>
            </table>
            <div className="text-right text-sm space-y-1">
              <div className="text-lg font-bold">Total: {formatCurrency(viewPurchase.total)}</div>
              <div className="text-emerald-600">Paid: {formatCurrency(viewPurchase.paid)}</div>
              {parseFloat(viewPurchase.due) > 0 && <div className="text-rose-500">Due: {formatCurrency(viewPurchase.due)}</div>}
              {viewPurchase.status === 'pending' && (
                <div className="pt-2 flex justify-end gap-2">
                  <Button variant="danger" icon={Trash2} onClick={() => handleCancelPurchase(viewPurchase)}>Cancel Purchase</Button>
                  <Button icon={CheckCircle2} onClick={() => handleReceive(viewPurchase)}>Mark As Received</Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
