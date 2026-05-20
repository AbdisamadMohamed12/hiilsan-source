import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Input, Badge, LoadingSpinner } from '../../components/ui';
import { ClipboardList, Plus, CheckCircle } from 'lucide-react';
import { formatDate } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function StockCount() {
  const [counts, setCounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ notes: '', items: [] });

  const fetch = async () => {
    setLoading(true);
    try {
      const [c, p] = await Promise.all([api.get('/stock-counts'), api.get('/products?limit=500')]);
      setCounts(c.data); setProducts(p.data.data || p.data);
    } catch (e) {}
    setLoading(false);
  };
  useEffect(() => { fetch(); }, []);

  const startCount = () => {
    setForm({ notes: '', items: products.map(p => ({ product_id: p.id, product_name: p.name, system_qty: p.stock_qty, physical_qty: p.stock_qty })) });
    setShowModal(true);
  };

  const updatePhysical = (i, val) => setForm(f => ({ ...f, items: f.items.map((it, idx) => idx === i ? { ...it, physical_qty: parseInt(val) || 0 } : it) }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/stock-counts', { notes: form.notes, items: form.items.map(i => ({ product_id: i.product_id, physical_qty: i.physical_qty })) });
      toast.success('Stock count saved'); setShowModal(false); fetch();
    } catch (e) { toast.error('Failed'); }
  };

  const handleComplete = async (id) => {
    if (!confirm('Complete this stock count? This will adjust stock quantities.')) return;
    try { await api.post(`/stock-counts/${id}/complete`); toast.success('Stock count completed & adjustments applied'); fetch(); } catch (e) { toast.error('Failed'); }
  };

  const columns = [
    { header: 'Reference', render: r => <span className="font-mono font-medium text-primary-600 dark:text-primary-400">{r.reference_no}</span> },
    { header: 'Date', render: r => formatDate(r.date) },
    { header: 'Items', render: r => <span className="font-semibold">{r.items?.length || 0}</span> },
    { header: 'Status', render: r => <Badge color={r.status === 'completed' ? 'success' : r.status === 'draft' ? 'warning' : 'danger'}>{r.status}</Badge> },
    { header: 'Notes', key: 'notes' },
    { header: 'Actions', render: r => r.status === 'draft' && (
      <Button size="sm" variant="success" icon={CheckCircle} onClick={() => handleComplete(r.id)}>Complete</Button>
    )},
  ];

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Physical Stock Count" subtitle="Count and reconcile physical inventory">
        <Button icon={Plus} onClick={startCount}>Start Count</Button>
      </PageHeader>
      <Card noPad><DataTable columns={columns} data={counts} loading={loading} emptyMessage="No stock counts" /></Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Physical Stock Count" size="xl"
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="countForm" icon={ClipboardList}>Save Count</Button></>}>
        <form id="countForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Notes" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Count session notes" />
          <div className="overflow-x-auto max-h-[50vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white dark:bg-dark-800">
                <tr className="border-b border-dark-200 dark:border-dark-700">
                  <th className="text-left px-3 py-2 text-xs font-semibold text-dark-500">Product</th>
                  <th className="text-center px-3 py-2 text-xs font-semibold text-dark-500">System Qty</th>
                  <th className="text-center px-3 py-2 text-xs font-semibold text-dark-500">Physical Qty</th>
                  <th className="text-center px-3 py-2 text-xs font-semibold text-dark-500">Difference</th>
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, i) => {
                  const diff = item.physical_qty - item.system_qty;
                  return (
                    <tr key={i} className="border-b border-dark-100 dark:border-dark-700/50">
                      <td className="px-3 py-2 font-medium dark:text-white">{item.product_name}</td>
                      <td className="px-3 py-2 text-center text-dark-400">{item.system_qty}</td>
                      <td className="px-3 py-2 text-center">
                        <input type="number" min="0" value={item.physical_qty} onChange={e => updatePhysical(i, e.target.value)}
                          className="w-20 px-2 py-1 rounded-lg text-center text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none focus:border-primary-500" />
                      </td>
                      <td className={`px-3 py-2 text-center font-semibold ${diff > 0 ? 'text-emerald-500' : diff < 0 ? 'text-rose-500' : 'text-dark-400'}`}>
                        {diff > 0 ? `+${diff}` : diff}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </form>
      </Modal>
    </div>
  );
}
