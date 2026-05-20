import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Input, Select, DataTable } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { RotateCcw, X, Search, Building2, Package, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';

export default function PurchaseReturnForm() {
  const navigate = useNavigate();
  const [referenceNo, setReferenceNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [purchase, setPurchase] = useState(null);
  const [returnItems, setReturnItems] = useState([]);
  const [processing, setProcessing] = useState(false);

  const findPurchase = async () => {
    if (!referenceNo) return;
    setLoading(true);
    setPurchase(null);
    try {
      const { data } = await api.get(`/purchases?search=${referenceNo}`);
      const found = data.data.find(p => p.reference_no === referenceNo);
      if (!found) throw new Error('Purchase record not found');
      
      setPurchase(found);
      setReturnItems(found.items.map(item => ({
        ...item,
        returnQty: 0,
        maxQty: item.qty
      })));
    } catch (err) {
      toast.error(err.message || 'Purchase record not found');
    } finally {
      setLoading(false);
    }
  };

  const updateReturnQty = (id, value) => {
    setReturnItems(items => items.map(item => {
      if (item.id !== id) return item;
      const qty = Math.min(Math.max(0, parseInt(value) || 0), item.maxQty);
      return { ...item, returnQty: qty };
    }));
  };

  const creditTotal = returnItems.reduce((sum, item) => sum + (item.returnQty * item.price), 0);

  const handleReturn = async () => {
    const itemsToReturn = returnItems.filter(item => item.returnQty > 0);
    if (!itemsToReturn.length) return toast.error('Please select at least one item to return');

    setProcessing(true);
    try {
      await api.post(`/purchases/${purchase.id}/return`, {
        items: itemsToReturn.map(i => ({ purchase_item_id: i.id, product_id: i.product_id, qty: i.returnQty })),
        credit_amount: creditTotal
      });
      toast.success('Purchase return processed successfully');
      navigate('/purchase-return');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to process return');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader title="New Purchase Return" subtitle="Return defective or overstocked items to suppliers">
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate('/purchase-return')} icon={X}>Cancel</Button>
          {purchase && <Button variant="primary" onClick={handleReturn} loading={processing} icon={RotateCcw}>Complete Return</Button>}
        </div>
      </PageHeader>

      <Card>
        <div className="flex gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" size={18} />
            <input
              type="text"
              placeholder="Enter Purchase Reference # (e.g., PUR-123456)..."
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && findPurchase()}
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-dark-200 dark:border-dark-700 bg-white dark:bg-dark-800 text-sm focus:border-primary-500 outline-none dark:text-white"
            />
          </div>
          <Button onClick={findPurchase} loading={loading} icon={Search}>Find Purchase</Button>
        </div>
      </Card>

      {purchase && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in zoom-in-95">
          <div className="md:col-span-2 space-y-6">
            <Card title="Vendor Return Items">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-dark-100 dark:border-dark-700 text-dark-500 uppercase text-[10px] font-bold tracking-widest">
                      <th className="text-left py-3">Product</th>
                      <th className="text-center py-3">Received</th>
                      <th className="text-center py-3">Cost Price</th>
                      <th className="text-center py-3 w-32">Return Qty</th>
                      <th className="text-right py-3 pr-2">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-dark-50 dark:divide-dark-700/50">
                    {returnItems.map((item) => (
                      <tr key={item.id} className="hover:bg-dark-50 dark:hover:bg-dark-900/40 transition-colors">
                        <td className="py-4">
                          <p className="font-semibold text-dark-800 dark:text-white">{item.product_name || item.product?.name}</p>
                          <p className="text-[10px] text-dark-400 font-mono italic">#{item.sku || item.id}</p>
                        </td>
                        <td className="text-center font-medium capitalize">{item.maxQty} units</td>
                        <td className="text-center font-mono text-xs">{formatCurrency(item.price)}</td>
                        <td className="py-4 flex justify-center">
                          <div className="flex items-center gap-2 bg-dark-50 dark:bg-dark-900 overflow-hidden border border-dark-200 dark:border-dark-700 w-24 rounded-lg shadow-inner">
                            <input
                              type="number"
                              min="0"
                              max={item.maxQty}
                              value={item.returnQty}
                              onChange={(e) => updateReturnQty(item.id, e.target.value)}
                              className="w-full text-center bg-transparent border-0 focus:ring-0 text-sm font-bold dark:text-white py-1.5"
                            />
                          </div>
                        </td>
                        <td className="text-right font-bold text-dark-700 dark:text-white pr-2">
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
            <Card title="Order Reference">
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-dark-50 dark:bg-dark-900 border border-dark-100 dark:border-dark-700 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-dark-400">Supplier</span>
                    <span className="font-bold text-dark-700 dark:text-white uppercase truncate ml-2">{purchase.supplier?.name || '-'}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-dark-400">Date</span>
                    <span className="font-bold">{formatDate(purchase.purchase_date)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-dark-400">Paid Amount</span>
                    <span className="font-bold text-emerald-600">{formatCurrency(purchase.paid)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-dark-400">Debit (AP)</span>
                    <span className="font-bold text-rose-500">{formatCurrency(purchase.due)}</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-dark-900 text-white shadow-xl space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-dark-400">Total Credit Value</p>
                  <p className="text-2xl font-black text-primary-400">{formatCurrency(creditTotal)}</p>
                </div>

                <div className="flex items-start gap-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-900/10 border border-rose-200 dark:border-rose-900/30">
                  <AlertTriangle size={16} className="text-rose-600 mt-0.5" />
                  <p className="text-[10px] text-rose-700 dark:text-rose-400 leading-relaxed font-medium">
                    Proceeding will deduct the selected quantities from your current stock and reduce your payable balance to the supplier.
                  </p>
                </div>
              </div>
            </Card>

            <Card className="bg-gradient-to-br from-primary-600/10 to-transparent">
              <div className="flex items-center gap-3">
                <Building2 size={24} className="text-primary-600" />
                <div>
                  <h4 className="text-sm font-bold dark:text-white">Supplier Credit</h4>
                  <p className="text-[10px] text-dark-500">Inventory will be adjusted automatically.</p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {!purchase && !loading && (
        <Card className="flex flex-col items-center justify-center py-20 text-dark-400 opacity-50 border-dashed">
          <Package size={64} className="mb-4" />
          <p className="text-lg font-bold">Search for a purchase order to start</p>
          <p className="text-sm">Verify the reference number and return quantities before proceeding</p>
        </Card>
      )}
    </div>
  );
}
