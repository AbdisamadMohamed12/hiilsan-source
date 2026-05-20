import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input, Badge, StatCard } from '../../components/ui';
import { Plus, Edit, Trash2, Building, Calculator, AlertTriangle, Wrench } from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function FixedAssets() {
  const [assets, setAssets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', asset_category_id: '', purchase_date: new Date().toISOString().split('T')[0], purchase_cost: '', useful_life_years: 5, salvage_value: 0, location: '', serial_number: '', description: '' });
  const [catForm, setCatForm] = useState({ name: '', description: '', depreciation_rate: '' });

  const fetch = async () => {
    setLoading(true);
    try {
      const [a, c] = await Promise.all([api.get('/assets'), api.get('/asset-categories')]);
      setAssets(a.data.data || a.data); setCategories(c.data);
    } catch (e) {}
    setLoading(false);
  };
  useEffect(() => { fetch(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await api.put(`/assets/${editing.id}`, form); toast.success('Updated'); }
      else { await api.post('/assets', form); toast.success('Created'); }
      setShowModal(false); setEditing(null); fetch();
    } catch (e) { toast.error('Error'); }
  };

  const handleCatSubmit = async (e) => {
    e.preventDefault();
    try { await api.post('/asset-categories', catForm); toast.success('Category created'); setShowCatModal(false); fetch(); } catch (e) { toast.error('Error'); }
  };

  const handleEdit = (a) => {
    setEditing(a); setForm({ name: a.name, asset_category_id: a.asset_category_id || '', purchase_date: a.purchase_date || '', purchase_cost: a.purchase_cost, useful_life_years: a.useful_life_years, salvage_value: a.salvage_value, location: a.location || '', serial_number: a.serial_number || '', description: a.description || '' });
    setShowModal(true);
  };
  const handleNew = () => { setEditing(null); setForm({ name: '', asset_category_id: '', purchase_date: new Date().toISOString().split('T')[0], purchase_cost: '', useful_life_years: 5, salvage_value: 0, location: '', serial_number: '', description: '' }); setShowModal(true); };
  const handleDelete = async (id) => { if (!confirm('Delete?')) return; try { await api.delete(`/assets/${id}`); toast.success('Deleted'); fetch(); } catch (e) { toast.error('Failed'); } };
  const handleDepreciation = async () => { try { const { data } = await api.post('/assets/depreciation'); toast.success(data.message); fetch(); } catch (e) { toast.error('Failed'); } };
  const handleDispose = async (id) => { if (!confirm('Dispose this asset?')) return; try { await api.post(`/assets/${id}/dispose`, {}); toast.success('Asset disposed'); fetch(); } catch (e) { toast.error('Failed'); } };

  const totalCost = assets.reduce((s, a) => s + parseFloat(a.purchase_cost || 0), 0);
  const totalValue = assets.reduce((s, a) => s + parseFloat(a.current_value || 0), 0);
  const totalDep = assets.reduce((s, a) => s + parseFloat(a.accumulated_depreciation || 0), 0);

  const columns = [
    { header: 'Asset', render: r => (
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-cyan-700 flex items-center justify-center"><Building size={18} className="text-white" /></div>
        <div><p className="font-semibold dark:text-white">{r.name}</p><p className="text-xs text-dark-400">{r.category?.name || 'Uncategorized'}</p></div>
      </div>
    )},
    { header: 'Purchase Cost', render: r => formatCurrency(r.purchase_cost) },
    { header: 'Accum. Depreciation', render: r => <span className="text-rose-500">{formatCurrency(r.accumulated_depreciation)}</span> },
    { header: 'Current Value', render: r => <span className="font-bold text-emerald-500">{formatCurrency(r.current_value)}</span> },
    { header: 'Useful Life', render: r => `${r.useful_life_years} years` },
    { header: 'Status', render: r => <Badge color={r.status === 'active' ? 'success' : r.status === 'disposed' ? 'danger' : 'warning'}>{r.status}</Badge> },
    { header: 'Actions', render: r => (
      <div className="flex items-center gap-1">
        <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Edit size={15} /></button>
        {r.status === 'active' && <button onClick={() => handleDispose(r.id)} className="p-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-900/20 text-amber-500" title="Dispose"><AlertTriangle size={15} /></button>}
        <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500"><Trash2 size={15} /></button>
      </div>
    )},
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Fixed Assets" subtitle="Asset register and depreciation management">
        <Button icon={Calculator} variant="secondary" onClick={handleDepreciation}>Run Depreciation</Button>
        <Button icon={Plus} variant="secondary" onClick={() => { setCatForm({ name: '', description: '', depreciation_rate: '' }); setShowCatModal(true); }}>Add Category</Button>
        <Button icon={Plus} onClick={handleNew}>Add Asset</Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Purchase Cost" value={formatCurrency(totalCost)} icon={Building} color="primary" />
        <StatCard title="Current Total Value" value={formatCurrency(totalValue)} icon={Building} color="success" />
        <StatCard title="Total Depreciation" value={formatCurrency(totalDep)} icon={Calculator} color="danger" />
      </div>

      <Card noPad><DataTable columns={columns} data={assets} loading={loading} /></Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Asset' : 'Register Asset'} size="lg"
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="assetForm">{editing ? 'Update' : 'Register'}</Button></>}>
        <form id="assetForm" onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Asset Name *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required className="md:col-span-2" />
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Category</label>
            <select value={form.asset_category_id} onChange={e => setForm(f => ({ ...f, asset_category_id: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
              <option value="">Select Category</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <Input label="Purchase Date" type="date" value={form.purchase_date} onChange={e => setForm(f => ({ ...f, purchase_date: e.target.value }))} />
          <Input label="Purchase Cost *" type="number" step="0.01" value={form.purchase_cost} onChange={e => setForm(f => ({ ...f, purchase_cost: e.target.value }))} required />
          <Input label="Useful Life (Years)" type="number" value={form.useful_life_years} onChange={e => setForm(f => ({ ...f, useful_life_years: e.target.value }))} />
          <Input label="Salvage Value" type="number" step="0.01" value={form.salvage_value} onChange={e => setForm(f => ({ ...f, salvage_value: e.target.value }))} />
          <Input label="Location" value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} />
          <Input label="Serial Number" value={form.serial_number} onChange={e => setForm(f => ({ ...f, serial_number: e.target.value }))} />
          <Input label="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="md:col-span-2" />
        </form>
      </Modal>

      <Modal isOpen={showCatModal} onClose={() => setShowCatModal(false)} title="Add Asset Category"
        footer={<><Button variant="secondary" onClick={() => setShowCatModal(false)}>Cancel</Button><Button type="submit" form="catForm">Create</Button></>}>
        <form id="catForm" onSubmit={handleCatSubmit} className="space-y-4">
          <Input label="Category Name *" value={catForm.name} onChange={e => setCatForm(f => ({ ...f, name: e.target.value }))} required />
          <Input label="Description" value={catForm.description} onChange={e => setCatForm(f => ({ ...f, description: e.target.value }))} />
          <Input label="Annual Depreciation Rate (%)" type="number" step="0.01" value={catForm.depreciation_rate} onChange={e => setCatForm(f => ({ ...f, depreciation_rate: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
