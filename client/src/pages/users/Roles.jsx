import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Input } from '../../components/ui';
import { Shield, Plus, Edit, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Roles() {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', slug: '' });

  const fetchRoles = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/auth/roles');
      setRoles(data);
    } catch (e) { toast.error('Failed to fetch roles'); }
    setLoading(false);
  };

  useEffect(() => { fetchRoles(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/auth/roles/${editing.id}`, form);
        toast.success('Role updated');
      } else {
        await api.post('/auth/roles', form);
        toast.success('Role created');
      }
      setShowModal(false); setEditing(null); fetchRoles();
    } catch (e) { toast.error(e.response?.data?.message || 'Error saving role'); }
  };

  const handleEdit = (r) => {
    setEditing(r);
    setForm({ name: r.name, slug: r.slug, description: r.description || '' });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this role? Users assigned to this role may lose access.')) return;
    try {
      await api.delete(`/auth/roles/${id}`);
      toast.success('Role deleted');
      fetchRoles();
    } catch (e) { toast.error('Failed to delete role'); }
  };

  const columns = [
    { header: 'Role Name', render: r => (
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-primary-50 text-primary-600 flex items-center justify-center font-bold">
          <Shield size={16} />
        </div>
        <span className="font-semibold">{r.name}</span>
      </div>
    )},
    { header: 'Slug', render: r => <code className="text-xs bg-dark-50 px-1.5 py-0.5 rounded">{r.slug}</code> },
    { header: 'Description', key: 'description' },
    { header: 'Actions', render: r => (
      <div className="flex items-center gap-1">
        <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-primary-600 transition-colors"><Edit size={16} /></button>
        {!['super_admin', 'admin', 'cashier'].includes(r.slug) && (
          <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-rose-500 transition-colors"><Trash2 size={16} /></button>
        )}
      </div>
    )},
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Roles" subtitle="Manage system access levels">
        <Button icon={Plus} onClick={() => { setEditing(null); setForm({ name: '', slug: '', description: '' }); setShowModal(true); }}>Add Role</Button>
      </PageHeader>

      <Card noPad>
        <DataTable columns={columns} data={roles} loading={loading} />
      </Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Role' : 'Add Role'}
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="roleForm">{editing ? 'Update' : 'Create'}</Button></>}>
        <form id="roleForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Role Name *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
          <Input label="Slug (System Name) *" value={form.slug} onChange={e => setForm(f => ({ ...f, slug: e.target.value }))} required 
            disabled={editing} hint="Unique identifier, e.g., 'manager' (cannot be changed later)" />
          <Input label="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
