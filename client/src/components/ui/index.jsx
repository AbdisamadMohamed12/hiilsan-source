import { ChevronDown } from 'lucide-react';
export { default as ReportLayout } from './ReportLayout';
export { default as ReportTable } from './ReportTable';

export function StatCard({ title, value, icon: Icon, trend, trendValue, color = 'success', className = '' }) {
  const styles = {
    success: 'bg-emerald-50 text-emerald-600',
    warning: 'bg-orange-50 text-orange-500',
    danger: 'bg-red-50 text-red-500',
    info: 'bg-blue-50 text-blue-600',
    primary: 'bg-emerald-50 text-emerald-600',
  };
  const iconStyle = styles[color] || styles.success;

  return (
    <div className={`card-flat p-5 ${className}`}>
      <div className="flex items-start justify-between mb-2">
        <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${iconStyle}`}>
          {Icon && <Icon size={16} strokeWidth={2.5} />}
        </div>
        {trend !== undefined && (
          <div className={`flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${trend >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'}`}>
            <span>{Math.abs(trend)}%</span>
          </div>
        )}
      </div>
      <div>
        <p className="text-[12px] font-bold text-[#64748B] uppercase tracking-wide">{title}</p>
        <p className="text-2xl font-black text-[#0F172A] tracking-tight">{value}</p>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  const path = window.location.pathname.split('/').filter(Boolean);
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
      <div>
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">
          <span>Dashboard</span>
          {path.length > 0 && path.map((p, i) => (
            <span key={i} className="flex items-center gap-1.5">
              <span className="opacity-40">/</span>
              <span>{p.replace(/-/g, ' ')}</span>
            </span>
          ))}
        </div>
        <h1 className="text-3xl font-black text-[#0F172A] tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm font-medium text-[#64748B] mt-1">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2 flex-shrink-0">{children}</div>}
    </div>
  );
}

export function Card({ title, children, className = '', headerRight, noPad }) {
  return (
    <div className={`card-flat ${className}`}>
      {title && (
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
          <h3 className="text-sm font-black text-[#0F172A] tracking-tight">{title}</h3>
          {headerRight}
        </div>
      )}
      <div className={noPad ? '' : 'p-5'}>{children}</div>
    </div>
  );
}

export function Badge({ children, color = 'default', className = '' }) {
  const colors = {
    default: 'bg-dark-100 text-dark-600 dark:bg-dark-700 dark:text-dark-300',
    success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
    warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    danger: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
    info: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400',
    primary: 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400',
  };
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${colors[color]} ${className}`}>{children}</span>;
}

export function Button({ children, variant = 'primary', size = 'md', icon: Icon, onClick, disabled, type = 'button', className = '', loading, ...props }) {
  const variants = {
    primary: 'bg-[#059669] text-white hover:bg-[#047857] shadow-sm shadow-emerald-700/20',
    secondary: 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0] dark:bg-dark-700 dark:text-dark-200 dark:hover:bg-dark-600',
    success: 'bg-[#059669] text-white hover:bg-[#047857] shadow-sm shadow-emerald-700/20',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm shadow-rose-700/20',
    warning: 'bg-amber-500 text-white hover:bg-amber-600',
    ghost: 'text-[#475569] hover:bg-[#F1F5F9] dark:text-dark-300 dark:hover:bg-dark-700',
    outline: 'border border-[#E2E8F0] text-[#334155] hover:border-[#10B981] hover:bg-emerald-50 hover:text-[#059669] dark:border-dark-600 dark:text-dark-300 dark:hover:bg-dark-800',
  };
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2.5 text-sm', lg: 'px-6 py-3 text-base' };
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} {...props}
      className={`inline-flex items-center justify-center gap-2 font-bold rounded-2xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}>
      {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span> : Icon && <Icon size={size === 'sm' ? 14 : 16} />}
      {children}
    </button>
  );
}

export function Modal({ isOpen, onClose, title, children, size = 'md', footer }) {
  if (!isOpen) return null;
  const sizes = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', full: 'max-w-6xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm"></div>
      <div className={`relative w-full ${sizes[size]} bg-white dark:bg-dark-800 rounded-2xl shadow-2xl animate-scaleIn max-h-[90vh] flex flex-col`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-200 dark:border-dark-700">
          <h2 className="text-lg font-bold text-dark-900 dark:text-white">{title}</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-dark-100 dark:hover:bg-dark-700 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-dark-200 dark:border-dark-700">{footer}</div>}
      </div>
    </div>
  );
}

export function Input({ label, error, className = '', ...props }) {
  return (
    <div className={className}>
      {label && <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">{label}</label>}
      <input {...props}
        className={`w-full px-3 py-2.5 rounded-2xl text-sm border transition-all outline-none
          ${error ? 'border-rose-500 focus:ring-rose-500/20' : 'border-[#E2E8F0] dark:border-dark-600 focus:border-primary-500 focus:ring-4 focus:ring-primary-500/10'}
          bg-white dark:bg-dark-700 dark:text-white placeholder-dark-400`}
      />
      {error && <p className="text-xs text-rose-500 mt-1">{error}</p>}
    </div>
  );
}

export function Select({ label, options, error, className = '', ...props }) {
  return (
    <div className={className}>
      {label && <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">{label}</label>}
      <div className="relative">
        <select {...props}
          className={`w-full px-3 pr-10 py-2.5 rounded-2xl text-sm border transition-all outline-none appearance-none
            border-[#E2E8F0] dark:border-dark-600 focus:border-primary-500 focus:ring-4 focus:ring-primary-500/10
            bg-white dark:bg-dark-700 dark:text-white`}>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-dark-400" />
      </div>
      {error && <p className="text-xs text-rose-500 mt-1">{error}</p>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, message, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {Icon && <div className="w-16 h-16 rounded-2xl bg-dark-100 dark:bg-dark-700 flex items-center justify-center mb-4"><Icon size={32} className="text-dark-400" /></div>}
      <h3 className="text-lg font-semibold text-dark-700 dark:text-dark-300">{title}</h3>
      {message && <p className="text-sm text-dark-400 mt-1 max-w-md">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSpinner({ size = 'md' }) {
  const sizes = { sm: 'w-5 h-5', md: 'w-8 h-8', lg: 'w-12 h-12' };
  return (
    <div className="flex items-center justify-center py-12">
      <div className={`${sizes[size]} border-3 border-dark-200 border-t-primary-500 rounded-full animate-spin dark:border-dark-600 dark:border-t-primary-400`}></div>
    </div>
  );
}

export function DataTable({ columns, data, loading, emptyMessage = 'No data found', onRowClick }) {
  if (loading) return <LoadingSpinner />;
  if (!data?.length) return <EmptyState title={emptyMessage} />;
  return (
    <div className="overflow-x-auto rounded-b-xl">
      <table className="w-full text-sm text-left">
        <thead className="bg-[#f9fafb] border-b border-[#e5e7eb]">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{col.header}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f3f4f6]">
          {data.map((row, ri) => (
            <tr key={ri} onClick={() => onRowClick?.(row)}
              className={`hover:bg-[#f9fafb] transition-colors ${onRowClick ? 'cursor-pointer' : ''}`}>
              {columns.map((col, ci) => (
                <td key={ci} className="px-6 py-4 font-medium text-[#111827]">
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pages, total, onChange }) {
  if (!pages || pages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-dark-200 dark:border-dark-700">
      <span className="text-xs text-dark-500">Showing page {page} of {pages} ({total} total)</span>
      <div className="flex gap-1">
        <button disabled={page <= 1} onClick={() => onChange(page - 1)}
          className="px-3 py-1.5 text-xs rounded-lg border border-dark-300 dark:border-dark-600 disabled:opacity-40 hover:bg-dark-100 dark:hover:bg-dark-700 transition-colors">Previous</button>
        {Array.from({ length: Math.min(5, pages) }, (_, i) => {
          const p = page <= 3 ? i + 1 : page + i - 2;
          if (p < 1 || p > pages) return null;
          return (
            <button key={p} onClick={() => onChange(p)}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${p === page ? 'bg-primary-500 text-white' : 'border border-dark-300 dark:border-dark-600 hover:bg-dark-100 dark:hover:bg-dark-700'}`}>
              {p}
            </button>
          );
        })}
        <button disabled={page >= pages} onClick={() => onChange(page + 1)}
          className="px-3 py-1.5 text-xs rounded-lg border border-dark-300 dark:border-dark-600 disabled:opacity-40 hover:bg-dark-100 dark:hover:bg-dark-700 transition-colors">Next</button>
      </div>
    </div>
  );
}
