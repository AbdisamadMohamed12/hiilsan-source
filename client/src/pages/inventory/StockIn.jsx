import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, Input, Select, LoadingSpinner } from '../../components/ui';
import { TrendingUp, Plus, Package, Search } from 'lucide-react';
import { formatDate } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function StockIn() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ product_id: '', qty_in: '', type: 'purchase', reference: '', notes: '', date: new Date().toISOString().split('T')[0] });

  useEffect(() => { api.get('/products?limit=500').then(r => { setProducts(r.data.data || r.data); setLoading(false); }).catch(() => setLoading(false)); }, []);

  const reasons = [
    { value: 'purchase', label: 'Purchase' },
    { value: 'sale_return', label: 'Customer Return' },
    { value: 'opening', label: 'Opening Stock' },
    { value: 'transfer_in', label: 'Transfer In' },
    { value: 'adjustment', label: 'Adjustment Increase' },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.product_id || !form.qty_in) return toast.error('Select product and quantity');
    try {
      await api.post('/stock-movements', { ...form, qty_in: parseInt(form.qty_in), qty_out: 0 });
      toast.success('Stock added successfully');
      setShowModal(false);
      setForm({ product_id: '', qty_in: '', type: 'purchase', reference: '', notes: '', date: new Date().toISOString().split('T')[0] });
      // Refresh products
      const r = await api.get('/products?limit=500');
      setProducts(r.data.data || r.data);
    } catch (e) { toast.error(e.response?.data?.message || 'Failed'); }
  };

  const filtered = products.filter(p => p.name?.toLowerCase().includes(search.toLowerCase()) || p.sku?.toLowerCase().includes(search.toLowerCase()));

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Stock In" subtitle="Add stock to inventory">
        <Button icon={Plus} onClick={() => setShowModal(true)}>Add Stock</Button>
      </PageHeader>

      <Card>
        <div className="relative max-w-md mb-4">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
          <input type="text" placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent focus:border-primary-500 outline-none dark:text-white" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.slice(0, 20).map(p => (
            <div key={p.id} onClick={() => { setForm(f => ({ ...f, product_id: p.id })); setShowModal(true); }}
              className="p-4 rounded-2xl border border-dark-200 dark:border-dark-700 hover:border-primary-400 dark:hover:border-primary-500 cursor-pointer transition-all hover:shadow-lg group bg-white dark:bg-dark-800">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Package size={20} className="text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm dark:text-white truncate">{p.name}</p>
                  <p className="text-xs text-dark-400">{p.sku || 'No SKU'}</p>
                </div>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-dark-400">Current Stock</span>
                <span className={`font-bold ${p.stock_qty <= p.reorder_level ? 'text-rose-500' : 'text-emerald-500'}`}>{p.stock_qty}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Add Stock (Stock In)" size="md"
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="stockInForm" icon={TrendingUp}>Add Stock</Button></>}>
        <form id="stockInForm" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Product *</label>
            <select value={form.product_id} onChange={e => setForm(f => ({ ...f, product_id: e.target.value }))} required
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
              <option value="">Select Product</option>
              {products.map(p => <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock_qty})</option>)}
            </select>
          </div>
          <Input label="Quantity *" type="number" min="1" value={form.qty_in} onChange={e => setForm(f => ({ ...f, qty_in: e.target.value }))} required />
          <Select label="Reason" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))} options={reasons} />
          <Input label="Reference No" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} placeholder="PO number, receipt, etc." />
          <Input label="Date" type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
          <Input label="Notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
