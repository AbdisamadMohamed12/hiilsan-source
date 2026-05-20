import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Input, Badge } from '../../components/ui';
import { Plus, Edit, Trash2, Layers, FolderTree } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', parent_id: '' });

  const fetch = async () => {
    setLoading(true);
    try { const { data } = await api.get('/categories'); setCategories(data.data || []); } catch (e) {}
    setLoading(false);
  };
  useEffect(() => { fetch(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, parent_id: form.parent_id || null };
      if (editing) { await api.put(`/categories/${editing.id}`, payload); toast.success('Updated'); }
      else { await api.post('/categories', payload); toast.success('Created'); }
      setShowModal(false); setEditing(null); fetch();
    } catch (e) { toast.error('Error'); }
  };

  const handleEdit = (c) => { setEditing(c); setForm({ name: c.name, description: c.description || '', parent_id: c.parent_id || '' }); setShowModal(true); };
  const handleNew = () => { setEditing(null); setForm({ name: '', description: '', parent_id: '' }); setShowModal(true); };
  const handleDelete = async (id) => { if (!confirm('Delete?')) return; try { await api.delete(`/categories/${id}`); toast.success('Deleted'); fetch(); } catch (e) { toast.error('Failed'); } };

  const columns = [
    { header: 'Category', render: r => (
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-violet-700 flex items-center justify-center"><Layers size={18} className="text-white" /></div>
        <div><p className="font-semibold dark:text-white">{r.name}</p>{r.description && <p className="text-xs text-dark-400 truncate max-w-[200px]">{r.description}</p>}</div>
      </div>
    )},
    { header: 'Parent', render: r => r.parent ? <Badge color="info">{r.parent.name}</Badge> : <span className="text-dark-400 text-xs">Root</span> },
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
      <PageHeader title="Categories" subtitle={`${categories.length || 0} categories`}>
        <Button icon={Plus} onClick={handleNew}>Add Category</Button>
      </PageHeader>
      <Card noPad><DataTable columns={columns} data={categories} loading={loading} /></Card>
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Category' : 'Add Category'}
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="catForm">{editing ? 'Update' : 'Create'}</Button></>}>
        <form id="catForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Category Name *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
          <Input label="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Parent Category</label>
            <select value={form.parent_id} onChange={e => setForm(f => ({ ...f, parent_id: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none focus:border-primary-500">
              <option value="">None (Root Level)</option>
              {categories.filter(c => c.id !== editing?.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}
