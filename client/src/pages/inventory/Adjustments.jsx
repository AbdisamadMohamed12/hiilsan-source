import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, Input, Select, LoadingSpinner } from '../../components/ui';
import { ArrowLeftRight, Package } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Adjustments() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ product_id: '', qty: '', direction: 'increase', reference: '', notes: '', date: new Date().toISOString().split('T')[0] });

  useEffect(() => { api.get('/products?limit=500').then(r => { setProducts(r.data.data || r.data); setLoading(false); }).catch(() => setLoading(false)); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const qty = parseInt(form.qty);
    if (!qty || qty <= 0) return toast.error('Enter valid quantity');
    try {
      await api.post('/stock-movements', {
        product_id: form.product_id, type: 'adjustment',
        qty_in: form.direction === 'increase' ? qty : 0,
        qty_out: form.direction === 'decrease' ? qty : 0,
        reference: form.reference, notes: form.notes, date: form.date,
      });
      toast.success('Adjustment applied');
      setShowModal(false);
      const r = await api.get('/products?limit=500');
      setProducts(r.data.data || r.data);
    } catch (e) { toast.error('Failed'); }
  };

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Stock Adjustments" subtitle="Correct inventory discrepancies">
        <Button icon={ArrowLeftRight} onClick={() => setShowModal(true)}>New Adjustment</Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {products.slice(0, 12).map(p => (
          <Card key={p.id} className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => { setForm(f => ({ ...f, product_id: String(p.id) })); setShowModal(true); }}>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center">
                <Package size={22} className="text-white" />
              </div>
              <div className="flex-1">
                <p className="font-semibold dark:text-white">{p.name}</p>
                <p className="text-xs text-dark-400">{p.sku || 'No SKU'}</p>
                <p className="text-lg font-bold mt-1 text-primary-600 dark:text-primary-400">{p.stock_qty} <span className="text-xs text-dark-400 font-normal">{p.unit || 'pcs'}</span></p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Stock Adjustment"
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="adjForm" icon={ArrowLeftRight}>Apply</Button></>}>
        <form id="adjForm" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Product *</label>
            <select value={form.product_id} onChange={e => setForm(f => ({ ...f, product_id: e.target.value }))} required
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
              <option value="">Select Product</option>
              {products.map(p => <option key={p.id} value={p.id}>{p.name} (Current: {p.stock_qty})</option>)}
            </select>
          </div>
          <Select label="Direction" value={form.direction} onChange={e => setForm(f => ({ ...f, direction: e.target.value }))}
            options={[{ value: 'increase', label: '⬆ Increase Stock' }, { value: 'decrease', label: '⬇ Decrease Stock' }]} />
          <Input label="Quantity *" type="number" min="1" value={form.qty} onChange={e => setForm(f => ({ ...f, qty: e.target.value }))} required />
          <Input label="Reference" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} />
          <Input label="Date" type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
          <Input label="Notes / Reason *" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} required placeholder="Reason for adjustment" />
        </form>
      </Modal>
    </div>
  );
}
