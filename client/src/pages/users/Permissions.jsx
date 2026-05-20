import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Input, Badge } from '../../components/ui';
import { Shield, Check, X, Search } from 'lucide-react';
import toast from 'react-hot-toast';

const MODULES = [
  'dashboard',
  'sales',
  'purchases',
  'customers',
  'suppliers',
  'products',
  'expenses',
  'finance',
  'reports',
  'shareholders',
  'users',
  'settings',
  'notifications',
];

export default function Permissions() {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [search, setSearch] = useState('');

  const fetchRoles = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/auth/roles');
      setRoles(data);
      if (data.length) {
        const stillSelected = selectedRole ? data.find(role => role.id === selectedRole.id) : null;
        setSelectedRole(stillSelected || data[0]);
      }
    } catch (e) { toast.error('Failed to fetch roles'); }
    setLoading(false);
  };

  useEffect(() => { fetchRoles(); }, []);

  useEffect(() => {
    if (selectedRole?.permissions) {
      const perms = {};
      selectedRole.permissions.forEach(p => {
        perms[p.module] = { can_view: !!p.can_view, can_create: !!p.can_create, can_edit: !!p.can_edit, can_delete: !!p.can_delete };
      });
      setPermissions(perms);
    }
  }, [selectedRole]);

  const togglePerm = (module, action) => {
    if (selectedRole?.slug === 'super_admin') return toast.error('Super Admin permissions cannot be modified');
    setPermissions(prev => ({
      ...prev,
      [module]: { ...(prev[module] || { can_view: false, can_create: false, can_edit: false, can_delete: false }), [action]: !(prev[module]?.[action]) },
    }));
  };

  const savePermissions = async () => {
    try {
      const fullPermissions = MODULES.reduce((acc, moduleName) => {
        acc[moduleName] = {
          can_view: !!permissions[moduleName]?.can_view,
          can_create: !!permissions[moduleName]?.can_create,
          can_edit: !!permissions[moduleName]?.can_edit,
          can_delete: !!permissions[moduleName]?.can_delete,
        };
        return acc;
      }, {});

      await api.put(`/auth/roles/${selectedRole.id}/permissions`, { permissions: fullPermissions });
      await fetchRoles();
      toast.success(`Permissions for ${selectedRole.name} updated successfully!`);
    } catch (e) {
      const status = e?.response?.status;
      if (status === 404) {
        return toast.error('Permissions API not found. Please restart backend server.');
      }
      toast.error(e.response?.data?.message || 'Failed to save permissions');
    }
  };

  const filteredModules = MODULES.filter(m => m.replace(/_/g, ' ').toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader title="Permissions" subtitle="Configure module-level access for each system role" />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Role Selection Sidebar */}
        <div className="lg:col-span-1 space-y-3">
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest px-2">Select Role</p>
          <div className="space-y-1">
            {roles.map(role => (
              <button key={role.id} onClick={() => setSelectedRole(role)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all border
                  ${selectedRole?.id === role.id 
                    ? 'border-primary-500 bg-primary-50 text-primary-700' 
                    : 'border-dark-100 bg-white hover:border-dark-300 text-dark-600'}`}>
                <div className="flex items-center gap-3">
                  <Shield size={16} className={selectedRole?.id === role.id ? 'text-primary-600' : 'text-dark-400'} />
                  <span className="font-semibold text-sm capitalize">{role.name}</span>
                </div>
                {selectedRole?.id === role.id && <Check size={14} />}
              </button>
            ))}
          </div>
        </div>

        {/* Permissions Table */}
        <div className="lg:col-span-3">
          <Card className="!p-0 overflow-hidden">
            <div className="p-4 border-b border-dark-100 dark:border-dark-700 bg-dark-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
                <input type="text" placeholder="Filter modules..." value={search} onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 rounded-lg text-xs border border-dark-200 focus:border-primary-500 outline-none bg-white" />
              </div>
              <Button icon={Shield} size="sm" onClick={savePermissions} disabled={selectedRole?.slug === 'super_admin'}>Save All Changes</Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-dark-200 dark:border-dark-700 bg-dark-50/30">
                    <th className="text-left px-6 py-3 text-[10px] font-bold text-dark-500 uppercase tracking-widest">Module</th>
                    <th className="text-center px-4 py-3 text-[10px] font-bold text-dark-500 uppercase tracking-widest">View</th>
                    <th className="text-center px-4 py-3 text-[10px] font-bold text-dark-500 uppercase tracking-widest">Create</th>
                    <th className="text-center px-4 py-3 text-[10px] font-bold text-dark-500 uppercase tracking-widest">Edit</th>
                    <th className="text-center px-4 py-3 text-[10px] font-bold text-dark-500 uppercase tracking-widest">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-100 dark:divide-dark-700/50">
                  {filteredModules.map(mod => {
                    const perm = permissions[mod] || {};
                    return (
                      <tr key={mod} className="hover:bg-dark-50/30 transition-colors">
                        <td className="px-6 py-3 font-semibold text-dark-700 dark:text-white capitalize">{mod.replace(/_/g, ' ')}</td>
                        {['can_view', 'can_create', 'can_edit', 'can_delete'].map(action => (
                          <td key={action} className="text-center px-4 py-3">
                            <button onClick={() => togglePerm(mod, action)}
                              className={`w-7 h-7 rounded-lg flex items-center justify-center mx-auto transition-all border
                                ${perm[action]
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                                  : 'bg-white border-dark-200 text-dark-300 hover:border-dark-400'
                                }`}>
                              {perm[action] ? <Check size={14} strokeWidth={3} /> : <X size={14} />}
                            </button>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
