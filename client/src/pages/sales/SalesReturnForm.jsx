import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Input, Select, DataTable } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { RotateCcw, X, Search, Check, AlertCircle, ShoppingBag } from 'lucide-react';
import toast from 'react-hot-toast';

export default function SalesReturnForm() {
  const navigate = useNavigate();
  const [invoiceNo, setInvoiceNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [sale, setSale] = useState(null);
  const [returnItems, setReturnItems] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnAction, setReturnAction] = useState('apply_to_invoice');
  const [refundMethod, setRefundMethod] = useState('cash');
  const [bankAccountId, setBankAccountId] = useState('');
  const [bankAccounts, setBankAccounts] = useState([]);

  const findSale = async () => {
    if (!invoiceNo) return;
    setLoading(true);
    setSale(null);
    try {
      const { data } = await api.get(`/sales?search=${invoiceNo}`);
      const found = data.data.find(s => s.invoice_no === invoiceNo);
      if (!found) throw new Error('Invoice not found');
      
      setSale(found);
      setReturnItems(found.items.map(item => ({
        ...item,
        returnQty: 0,
        maxQty: item.qty
      })));
    } catch (err) {
      toast.error(err.message || 'Invoice not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const isSeedAccount = (account) => {
      const seedNames = ['Main Business Account', 'Salary Account', 'Savings Account'];
      return seedNames.includes(account.name);
    };

    const loadBankAccounts = async () => {
      try {
        const res = await api.get('/bank-accounts');
        const accounts = res.data.data || res.data || [];
        setBankAccounts(accounts.filter((account) => account.status === 'active' && !isSeedAccount(account)));
      } catch (e) {
        setBankAccounts([]);
      }
    };
    loadBankAccounts();
  }, []);

  const updateReturnQty = (id, value) => {
    setReturnItems(items => items.map(item => {
      if (item.id !== id) return item;
      const qty = Math.min(Math.max(0, parseInt(value) || 0), item.maxQty);
      return { ...item, returnQty: qty };
    }));
  };

  const refundTotal = returnItems.reduce((sum, item) => sum + (item.returnQty * item.price), 0);

  const handleReturn = async () => {
    const itemsToReturn = returnItems.filter(item => item.returnQty > 0);
    if (!itemsToReturn.length) return toast.error('Please select at least one item to return');
    if (returnAction === 'refund' && refundMethod === 'bank' && !bankAccountId) return toast.error('Please select a bank account for refund');

    setProcessing(true);
    try {
      await api.post(`/sales/${sale.id}/return`, {
        items: itemsToReturn.map(i => ({ sale_item_id: i.id, product_id: i.product_id, qty: i.returnQty })),
        return_reason: returnReason,
        return_action: returnAction,
        refund_method: refundMethod,
        bank_account_id: bankAccountId ? Number(bankAccountId) : null,
      });
      toast.success('Return processed successfully');
      navigate('/sales-return');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to process return');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader title="New Sales Return" subtitle="Process product returns and issue credits to customers">
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate('/sales-return')} icon={X}>Cancel</Button>
          {sale && <Button variant="primary" onClick={handleReturn} loading={processing} icon={RotateCcw}>Complete Return</Button>}
        </div>
      </PageHeader>

      <Card>
        <div className="flex gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" size={18} />
            <input
              type="text"
              placeholder="Enter Invoice Number (e.g., INV-123456)..."
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && findSale()}
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 text-sm focus:border-primary-500 outline-none dark:text-white"
            />
          </div>
          <Button onClick={findSale} loading={loading} icon={Search}>Find Invoice</Button>
        </div>
      </Card>

      {sale && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in zoom-in-95">
          <div className="md:col-span-2 space-y-6">
            <Card title="Return Items">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-dark-100 dark:border-dark-700 text-dark-500 uppercase text-[10px] font-bold tracking-widest">
                      <th className="text-left py-3">Product</th>
                      <th className="text-center py-3">Sold Qty</th>
                      <th className="text-center py-3">Price</th>
                      <th className="text-center py-3 w-32">Return Qty</th>
                      <th className="text-right py-3 pr-2">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-dark-50 dark:divide-dark-700/50">
                    {returnItems.map((item) => (
                      <tr key={item.id}>
                        <td className="py-4">
                          <p className="font-semibold text-dark-800 dark:text-white">{item.product_name || item.product?.name}</p>
                          <p className="text-[10px] text-dark-400 font-mono italic">#{item.id}</p>
                        </td>
                        <td className="text-center font-medium capitalize">{item.maxQty} units</td>
                        <td className="text-center">{formatCurrency(item.price)}</td>
                        <td className="py-4 flex justify-center">
                          <div className="flex items-center gap-2 bg-dark-50 dark:bg-dark-900 overflow-hidden border border-dark-200 dark:border-dark-700 w-24">
                            <input
                              type="number"
                              min="0"
                              max={item.maxQty}
                              value={item.returnQty}
                              onChange={(e) => updateReturnQty(item.id, e.target.value)}
                              className="w-full text-center bg-transparent border-0 focus:ring-0 text-sm font-bold dark:text-white"
                            />
                          </div>
                        </td>
                        <td className="text-right font-bold text-dark-700 dark:text-white">
                          {formatCurrency(item.returnQty * item.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <div className="space-y-6">
            <Card title="Sale Context">
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-dark-50 dark:bg-dark-900 border border-dark-100 dark:border-dark-700 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-dark-400">Customer</span>
                    <span className="font-bold text-dark-700 dark:text-white">{sale.customer?.name || 'Walk-in'}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-dark-400">Sale Date</span>
                    <span className="font-bold">{formatDate(sale.sale_date)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-dark-400">Total Paid</span>
                    <span className="font-bold text-emerald-600">{formatCurrency(sale.paid)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-dark-400">Due Balance</span>
                    <span className="font-bold text-rose-500">{formatCurrency(sale.due)}</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-primary-600 text-white shadow-lg space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">Refund/Credit Amount</p>
                  <p className="text-2xl font-black">{formatCurrency(refundTotal)}</p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-dark-500">Return action</label>
                    <Select
                      value={returnAction}
                      onChange={(event) => setReturnAction(event.target.value)}
                      options={[
                        { value: 'apply_to_invoice', label: 'Apply to invoice balance' },
                        { value: 'refund', label: 'Refund customer now' },
                        { value: 'store_credit', label: 'Issue store credit for later use' },
                      ]}
                    />
                  </div>

                  {returnAction === 'refund' && (
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-semibold uppercase tracking-wider text-dark-500">Refund method</label>
                        <Select
                          value={refundMethod}
                          onChange={(event) => setRefundMethod(event.target.value)}
                          options={[
                            { value: 'cash', label: 'Cash' },
                            { value: 'bank', label: 'Bank transfer' },
                          ]}
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold uppercase tracking-wider text-dark-500">Bank account</label>
                        <Select
                          value={bankAccountId}
                          onChange={(event) => setBankAccountId(event.target.value)}
                          disabled={refundMethod !== 'bank'}
                          options={[
                            { value: '', label: refundMethod === 'bank' ? 'Select bank account' : 'Select bank transfer first' },
                            ...bankAccounts.map((account) => ({
                              value: String(account.id),
                              label: `${account.bank_name || account.name} (${formatCurrency(account.balance)})`,
                            })),
                          ]}
                        />
                        {refundMethod !== 'bank' && (
                          <p className="text-[10px] text-dark-400 mt-1">Choose Bank transfer above to select a refund bank account.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/50">
                  <AlertCircle size={16} className="text-amber-600 mt-0.5" />
                  <p className="text-[10px] text-amber-700 dark:text-amber-400 leading-relaxed">
                    Completing this return will restore the selected items to inventory and {returnAction === 'refund' ? 'issue a refund or credit based on your choice.' : 'credit the customer balance or adjust the invoice.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-dark-500">Return reason</label>
                  <Select
                    value={returnReason}
                    onChange={(event) => setReturnReason(event.target.value)}
                    options={[
                      { value: '', label: 'Select reason (optional)' },
                      { value: 'Defective item', label: 'Defective item' },
                      { value: 'Wrong item delivered', label: 'Wrong item delivered' },
                      { value: 'Customer changed mind', label: 'Customer changed mind' },
                      { value: 'Damaged in transit', label: 'Damaged in transit' },
                      { value: 'Other', label: 'Other' },
                    ]}
                  />
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {!sale && !loading && (
        <Card className="flex flex-col items-center justify-center py-20 text-dark-400 opacity-50 border-dashed">
          <ShoppingBag size={64} className="mb-4" />
          <p className="text-lg font-bold">Search for an invoice to start</p>
          <p className="text-sm">Verify the invoice number and return quantities before proceeding</p>
        </Card>
      )}
    </div>
  );
}
