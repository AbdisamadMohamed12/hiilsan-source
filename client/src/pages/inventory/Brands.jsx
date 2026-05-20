import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Input, Badge } from '../../components/ui';
import { Plus, Edit, Trash2, Tag } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Brands() {
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '' });

  const fetch = async () => { setLoading(true); try { const { data } = await api.get('/brands'); setBrands(data.data || []); } catch (e) {} setLoading(false); };
  useEffect(() => { fetch(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) { await api.put(`/brands/${editing.id}`, form); toast.success('Updated'); }
      else { await api.post('/brands', form); toast.success('Created'); }
      setShowModal(false); setEditing(null); fetch();
    } catch (e) { toast.error('Error'); }
  };

  const handleEdit = (b) => { setEditing(b); setForm({ name: b.name, description: b.description || '' }); setShowModal(true); };
  const handleNew = () => { setEditing(null); setForm({ name: '', description: '' }); setShowModal(true); };
  const handleDelete = async (id) => { if (!confirm('Delete?')) return; try { await api.delete(`/brands/${id}`); toast.success('Deleted'); fetch(); } catch (e) { toast.error('Failed'); } };

  const columns = [
    { header: 'Brand', render: r => (
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center"><Tag size={18} className="text-white" /></div>
        <div><p className="font-semibold dark:text-white">{r.name}</p>{r.description && <p className="text-xs text-dark-400">{r.description}</p>}</div>
      </div>
    )},
    { header: 'Products', render: r => <span className="font-semibold">{r.Products?.length || 0}</span> },
    { header: 'Status', render: r => <Badge color={r.status ? 'success' : 'danger'}>{r.status ? 'Active' : 'Inactive'}</Badge> },
    { header: 'Actions', render: r => (
      <div className="flex gap-1">
        <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Edit size={15} /></button>
        <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500"><Trash2 size={15} /></button>
      </div>
    )},
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Brands" subtitle={`${brands.length || 0} brands`}>
        <Button icon={Plus} onClick={handleNew}>Add Brand</Button>
      </PageHeader>
      <Card noPad><DataTable columns={columns} data={brands} loading={loading} /></Card>
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Brand' : 'Add Brand'}
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="brandForm">{editing ? 'Update' : 'Create'}</Button></>}>
        <form id="brandForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Brand Name *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
          <Input label="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
