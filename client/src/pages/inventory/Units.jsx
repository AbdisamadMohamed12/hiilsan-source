import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Input, Badge } from '../../components/ui';
import { Plus, Edit, Trash2, Ruler, ArrowLeftRight } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Units() {
  const [units, setUnits] = useState([]);
  const [conversions, setConversions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showConvModal, setShowConvModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', short_name: '' });
  const [convForm, setConvForm] = useState({ from_unit_id: '', to_unit_id: '', factor: '' });
  const [tab, setTab] = useState('units');

  const fetch = async () => {
    setLoading(true);
    try {
      const [u, c] = await Promise.all([api.get('/units'), api.get('/unit-conversions')]);
      setUnits(u.data);
      setConversions(c.data);
    } catch (e) {}
    setLoading(false);
  };
  useEffect(() => { fetch(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await api.put(`/units/${editing.id}`, form); toast.success('Updated'); }
      else { await api.post('/units', form); toast.success('Created'); }
      setShowModal(false); setEditing(null); fetch();
    } catch (e) { toast.error('Error'); }
  };

  const handleConvSubmit = async (e) => {
    e.preventDefault();
    try { await api.post('/unit-conversions', convForm); toast.success('Conversion created'); setShowConvModal(false); fetch(); }
    catch (e) { toast.error('Error'); }
  };

  const handleEdit = (u) => { setEditing(u); setForm({ name: u.name, short_name: u.short_name }); setShowModal(true); };
  const handleNew = () => { setEditing(null); setForm({ name: '', short_name: '' }); setShowModal(true); };
  const handleDelete = async (id) => { if (!confirm('Delete?')) return; try { await api.delete(`/units/${id}`); toast.success('Deleted'); fetch(); } catch (e) { toast.error('Failed'); } };
  const handleDeleteConv = async (id) => { if (!confirm('Delete?')) return; try { await api.delete(`/unit-conversions/${id}`); toast.success('Deleted'); fetch(); } catch (e) { toast.error('Failed'); } };

  const unitCols = [
    { header: 'Unit', render: r => (
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center"><Ruler size={18} className="text-white" /></div>
        <div><p className="font-semibold dark:text-white">{r.name}</p><p className="text-xs text-dark-400">{r.short_name}</p></div>
      </div>
    )},
    { header: 'Short Name', render: r => <Badge>{r.short_name}</Badge> },
    { header: 'Status', render: r => <Badge color={r.status ? 'success' : 'danger'}>{r.status ? 'Active' : 'Inactive'}</Badge> },
    { header: 'Actions', render: r => (
      <div className="flex gap-1">
        <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Edit size={15} /></button>
        <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500"><Trash2 size={15} /></button>
      </div>
    )},
  ];

  const convCols = [
    { header: 'From', render: r => <span className="font-medium">{r.fromUnit?.name || 'Unknown'}</span> },
    { header: 'To', render: r => <span className="font-medium">{r.toUnit?.name || 'Unknown'}</span> },
    { header: 'Factor', render: r => <Badge color="info">1 = {r.factor}</Badge> },
    { header: 'Actions', render: r => <button onClick={() => handleDeleteConv(r.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500"><Trash2 size={15} /></button> },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Units of Measurement" subtitle="Manage units and conversion rules">
        <Button icon={ArrowLeftRight} variant="secondary" onClick={() => { setConvForm({ from_unit_id: '', to_unit_id: '', factor: '' }); setShowConvModal(true); }}>Add Conversion</Button>
        <Button icon={Plus} onClick={handleNew}>Add Unit</Button>
      </PageHeader>

      <div className="flex gap-2 border-b border-dark-200 dark:border-dark-700 pb-1">
        {['units', 'conversions'].map(t => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors capitalize ${tab === t ? 'text-primary-600 border-b-2 border-primary-500 dark:text-primary-400' : 'text-dark-500 hover:text-dark-700 dark:hover:text-dark-300'}`}>{t}</button>
        ))}
      </div>

      {tab === 'units' ? (
        <Card noPad><DataTable columns={unitCols} data={units} loading={loading} /></Card>
      ) : (
        <Card noPad><DataTable columns={convCols} data={conversions} loading={loading} emptyMessage="No conversions defined" /></Card>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Unit' : 'Add Unit'}
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="unitForm">{editing ? 'Update' : 'Create'}</Button></>}>
        <form id="unitForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Unit Name *" placeholder="e.g. Piece, Kilogram, Carton" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
          <Input label="Short Name *" placeholder="e.g. pcs, kg, ctn" value={form.short_name} onChange={e => setForm(f => ({ ...f, short_name: e.target.value }))} required />
        </form>
      </Modal>

      <Modal isOpen={showConvModal} onClose={() => setShowConvModal(false)} title="Add Conversion Rule"
        footer={<><Button variant="secondary" onClick={() => setShowConvModal(false)}>Cancel</Button><Button type="submit" form="convForm">Create</Button></>}>
        <form id="convForm" onSubmit={handleConvSubmit} className="space-y-4">
          <p className="text-sm text-dark-500 dark:text-dark-400 bg-dark-50 dark:bg-dark-700/50 p-3 rounded-xl">Example: 1 Carton = 12 Pieces</p>
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">From Unit *</label>
            <select value={convForm.from_unit_id} onChange={e => setConvForm(f => ({ ...f, from_unit_id: e.target.value }))} required
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
              <option value="">Select unit</option>
              {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">To Unit *</label>
            <select value={convForm.to_unit_id} onChange={e => setConvForm(f => ({ ...f, to_unit_id: e.target.value }))} required
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
              <option value="">Select unit</option>
              {units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <Input label="Factor *" type="number" step="0.0001" placeholder="e.g. 12" value={convForm.factor} onChange={e => setConvForm(f => ({ ...f, factor: e.target.value }))} required />
        </form>
      </Modal>
    </div>
  );
}
