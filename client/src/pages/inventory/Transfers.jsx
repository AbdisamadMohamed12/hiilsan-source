import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Input, Badge, LoadingSpinner } from '../../components/ui';
import { ArrowLeftRight, Plus, CheckCircle } from 'lucide-react';
import { formatDate } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function Transfers() {
  const [transfers, setTransfers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ from_branch_id: '', to_branch_id: '', notes: '', items: [{ product_id: '', qty: '' }] });

  const fetch = async () => {
    setLoading(true);
    try {
      const [t, b, p] = await Promise.all([api.get('/transfers'), api.get('/branches'), api.get('/products?limit=500')]);
      setTransfers(t.data); setBranches(b.data); setProducts(p.data.data || p.data);
    } catch (e) {}
    setLoading(false);
  };
  useEffect(() => { fetch(); }, []);

  const addItem = () => setForm(f => ({ ...f, items: [...f.items, { product_id: '', qty: '' }] }));
  const updateItem = (i, field, val) => setForm(f => ({ ...f, items: f.items.map((it, idx) => idx === i ? { ...it, [field]: val } : it) }));
  const removeItem = (i) => setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/transfers', { ...form, items: form.items.filter(i => i.product_id && i.qty).map(i => ({ ...i, qty: parseInt(i.qty) })) });
      toast.success('Transfer created'); setShowModal(false); fetch();
    } catch (e) { toast.error('Failed'); }
  };

  const handleReceive = async (id) => {
    if (!confirm('Confirm receipt of this transfer?')) return;
    try { await api.post(`/transfers/${id}/receive`); toast.success('Transfer received'); fetch(); } catch (e) { toast.error('Failed'); }
  };

  const columns = [
    { header: 'Reference', render: r => <span className="font-mono font-medium text-primary-600 dark:text-primary-400">{r.reference_no}</span> },
    { header: 'From', render: r => r.fromBranch?.name || 'Main' },
    { header: 'To', render: r => r.toBranch?.name || 'Main' },
    { header: 'Items', render: r => <span className="font-semibold">{r.items?.length || 0}</span> },
    { header: 'Date', render: r => formatDate(r.date) },
    { header: 'Status', render: r => <Badge color={r.status === 'received' ? 'success' : r.status === 'pending' ? 'warning' : 'info'}>{r.status}</Badge> },
    { header: 'Actions', render: r => r.status === 'pending' && (
      <Button size="sm" variant="success" icon={CheckCircle} onClick={() => handleReceive(r.id)}>Receive</Button>
    )},
  ];

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Stock Transfers" subtitle="Transfer stock between branches">
        <Button icon={Plus} onClick={() => { setForm({ from_branch_id: '', to_branch_id: '', notes: '', items: [{ product_id: '', qty: '' }] }); setShowModal(true); }}>New Transfer</Button>
      </PageHeader>
      <Card noPad><DataTable columns={columns} data={transfers} loading={loading} emptyMessage="No transfers" /></Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="New Stock Transfer" size="lg"
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="transferForm" icon={ArrowLeftRight}>Create Transfer</Button></>}>
        <form id="transferForm" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">From Branch</label>
              <select value={form.from_branch_id} onChange={e => setForm(f => ({ ...f, from_branch_id: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
                <option value="">Main Branch</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">To Branch</label>
              <select value={form.to_branch_id} onChange={e => setForm(f => ({ ...f, to_branch_id: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
                <option value="">Main Branch</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-3">
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300">Items</label>
            {form.items.map((item, i) => (
              <div key={i} className="flex gap-2 items-end">
                <div className="flex-1">
                  <select value={item.product_id} onChange={e => updateItem(i, 'product_id', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
                    <option value="">Select Product</option>
                    {products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.stock_qty})</option>)}
                  </select>
                </div>
                <Input className="w-24" type="number" min="1" placeholder="Qty" value={item.qty} onChange={e => updateItem(i, 'qty', e.target.value)} />
                {form.items.length > 1 && <button type="button" onClick={() => removeItem(i)} className="px-3 py-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-xl">✕</button>}
              </div>
            ))}
            <Button type="button" variant="ghost" size="sm" onClick={addItem}>+ Add Item</Button>
          </div>
          <Input label="Notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
