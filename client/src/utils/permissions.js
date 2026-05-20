const normalize = (value) => String(value || '').trim().toLowerCase();

export const hasPermission = (user, module, action = 'view') => {
  const roleSlug = normalize(user?.role?.slug);
  if (roleSlug === 'super_admin' || roleSlug === 'admin') return true;

  const permissions = user?.role?.permissions;
  if (!Array.isArray(permissions) || permissions.length === 0) return true;

  const permission = permissions.find((item) => normalize(item.module) === normalize(module));
  if (!permission) return false;
  return !!permission[`can_${action}`];
};

export const getFirstAllowedPath = (user) => {
  const preferredModules = [
    { module: 'dashboard', path: '/' },
    { module: 'sales', path: '/pos' },
    { module: 'purchases', path: '/purchases' },
    { module: 'customers', path: '/customers' },
    { module: 'suppliers', path: '/suppliers' },
    { module: 'products', path: '/products' },
    { module: 'finance', path: '/finance/bank' },
    { module: 'reports', path: '/reports/customer' },
    { module: 'shareholders', path: '/shareholders' },
    { module: 'settings', path: '/settings' },
  ];

  const firstAllowed = preferredModules.find((item) => hasPermission(user, item.module, 'view'));
  return firstAllowed?.path || '/';
};
