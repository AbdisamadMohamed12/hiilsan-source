import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import { useThemeStore } from '../../stores';
import api from '../../services/api';

const breadcrumbFor = (pathname) => {
  if (pathname.startsWith('/suppliers')) return ['Home', 'Supplier', 'Supplier List'];
  if (pathname.startsWith('/vendor-payments')) return ['Home', 'Supplier', 'Supplier Payment'];
  if (pathname.startsWith('/pos')) return ['Home', 'Sales', 'POS Sale'];
  if (pathname.startsWith('/customers')) return ['Home', 'Customer', 'Customer List'];
  if (pathname.startsWith('/purchases')) return ['Home', 'Purchase', 'Purchase List'];
  if (pathname.startsWith('/finance/employee-payments')) return ['Home', 'Finance', 'Employee Payments'];
  if (pathname.startsWith('/finance/other-payables')) return ['Home', 'Finance', 'Other Payables'];
  if (pathname.startsWith('/reports/sales')) return ['Home', 'Reports', 'Sales Report'];
  if (pathname.startsWith('/reports/purchases')) return ['Home', 'Reports', 'Purchase Report'];
  if (pathname.startsWith('/reports/low-stock')) return ['Home', 'Reports', 'Low Stock Report'];
  if (pathname.startsWith('/reports/customer')) return ['Home', 'Reports', 'Customer Report'];
  if (pathname.startsWith('/reports/inventory')) return ['Home', 'Reports', 'Inventory Report'];
  if (pathname.startsWith('/reports/vendor')) return ['Home', 'Reports', 'Supplier Report'];
  if (pathname.startsWith('/reports')) return ['Home', 'Reports'];
  return ['Home', 'Dashboard'];
};

export default function Layout() {
  const { sidebarCollapsed } = useThemeStore();
  const location = useLocation();
  const crumbs = breadcrumbFor(location.pathname);

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const { data } = await api.get('/settings');
        if (!active || !data) return;
        localStorage.setItem('company_name', data.company_name || 'Hiilsan');
        localStorage.setItem('currency', data.company_currency || data.currency || 'USD');
        localStorage.setItem('currency_symbol', data.currency_symbol || '$');
        window.dispatchEvent(new Event('app-settings-updated'));
      } catch (e) {
        // ignore settings sync errors for layout render
      }
    };
    loadSettings();
    return () => { active = false; };
  }, []);

  return (
    <div className="min-h-screen font-sans bg-[#f1f3f6] text-[#0F172A] transition-colors duration-300 print:bg-white">
      <div className="no-print"><Sidebar /></div>
      <div 
        className="flex flex-col flex-1 transition-all duration-300 min-h-screen print-reset-padding"
        style={{ paddingLeft: sidebarCollapsed ? '76px' : '260px' }}
      >
        <div className="no-print"><Navbar /></div>
        <div className="no-print border-b border-[#d9dee8] bg-[#f6f7f9] px-4 py-3 sm:px-6 lg:px-7">
          <div className="flex justify-end text-[13px] font-semibold text-[#64748B]">
            <span className="rounded-sm bg-white/70 px-2 py-1">
              {crumbs.map((crumb, index) => (
                <span key={crumb}>
                  <span className={index === crumbs.length - 1 ? 'text-[#0F766E]' : 'text-[#64748B]'}>{crumb}</span>
                  {index < crumbs.length - 1 && <span className="px-1.5 text-[#94A3B8]">/</span>}
                </span>
              ))}
            </span>
          </div>
        </div>
        <main className="w-full max-w-[1680px] mx-auto px-4 py-5 sm:px-6 lg:px-7 print:p-0 print:max-w-full">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
