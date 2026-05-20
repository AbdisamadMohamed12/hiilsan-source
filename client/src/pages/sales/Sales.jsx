import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Badge, Input, Select } from '../../components/ui';
import { formatCurrency, formatDate, getStatusColor } from '../../utils/helpers';
import { Search, Eye, RotateCcw, DollarSign, FileText, Plus, Receipt, Pencil, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Sales() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  
  const isReturnMode = pathname.includes('sales-return');
  const isReceiptMode = pathname.includes('receipts');
  
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ payment_status: '', from: '', to: '' });
  const [viewSale, setViewSale] = useState(null);
  const [showPayment, setShowPayment] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [payForm, setPayForm] = useState({ amount: '', selectedSource: 'cash', reference: '' });

  useEffect(() => {
    api.get('/bank-accounts').then(r => setBankAccounts(r.data.data || r.data || []));
  }, []);

  const title = isReturnMode ? 'Sales Returns' : isReceiptMode ? 'Receipts' : 'Credit Sales / Invoices';
  const subtitle = isReturnMode ? 'Manage returned stock and credits' : isReceiptMode ? 'Manage customer payment receipts' : `${meta.total || 0} invoices manageable`;
  const buttonLabel = isReturnMode ? 'New Sales Return' : isReceiptMode ? 'New Receipt' : 'Sell as AR (Credit)';
  const buttonIcon = isReturnMode ? RotateCcw : isReceiptMode ? Receipt : FileText;

  const fetchSales = async () => {
    setLoading(true);
    const params = { page, limit: 15, search, ...filters };
    if (isReturnMode) params.status = 'returned';
    if (isReceiptMode) params.payment_status = 'paid';
    if (!isReturnMode && !isReceiptMode) params.has_customer = 'true';
    
    Object.keys(params).forEach(k => !params[k] && delete params[k]);
    try { const { data } = await api.get('/sales', { params }); setSales(data.data); setMeta({ total: data.total, pages: data.pages, page: data.page }); } catch (e) {}
    setLoading(false);
  };

  useEffect(() => { fetchSales(); }, [page, search, filters, pathname]);

  const handleReturn = async (id) => {
    if (!confirm('Return this sale? Stock will be restored.')) return;
    try { await api.post(`/sales/${id}/return`); toast.success('Sale returned'); fetchSales(); } catch (e) { toast.error(e.response?.data?.message || 'Failed'); }
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    const isBank = payForm.selectedSource.startsWith('bank_');
    const method = isBank ? 'bank' : 'cash';
    const bank_account_id = isBank ? payForm.selectedSource.split('_')[1] : null;
    try {
      await api.post(`/sales/${showPayment.id}/payment`, { 
        amount: parseFloat(payForm.amount), 
        method, 
        bank_account_id, 
        reference: payForm.reference 
      });
      toast.success('Payment recorded'); 
      setShowPayment(null); 
      setPayForm({ amount: '', selectedSource: 'cash', reference: '' }); 
      fetchSales();
    } catch (e) { toast.error(e.response?.data?.message || 'Error'); }
  };

  const handleDelete = async (sale) => {
    if (!confirm(`Delete invoice ${sale.invoice_no}? This will restore stock and reverse payments.`)) return;
    try {
      await api.delete(`/sales/${sale.id}`);
      toast.success('Sale deleted');
      fetchSales();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to delete sale');
    }
  };

  const getCustomerDisplayName = (sale) => {
    if (sale?.customer?.name) return sale.customer.name;
    if (sale?.customer_id) return `Customer #${sale.customer_id} (not found)`;
    return 'Walk-in';
  };

  const columns = [
    { header: 'Invoice', render: r => <span className="font-mono font-medium text-primary-600 dark:text-primary-400">{r.invoice_no}</span> },
    { header: 'Date', render: r => formatDate(r.sale_date) },
    { header: 'Customer', render: r => getCustomerDisplayName(r) },
    { header: 'Total', render: r => <span className="font-semibold">{formatCurrency(r.total)}</span> },
    { header: 'Paid', render: r => formatCurrency(r.paid) },
    { header: 'Due', render: r => parseFloat(r.due) > 0 ? <span className="text-rose-500 font-medium">{formatCurrency(r.due)}</span> : '-' },
    { header: 'Payment', render: r => <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(r.payment_status)}`}>{r.payment_status}</span> },
    { header: 'Status', render: r => <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(r.status)}`}>{r.status}</span> },
    { header: 'Actions', render: r => (
      <div className="flex items-center gap-1">
        {!isReturnMode && !isReceiptMode && r.status !== 'returned' && (
          <button onClick={() => navigate(`/sales/${r.id}/edit`)} className="p-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-900/20 text-amber-600"><Pencil size={15} /></button>
        )}
        <button onClick={() => setViewSale(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Eye size={15} /></button>
        {parseFloat(r.due) > 0 && r.status !== 'returned' && !isReceiptMode && <button onClick={() => { setShowPayment(r); setPayForm({ amount: r.due, selectedSource: 'cash', reference: '' }); }} className="p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 text-emerald-500"><DollarSign size={15} /></button>}
        {r.status === 'completed' && !isReturnMode && !isReceiptMode && <button onClick={() => handleReturn(r.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500"><RotateCcw size={15} /></button>}
        {!isReturnMode && !isReceiptMode && r.status !== 'returned' && (
          <button onClick={() => handleDelete(r)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-600"><Trash2 size={15} /></button>
        )}
      </div>
    )},
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle}>
        {!isReceiptMode && (
          <Button icon={buttonIcon} onClick={() => navigate(isReturnMode ? '/sales-return/new' : '/sales/new')}>
            {buttonLabel}
          </Button>
        )}
      </PageHeader>
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
            <input type="text" placeholder="Search invoices..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent focus:border-primary-500 outline-none dark:text-white" />
          </div>
          <select value={filters.payment_status} onChange={e => setFilters(f => ({ ...f, payment_status: e.target.value }))}
            className="px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent dark:text-white outline-none">
            <option value="">All Status</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="unpaid">Unpaid</option>
          </select>
          <input type="date" value={filters.from} onChange={e => setFilters(f => ({ ...f, from: e.target.value }))} className="px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent dark:text-white outline-none" />
          <input type="date" value={filters.to} onChange={e => setFilters(f => ({ ...f, to: e.target.value }))} className="px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent dark:text-white outline-none" />
        </div>
      </Card>
      <Card noPad>
        <DataTable columns={columns} data={sales} loading={loading} />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>

      {/* View Sale Modal */}
      <Modal isOpen={!!viewSale} onClose={() => setViewSale(null)} title={`Invoice ${viewSale?.invoice_no}`} size="lg">
        {viewSale && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <div><span className="text-dark-400 block">Date</span><span className="font-medium">{formatDate(viewSale.sale_date)}</span></div>
              <div><span className="text-dark-400 block">Customer</span><span className="font-medium">{getCustomerDisplayName(viewSale)}</span></div>
              <div><span className="text-dark-400 block">Payment</span><span className="font-medium capitalize">{viewSale.payment_method}</span></div>
              <div><span className="text-dark-400 block">Status</span><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(viewSale.status)}`}>{viewSale.status}</span></div>
            </div>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-dark-200 dark:border-dark-700"><th className="text-left py-2 text-xs text-dark-500">Product</th><th className="text-right py-2 text-xs text-dark-500">Qty</th><th className="text-right py-2 text-xs text-dark-500">Price</th><th className="text-right py-2 text-xs text-dark-500">Total</th></tr></thead>
              <tbody>{(viewSale.items || []).map(item => (
                <tr key={item.id} className="border-b border-dark-100 dark:border-dark-700/50"><td className="py-2">{item.product_name || item.product?.name}</td><td className="text-right">{item.qty}</td><td className="text-right">{formatCurrency(item.price)}</td><td className="text-right font-medium">{formatCurrency(item.total)}</td></tr>
              ))}</tbody>
            </table>
            <div className="text-right space-y-1 text-sm">
              <div>Subtotal: {formatCurrency(viewSale.subtotal)}</div>
              {parseFloat(viewSale.discount) > 0 && <div className="text-rose-500">Discount: -{formatCurrency(viewSale.discount)}</div>}
              {parseFloat(viewSale.tax) > 0 && <div>Tax: {formatCurrency(viewSale.tax)}</div>}
              <div className="text-lg font-bold">Total: {formatCurrency(viewSale.total)}</div>
              <div className="text-emerald-600">Paid: {formatCurrency(viewSale.paid)}</div>
              {parseFloat(viewSale.due) > 0 && <div className="text-rose-500">Due: {formatCurrency(viewSale.due)}</div>}
            </div>
          </div>
        )}
      </Modal>

      {/* Payment Modal */}
      <Modal isOpen={!!showPayment} onClose={() => setShowPayment(null)} title="Receive Payment" size="sm"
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
    </div>
  );
}
