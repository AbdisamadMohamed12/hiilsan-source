import { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Boxes,
  Building,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CircleDot,
  ClipboardList,
  CreditCard,
  DollarSign,
  Globe,
  HandCoins,
  HardDrive,
  History,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  LogOut,
  Package,
  Receipt,
  Ruler,
  Settings,
  Shield,
  ShoppingCart,
  Tag,
  TrendingDown,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  WalletCards,
} from 'lucide-react';
import { useAuthStore, useThemeStore } from '../../stores';
import { hasPermission } from '../../utils/permissions';

const groups = [
  {
    label: 'User Management',
    icon: UserCheck,
    module: 'users',
    items: [
      { label: 'Users', path: '/users', icon: UserCheck },
      { label: 'Roles', path: '/roles', icon: Shield },
      { label: 'Permissions', path: '/permissions', icon: KeyRound },
    ],
  },
  {
    label: 'Customer',
    icon: Users,
    module: 'customers',
    items: [
      { label: 'Customer List', path: '/customers', icon: Users },
      { label: 'POS Sales', path: '/pos', icon: ShoppingCart },
      { label: 'Invoices', path: '/sales', icon: Receipt },
      { label: 'Customer Payments', path: '/customer-payments', icon: DollarSign },
      { label: 'Sales Returns', path: '/sales-return', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Supplier',
    icon: Building2,
    module: 'suppliers',
    items: [
      { label: 'Supplier List', path: '/suppliers', icon: Building2 },
      { label: 'Purchase Cash', path: '/purchases', icon: Truck },
      { label: 'Purchase Credit', path: '/purchase-credit', icon: CreditCard },
      { label: 'Supplier Payments', path: '/vendor-payments', icon: DollarSign },
      { label: 'Purchase Returns', path: '/purchase-return', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Inventory',
    icon: Boxes,
    module: 'products',
    items: [
      { label: 'Products', path: '/products', icon: Package },
      { label: 'Categories', path: '/categories', icon: Layers },
      { label: 'Brands', path: '/brands', icon: Tag },
      { label: 'Units', path: '/units', icon: Ruler },
      { label: 'Stock In', path: '/stock-in', icon: TrendingUp },
      { label: 'Stock Out', path: '/stock-out', icon: TrendingDown },
      { label: 'Adjustments', path: '/adjustments', icon: ArrowLeftRight },
      { label: 'Transfers', path: '/transfers', icon: ArrowLeftRight },
      { label: 'Stock Count', path: '/stock-count', icon: ClipboardList },
      { label: 'Low Stock', path: '/low-stock', icon: AlertTriangle },
      { label: 'Movement History', path: '/movements', icon: History },
    ],
  },
  {
    label: 'Shareholder',
    icon: HandCoins,
    module: 'shareholders',
    items: [
      { label: 'Shareholder List', path: '/shareholders', icon: Users },
      { label: 'Investments', path: '/investments', icon: TrendingUp },
      { label: 'Withdrawals', path: '/withdrawals', icon: TrendingDown },
    ],
  },
  {
    label: 'Finance',
    icon: WalletCards,
    module: 'finance',
    items: [
      { label: 'Bank Accounts', path: '/finance/bank', icon: Landmark },
      { label: 'Bank Deposit', path: '/finance/bank-deposit', icon: CircleDollarSign },
      { label: 'Bank Transfers', path: '/finance/bank-transfer', icon: ArrowLeftRight },
      { label: 'Tax Payments', path: '/finance/tax-payments', icon: Receipt },
      { label: 'Other Income', path: '/finance/other-income', icon: CircleDollarSign },
      { label: 'Other Payables', path: '/finance/other-payables', icon: CreditCard },
      { label: 'Expenses', path: '/expenses', icon: Receipt },
      { label: 'Employee Payments', path: '/finance/employee-payments', icon: Users },
      { label: 'Fixed Assets', path: '/finance/assets', icon: Building },
      { label: 'Chart of Accounts', path: '/finance/accounts', icon: BookOpen },
      { label: 'Journal Entries', path: '/finance/journal', icon: BookOpen },
    ],
  },
  {
    label: 'Reports',
    icon: BarChart3,
    module: 'reports',
    items: [
      { label: 'Sales Report', path: '/reports/sales', icon: ShoppingCart },
      { label: 'Purchase Report', path: '/reports/purchases', icon: Truck },
      { label: 'Customer Report', path: '/reports/customer', icon: Users },
      { label: 'Inventory Report', path: '/reports/inventory', icon: Package },
      { label: 'Low Stock Report', path: '/reports/low-stock', icon: AlertTriangle },
      { label: 'Supplier Report', path: '/reports/vendor', icon: Building2 },
      { label: 'Shareholder Report', path: '/reports/share', icon: HandCoins },
      { label: 'Asset Report', path: '/reports/asset', icon: Building },
      { label: 'Expense Report', path: '/reports/expenses', icon: Receipt },
      { label: 'Bank Report', path: '/reports/bank', icon: Landmark },
      { label: 'Profitability', path: '/reports/profitability', icon: BarChart3 },
      { label: 'Profit and Loss', path: '/reports/profit-loss', icon: TrendingUp },
      { label: 'Balance Sheet', path: '/reports/balance-sheet', icon: BookOpen },
      { label: 'Cash Flow', path: '/reports/cash-flow', icon: TrendingDown },
      { label: 'Trial Balance', path: '/reports/trial-balance', icon: BookOpen },
    ],
  },
  {
    label: 'Settings',
    icon: Settings,
    module: 'settings',
    items: [
      { label: 'General Settings', path: '/settings', icon: Settings },
      { label: 'Tax Setup', path: '/settings/tax', icon: Globe },
      { label: 'Backup', path: '/settings/backup', icon: HardDrive },
    ],
  },
];

const isPathActive = (pathname, path) => {
  if (path === '/') return pathname === '/';
  return pathname === path || pathname.startsWith(`${path}/`);
};

const activeGroupsForPath = (pathname) => groups.reduce((acc, group) => {
  if (group.items.some((item) => isPathActive(pathname, item.path))) acc[group.label] = true;
  return acc;
}, {});

export default function Sidebar() {
  const location = useLocation();
  const { sidebarCollapsed, toggleSidebar } = useThemeStore();
  const { user, logout } = useAuthStore();
  const [openGroups, setOpenGroups] = useState(() => activeGroupsForPath(location.pathname));
  const [companyName, setCompanyName] = useState(() => localStorage.getItem('company_name') || 'Hiilsan');

  useEffect(() => {
    setOpenGroups((prev) => ({ ...prev, ...activeGroupsForPath(location.pathname) }));
  }, [location.pathname]);

  useEffect(() => {
    const refreshName = () => setCompanyName(localStorage.getItem('company_name') || 'Hiilsan');
    window.addEventListener('app-settings-updated', refreshName);
    window.addEventListener('storage', refreshName);
    return () => {
      window.removeEventListener('app-settings-updated', refreshName);
      window.removeEventListener('storage', refreshName);
    };
  }, []);

  const initials = useMemo(() => {
    const raw = String(user?.name || 'SA').trim();
    return raw.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'SA';
  }, [user?.name]);

  const visibleGroups = groups.filter((group) => hasPermission(user, group.module, 'view'));
  const dashboardVisible = hasPermission(user, 'dashboard', 'view');

  return (
    <aside
      className={[
        'fixed left-0 top-0 z-40 flex h-screen flex-col bg-[#064E3B] text-white border-r border-white/10',
        'transition-all duration-300 ease-in-out',
        sidebarCollapsed ? 'w-[76px]' : 'w-[260px]',
      ].join(' ')}
    >
      <div className="border-b border-white/10 px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-lg font-black text-[#064E3B]">
            H
          </div>
          {!sidebarCollapsed && (
            <div className="leading-tight">
              <p className="max-w-[168px] text-[17px] font-bold leading-5 tracking-tight text-white/95 break-words">
                {companyName}
              </p>
              <p className="text-xs font-semibold text-emerald-100">Business Management</p>
            </div>
          )}
        </div>
      </div>

      <div className="border-b border-white/10 px-4 py-3">
        <div className="rounded-2xl border border-white/10 bg-[#065F46] p-2.5">
          <div className={`flex ${sidebarCollapsed ? 'justify-center' : 'items-center gap-3'}`}>
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-emerald-300/30 bg-emerald-500/20 text-xl font-black">
              {initials}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-[14px] font-extrabold">{user?.name || 'Super Admin'}</p>
                <p className="truncate text-xs font-semibold text-emerald-100">{user?.role?.name || 'Super Admin'}</p>
                <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-100">
                  <CircleDot size={10} className="fill-emerald-400 text-emerald-400" />
                  Admin Online
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 custom-scrollbar">
        {dashboardVisible && (
          <NavLink
            to="/"
            end
            className={({ isActive }) => [
              'mb-1.5 flex items-center rounded-xl border border-transparent text-emerald-100 transition-all',
              sidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-3.5 py-2.5',
              isActive ? 'bg-[#10B981] text-white shadow-[0_4px_14px_rgba(16,185,129,0.32)]' : 'hover:bg-[#047857] hover:text-white',
            ].join(' ')}
            title={sidebarCollapsed ? 'Dashboard' : ''}
          >
            <LayoutDashboard size={18} />
            {!sidebarCollapsed && <span className="text-[15px] font-semibold">Dashboard</span>}
          </NavLink>
        )}

        {visibleGroups.map((group) => {
          const GroupIcon = group.icon;
          const isOpen = !!openGroups[group.label];
          const active = group.items.some((item) => isPathActive(location.pathname, item.path));
          const visibleItems = group.items.filter((item) => hasPermission(user, group.module, 'view'));
          if (visibleItems.length === 0) return null;

          if (sidebarCollapsed) {
            const activeItem = visibleItems.find((item) => isPathActive(location.pathname, item.path));
            const target = activeItem?.path || visibleItems[0].path;
            return (
              <NavLink
                key={group.label}
                to={target}
                className={[
                  'mb-1.5 flex items-center justify-center rounded-xl border border-transparent p-3 text-emerald-100 transition-all',
                  active ? 'bg-[#10B981] text-white shadow-[0_4px_14px_rgba(16,185,129,0.32)]' : 'hover:bg-[#047857] hover:text-white',
                ].join(' ')}
                title={group.label}
              >
                <GroupIcon size={18} />
              </NavLink>
            );
          }

          return (
            <div key={group.label} className="mb-1.5">
              <button
                type="button"
                onClick={() => setOpenGroups((prev) => ({ ...prev, [group.label]: !prev[group.label] }))}
                className={[
                  'flex w-full items-center justify-between rounded-xl border border-transparent px-3.5 py-2.5 text-left text-emerald-100 transition-all',
                  active ? 'bg-[#10B981] text-white shadow-[0_4px_14px_rgba(16,185,129,0.32)]' : 'hover:bg-[#047857] hover:text-white',
                ].join(' ')}
              >
                <span className="flex items-center gap-3">
                  <GroupIcon size={18} />
                  <span className="text-[15px] font-semibold">{group.label}</span>
                </span>
                <ChevronDown size={16} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>

              <div className={`grid transition-all duration-300 ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden">
                  <div className="ml-8 mr-1 mt-1.5 space-y-1 rounded-md border-l border-white/20 pl-3">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          className={({ isActive }) => [
                            'flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] font-medium transition-all',
                            isActive ? 'bg-[#10B981] text-white' : 'text-emerald-100 hover:bg-[#047857] hover:text-white',
                          ].join(' ')}
                        >
                          <Icon size={14} />
                          {item.label}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

      </div>

      <div className="border-t border-white/10 px-3 py-3">
        <button
          type="button"
          onClick={logout}
          className={[
            'w-full rounded-xl text-emerald-100 transition-all hover:bg-[#047857] hover:text-white',
            'flex items-center',
            sidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-3.5 py-2.5',
          ].join(' ')}
        >
          <LogOut size={18} />
          {!sidebarCollapsed && <span className="text-[15px] font-semibold">Logout</span>}
        </button>

        <button
          type="button"
          onClick={toggleSidebar}
          className={[
            'mt-2 w-full rounded-xl border border-white/15 bg-[#065F46] text-white transition-all hover:bg-[#047857]',
            sidebarCollapsed ? 'p-3' : 'py-2',
            'flex items-center justify-center',
          ].join(' ')}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>
    </aside>
  );
}
