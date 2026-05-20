import { useNavigate } from 'react-router-dom';
import { useAuthStore, useNotificationStore, useThemeStore } from '../../stores';
import { hasPermission } from '../../utils/permissions';
import {
  AlertTriangle,
  Menu,
  Settings,
  ShoppingCart,
} from 'lucide-react';

export default function Navbar() {
  const navigate = useNavigate();
  const { toggleSidebar } = useThemeStore();
  const user = useAuthStore((state) => state.user);
  const { unreadCount } = useNotificationStore();

  return (
    <header className="sticky top-0 z-30 border-b border-[#dfe4ea] bg-white shadow-sm shadow-slate-900/[0.03]">
      <div className="flex h-[58px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-7">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleSidebar}
            className="mr-1 inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#dfe4ea] text-[#0f5132] transition hover:bg-[#edf7f1] lg:hidden"
            aria-label="Open navigation"
          >
            <Menu size={19} />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasPermission(user, 'sales', 'view') && (
            <button
              type="button"
              onClick={() => navigate('/pos')}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-[#19b66a] px-3 text-[13px] font-bold text-white shadow-sm transition hover:bg-[#109357]"
            >
              <ShoppingCart size={16} />
              + POS Sale
            </button>
          )}
          {hasPermission(user, 'notifications', 'view') && (
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#dfe4ea] text-[#e07a1f] transition hover:bg-amber-50"
              aria-label="Notifications"
            >
              <AlertTriangle size={18} />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e11d48] px-1 text-[9px] font-black leading-none text-white ring-2 ring-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          )}
          {hasPermission(user, 'settings', 'view') && (
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#dfe4ea] text-[#475569] transition hover:bg-slate-50 hover:text-[#0f5132]"
              aria-label="Settings"
            >
              <Settings size={18} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
