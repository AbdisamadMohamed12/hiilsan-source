import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input, Select, Badge } from '../../components/ui';
import { Plus, Search, Edit, Trash2, Shield, UserCheck } from 'lucide-react';
import { formatDateTime, getStatusColor } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', role_id: 6, status: 'active' });

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const [usersRes, rolesRes] = await Promise.all([api.get('/auth/users'), api.get('/auth/roles')]);
      setUsers(usersRes.data.data || usersRes.data);
      setRoles(rolesRes.data);
    } catch (e) {}
    setLoading(false);
  };

  useEffect(() => { fetchUsers(); }, []);

  const filtered = users.filter(u => u.name?.toLowerCase().includes(search.toLowerCase()) || u.email?.toLowerCase().includes(search.toLowerCase()));

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        const updateData = { ...form };
        if (!updateData.password) delete updateData.password;
        await api.put(`/auth/users/${editing.id}`, updateData);
        toast.success('User updated');
      } else {
        await api.post('/auth/register', form);
        toast.success('User created');
      }
      setShowModal(false); setEditing(null); fetchUsers();
    } catch (e) { toast.error(e.response?.data?.message || 'Error'); }
  };

  const handleEdit = (u) => {
    setEditing(u);
    setForm({ name: u.name, email: u.email, password: '', phone: u.phone || '', role_id: u.role_id, status: u.status });
    setShowModal(true);
  };

  const handleNew = () => {
    setEditing(null);
    setForm({ name: '', email: '', password: '', phone: '', role_id: 6, status: 'active' });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this user?')) return;
    try { await api.delete(`/auth/users/${id}`); toast.success('Deleted'); fetchUsers(); } catch (e) { toast.error('Failed'); }
  };

  const columns = [
    { header: 'User', render: r => (
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold text-sm">
          {r.name?.charAt(0)?.toUpperCase()}
        </div>
        <div>
          <p className="font-semibold text-[#111827]">{r.name}</p>
          <p className="text-xs text-gray-500">{r.email}</p>
        </div>
      </div>
    )},
    { header: 'Phone', key: 'phone' },
    { header: 'Role', render: r => (
      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 capitalize">
        {r.role?.name || 'Staff'}
      </span>
    )},
    { header: 'Status', render: r => <Badge color={r.status === 'active' ? 'success' : 'danger'}>{r.status}</Badge> },
    { header: 'Last Login', render: r => <span className="text-xs text-gray-500">{formatDateTime(r.last_login)}</span> },
    { header: 'Actions', render: r => (
      <div className="flex items-center gap-1">
        <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-emerald-600 transition-colors"><Edit size={16} /></button>
        <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-red-500 transition-colors"><Trash2 size={16} /></button>
      </div>
    )},
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="User Management" subtitle="Manage system users and their access">
        <Button icon={Plus} onClick={handleNew}>Add User</Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="!p-4 text-center">
          <p className="text-3xl font-bold text-primary-500">{users.length}</p>
          <p className="text-xs text-dark-400 mt-1">Total Users</p>
        </Card>
        <Card className="!p-4 text-center">
          <p className="text-3xl font-bold text-emerald-500">{users.filter(u => u.status === 'active').length}</p>
          <p className="text-xs text-dark-400 mt-1">Active Users</p>
        </Card>
        <Card className="!p-4 text-center">
          <p className="text-3xl font-bold text-amber-500">{roles.length}</p>
          <p className="text-xs text-dark-400 mt-1">Total Roles</p>
        </Card>
      </div>

      <Card>
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="text" placeholder="Search users..." value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-gray-200 bg-white focus:border-emerald-500 outline-none transition-colors" />
        </div>
      </Card>

      <Card noPad>
        <DataTable columns={columns} data={filtered} loading={loading} emptyMessage="No users found" />
      </Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit User' : 'Add User'}
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="userForm">{editing ? 'Update' : 'Create'}</Button></>}>
        <form id="userForm" onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Full Name *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required className="md:col-span-2" />
          <Input label="Email *" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
          <Input label={editing ? 'Password (leave blank to keep)' : 'Password *'} type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required={!editing} />
          <Input label="Phone" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
          <Select label="Role" value={form.role_id} onChange={e => setForm(f => ({ ...f, role_id: parseInt(e.target.value) }))}
            options={roles.map(r => ({ value: r.id, label: r.name }))} />
          <Select label="Status" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
            options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} />
        </form>
      </Modal>
    </div>
  );
}
