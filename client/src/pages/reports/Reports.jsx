import { useState, useEffect, useMemo, useRef } from 'react';
import api from '../../services/api';
import { Input, LoadingSpinner } from '../../components/ui';
import { formatCurrency, formatDate, exportToCSV } from '../../utils/helpers';
import { Download, FileText, HandCoins, Building, Receipt, Landmark, PieChart, Printer, ChevronDown, Search } from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import toast from 'react-hot-toast';

const moneyExact = (value) => {
  const n = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
};

const getPeriodRange = (period) => {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (period === 'today') return { from: to, to };
  if (period === 'this_week') {
    const day = now.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const fromDate = new Date(now);
    fromDate.setDate(now.getDate() + mondayOffset);
    return { from: fromDate.toISOString().slice(0, 10), to };
  }
  if (period === 'this_month') return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10), to };
  if (period === 'this_year') return { from: new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10), to };
  return { from: undefined, to: undefined };
};

const safeDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

function ReportShell({ title, subtitle, children, loading, onPDF, onCSV }) {
  return (
    <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3 animate-fadeIn">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3 border-b border-[#ccd2d9] pb-3">
        <div>
          <h1 className="text-[34px] font-semibold leading-tight text-[#111827]">{title}</h1>
          {subtitle ? <p className="mt-1 text-[13px] text-[#64748b]">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Printer size={14} />Print</button>
          <button type="button" onClick={onCSV} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827] disabled:opacity-60"><Download size={14} />Excel</button>
          <button type="button" onClick={onPDF} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827] disabled:opacity-60"><FileText size={14} />PDF</button>
        </div>
      </div>

      {loading ? <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]"><LoadingSpinner size="md" /></div> : children}
    </div>
  );
}

function genPDF(title, columns, data, dateRange) {
  const doc = new jsPDF();
  doc.setFontSize(18); doc.text(title, 14, 20);
  doc.setFontSize(10); doc.text(`Generated: ${new Date().toLocaleDateString()}${dateRange ? ` | Period: ${dateRange}` : ''}`, 14, 28);
  doc.autoTable({ startY: 35, head: [columns.map(c => c.header)], body: data.map(r => columns.map(c => c.pdf ? c.pdf(r) : r[c.key] || '')), styles: { fontSize: 8 }, headStyles: { fillColor: [59, 130, 246] } });
  doc.save(`${title.toLowerCase().replace(/ /g, '_')}.pdf`);
  toast.success('PDF downloaded');
}

// ============ SALES REPORT ============
export function SalesReport() {
  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState([]);
  const [summary, setSummary] = useState({ count: 0, totalRevenue: 0, totalTax: 0, totalCost: 0, grossProfit: 0, totalDiscount: 0 });
  const [period, setPeriod] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const [sortBy, setSortBy] = useState('date_desc');
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;
  const showCustomRange = period === 'custom';

  useEffect(() => {
    const fetchReport = async () => {
      setLoading(true);
      try {
        const range = showCustomRange ? { from, to } : getPeriodRange(period);
        const params = {};
        if (range.from) params.from = range.from;
        if (range.to) params.to = range.to;
        const res = await api.get('/reports/sales', { params });
        setSales(res.data?.sales || []);
        setSummary(res.data?.summary || {});
      } catch (error) {
        setSales([]);
        setSummary({ count: 0, totalRevenue: 0, totalTax: 0, totalCost: 0, grossProfit: 0, totalDiscount: 0 });
      } finally {
        setLoading(false);
      }
    };
    fetchReport();
  }, [period, from, to, showCustomRange]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = sales.filter((row) => {
      const st = String(row.payment_status || row.status || '').toLowerCase();
      if (status !== 'all' && st !== status) return false;
      if (!q) return true;
      return String(row.invoice_no || '').toLowerCase().includes(q) || String(row.customer?.name || '').toLowerCase().includes(q);
    });

    return [...rows].sort((a, b) => {
      if (sortBy === 'date_asc') return new Date(a.sale_date || a.createdAt || a.created_at) - new Date(b.sale_date || b.createdAt || b.created_at);
      if (sortBy === 'amount_desc') return Number(b.total || 0) - Number(a.total || 0);
      if (sortBy === 'amount_asc') return Number(a.total || 0) - Number(b.total || 0);
      return new Date(b.sale_date || b.createdAt || b.created_at) - new Date(a.sale_date || a.createdAt || a.created_at);
    });
  }, [sales, search, status, sortBy]);

  useEffect(() => { setPage(1); }, [search, status, sortBy]);
  const pages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const startIdx = filteredRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, filteredRows.length);
  const pagedRows = filteredRows.slice((page - 1) * rowsPerPage, (page - 1) * rowsPerPage + rowsPerPage);

  const topProducts = useMemo(() => {
    const map = new Map();
    sales.forEach((sale) => {
      (sale.items || []).forEach((item) => {
        const key = item.product_id || item.product_name;
        const prev = map.get(key) || { name: item.product_name || 'Product', qty: 0, revenue: 0 };
        prev.qty += Number(item.qty || 0);
        prev.revenue += Number(item.total || 0);
        map.set(key, prev);
      });
    });
    return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  }, [sales]);

  const tableTotals = useMemo(() => filteredRows.reduce((acc, row) => {
    acc.total += Number(row.total || 0);
    acc.paid += Number(row.paid || 0);
    acc.due += Number(row.due || 0);
    return acc;
  }, { total: 0, paid: 0, due: 0 }), [filteredRows]);

  const exportRows = filteredRows.map((row) => ({
    invoice: row.invoice_no,
    date: formatDate(row.sale_date || row.createdAt || row.created_at),
    customer: row.customer?.name || 'Walk-in',
    total: moneyExact(row.total),
    paid: moneyExact(row.paid),
    due: moneyExact(row.due),
    payment: row.payment_status || '-',
    status: row.status || '-',
  }));
  const exportColumns = [
    { header: 'Invoice', key: 'invoice' }, { header: 'Date', key: 'date' }, { header: 'Customer', key: 'customer' },
    { header: 'Total', key: 'total' }, { header: 'Paid', key: 'paid' }, { header: 'Due', key: 'due' }, { header: 'Payment', key: 'payment' }, { header: 'Status', key: 'status' },
  ];

  return (
    <div className="mx-auto max-w-[1140px] rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Sales<br />Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[112px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option><option value="this_week">This week</option><option value="this_month">This month</option><option value="this_year">This year</option><option value="all">All</option><option value="custom">Custom</option>
              </select><ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[112px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="unpaid">Unpaid</option><option value="completed">Completed</option>
              </select><ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(exportRows, 'sales_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Sales Report', exportColumns, exportRows, `Period: ${period}`)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><FileText size={14} />PDF</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showCustomRange && (
              <>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 rounded-lg border border-[#bfc4cc] bg-white px-3 text-sm text-[#111827]" />
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 rounded-lg border border-[#bfc4cc] bg-white px-3 text-sm text-[#111827]" />
              </>
            )}
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[180px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
            </div>
          </div>
        </div>
      </div>

      <div className="mb-3 border-b border-[#ccd2d9]">
        <button onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'summary' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Summary</button>
        <button onClick={() => setActiveTab('detailed')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'detailed' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Detailed</button>
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]">Loading report...</div>
      ) : activeTab === 'summary' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">Invoices</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{summary.count || 0}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">Net Revenue</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{moneyExact(summary.totalRevenue || 0)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">Tax Collected</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{moneyExact(summary.totalTax || 0)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">COGS</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{moneyExact(summary.totalCost || 0)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">Gross Profit</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{moneyExact(summary.grossProfit || 0)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">Discounts</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{moneyExact(summary.totalDiscount || 0)}</p></div>
          </div>

          <div className="rounded-xl border border-[#ccd1d8] bg-white p-3">
            <p className="text-sm font-semibold text-[#111827]">Top-selling products</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead className="bg-[#f4f5f1]">
                  <tr>{['Product', 'Qty', 'Revenue'].map((h) => <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#111827]">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {topProducts.map((p, i) => (
                    <tr key={`${p.name}-${i}`} className="border-t border-[#eceff3] text-sm text-[#111827]">
                      <td className="px-3 py-2 font-medium">{p.name}</td>
                      <td className="px-3 py-2">{p.qty}</td>
                      <td className="px-3 py-2 font-mono">{moneyExact(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">{filteredRows.length} invoices</p>
            <div className="relative">
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="h-9 w-[155px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-7 text-sm text-[#111827]">
                <option value="date_desc">Sort: Newest</option><option value="date_asc">Sort: Oldest</option><option value="amount_desc">Sort: High total</option><option value="amount_asc">Sort: Low total</option>
              </select><ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
          </div>
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full min-w-[980px]">
              <thead className="sticky top-0 z-10 bg-[#f4f5f1]">
                <tr>{['Invoice', 'Date', 'Customer', 'Total', 'Paid', 'Due', 'Payment', 'Status'].map((h) => <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#111827]">{h}</th>)}</tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => (
                  <tr key={row.id} className="border-t border-[#eceff3] text-sm text-[#111827] hover:bg-[#f8fafc]">
                    <td className="px-3 py-2 font-medium">{row.invoice_no}</td>
                    <td className="px-3 py-2">{formatDate(row.sale_date || row.createdAt || row.created_at)}</td>
                    <td className="px-3 py-2">{row.customer?.name || 'Walk-in'}</td>
                    <td className="px-3 py-2 font-mono">{moneyExact(row.total)}</td>
                    <td className="px-3 py-2 font-mono text-[#166534]">{moneyExact(row.paid)}</td>
                    <td className="px-3 py-2 font-mono text-[#991b1b]">{moneyExact(row.due)}</td>
                    <td className="px-3 py-2">{row.payment_status || '-'}</td>
                    <td className="px-3 py-2">{row.status || '-'}</td>
                  </tr>
                ))}
                {pagedRows.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-sm text-[#6b7280]">No rows found.</td></tr>}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#d7dce3] bg-[#fafbfc] text-sm font-semibold text-[#111827]">
                  <td colSpan={3} className="px-3 py-2">Totals</td>
                  <td className="px-3 py-2 font-mono">{moneyExact(tableTotals.total)}</td>
                  <td className="px-3 py-2 font-mono text-[#166534]">{moneyExact(tableTotals.paid)}</td>
                  <td className="px-3 py-2 font-mono text-[#991b1b]">{moneyExact(tableTotals.due)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">Showing {startIdx}-{endIdx} of {filteredRows.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&lt;</button>
              <button type="button" className="h-8 min-w-8 rounded-lg border border-[#94a3b8] bg-[#eff6ff] text-sm">{page}</button>
              <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&gt;</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ PURCHASE REPORT ============
export function PurchaseReport() {
  const [loading, setLoading] = useState(true);
  const [purchases, setPurchases] = useState([]);
  const [summary, setSummary] = useState({ totalAmount: 0, count: 0 });
  const [period, setPeriod] = useState('today');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const [sortBy, setSortBy] = useState('date_desc');
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;
  const showCustomRange = period === 'custom';

  useEffect(() => {
    const fetchReport = async () => {
      setLoading(true);
      try {
        const range = showCustomRange ? { from, to } : getPeriodRange(period);
        const params = {};
        if (range.from) params.from = range.from;
        if (range.to) params.to = range.to;
        const res = await api.get('/reports/purchases', { params });
        setPurchases(res.data?.purchases || []);
        setSummary(res.data?.summary || {});
      } catch (error) {
        setPurchases([]);
        setSummary({ totalAmount: 0, count: 0 });
      } finally {
        setLoading(false);
      }
    };
    fetchReport();
  }, [period, from, to, showCustomRange]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = purchases.filter((row) => {
      if (status !== 'all' && String(row.payment_status || '').toLowerCase() !== status) return false;
      if (!q) return true;
      return String(row.reference_no || '').toLowerCase().includes(q) || String(row.supplier?.name || '').toLowerCase().includes(q);
    });

    return [...rows].sort((a, b) => {
      if (sortBy === 'date_asc') return new Date(a.purchase_date || a.createdAt || a.created_at) - new Date(b.purchase_date || b.createdAt || b.created_at);
      if (sortBy === 'amount_desc') return Number(b.total || 0) - Number(a.total || 0);
      if (sortBy === 'amount_asc') return Number(a.total || 0) - Number(b.total || 0);
      if (sortBy === 'due_desc') return Number(b.due || 0) - Number(a.due || 0);
      if (sortBy === 'due_asc') return Number(a.due || 0) - Number(b.due || 0);
      return new Date(b.purchase_date || b.createdAt || b.created_at) - new Date(a.purchase_date || a.createdAt || a.created_at);
    });
  }, [purchases, search, status, sortBy]);

  useEffect(() => { setPage(1); }, [search, status, sortBy, activeTab]);
  const pages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const startIdx = filteredRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, filteredRows.length);
  const pagedRows = filteredRows.slice((page - 1) * rowsPerPage, (page - 1) * rowsPerPage + rowsPerPage);
  const totals = filteredRows.reduce((acc, row) => {
    acc.total += Number(row.total || 0);
    acc.paid += Number(row.paid || 0);
    acc.due += Number(row.due || 0);
    return acc;
  }, { total: 0, paid: 0, due: 0 });

  const exportRows = filteredRows.map((row) => ({
    reference: row.reference_no,
    date: formatDate(row.purchase_date || row.createdAt || row.created_at),
    supplier: row.supplier?.name || '-',
    total: moneyExact(row.total),
    paid: moneyExact(row.paid),
    due: moneyExact(row.due),
    payment: row.payment_status || '-',
    status: row.status || '-',
  }));
  const exportColumns = [
    { header: 'Reference', key: 'reference' }, { header: 'Date', key: 'date' }, { header: 'Supplier', key: 'supplier' },
    { header: 'Total', key: 'total' }, { header: 'Paid', key: 'paid' }, { header: 'Due', key: 'due' }, { header: 'Payment', key: 'payment' }, { header: 'Status', key: 'status' },
  ];

  const topSuppliers = useMemo(() => {
    const map = new Map();
    purchases.forEach((row) => {
      const key = row.supplier?.id || row.supplier_id || row.supplier?.name || 'unknown';
      const existing = map.get(key) || {
        id: key,
        name: row.supplier?.name || 'Supplier',
        total: 0,
        paid: 0,
        due: 0,
      };
      existing.total += Number(row.total || 0);
      existing.paid += Number(row.paid || 0);
      existing.due += Number(row.due || 0);
      map.set(key, existing);
    });
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  }, [purchases]);

  const monthlyTrend = useMemo(() => {
    const monthMap = new Map();
    purchases.forEach((row) => {
      const d = safeDate(row.purchase_date || row.createdAt || row.created_at);
      if (!d) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short' });
      const item = monthMap.get(key) || { key, label, purchases: 0, payments: 0 };
      item.purchases += Number(row.total || 0);
      item.payments += Number(row.paid || 0);
      monthMap.set(key, item);
    });

    const sorted = [...monthMap.values()].sort((a, b) => a.key.localeCompare(b.key));
    return sorted.slice(-6);
  }, [purchases]);

  return (
    <div className="mx-auto max-w-[1140px] rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Purchase<br />Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[112px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option><option value="this_week">This week</option><option value="this_month">This month</option><option value="this_year">This year</option><option value="all">All</option><option value="custom">Custom</option>
              </select><ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[112px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="unpaid">Unpaid</option>
              </select><ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(exportRows, 'purchase_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Purchase Report', exportColumns, exportRows, `Period: ${period}`)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><FileText size={14} />PDF</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showCustomRange && (
              <>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 rounded-lg border border-[#bfc4cc] bg-white px-3 text-sm text-[#111827]" />
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 rounded-lg border border-[#bfc4cc] bg-white px-3 text-sm text-[#111827]" />
              </>
            )}
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[180px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
            </div>
          </div>
        </div>
      </div>

      <div className="mb-3 border-b border-[#ccd2d9]">
        <button onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'summary' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Summary</button>
        <button onClick={() => setActiveTab('detailed')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'detailed' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Detailed</button>
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]">Loading report...</div>
      ) : activeTab === 'summary' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Purchases</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{summary.count || 0}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Total Amount</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{moneyExact(summary.totalAmount || 0)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Total Paid</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{moneyExact(totals.paid)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Total Due</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{moneyExact(totals.due)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Suppliers</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{topSuppliers.length}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Settled Rate</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{totals.total > 0 ? ((totals.paid / totals.total) * 100).toFixed(1) : '0.0'}%</p></div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[#ccd1d8] bg-white p-3">
              <p className="text-sm font-semibold leading-none text-[#111827]">Top 5 suppliers by purchase volume</p>
              <div className="mt-2 flex gap-3 text-xs font-medium leading-none">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e4f9e]" />Purchased</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#d6b97a]" />Due</span>
              </div>
              <div className="mt-3 space-y-2">
                {topSuppliers.map((row) => {
                  const max = Math.max(1, Number(topSuppliers[0]?.total || 1));
                  const purchaseW = Math.max(8, Math.round((Number(row.total || 0) / max) * 100));
                  const dueW = Math.max(4, Math.round((Math.max(0, Number(row.due || 0)) / max) * 100));
                  return (
                    <div key={row.id} className="grid grid-cols-[1fr_82px] items-center gap-2">
                      <div>
                        <p className="truncate text-sm leading-none text-[#111827]">{row.name}</p>
                        <div className="mt-1 h-2.5 w-full rounded-full bg-[#e9edf2]"><div className="h-2.5 rounded-full bg-[#1e4f9e]" style={{ width: `${purchaseW}%` }} /></div>
                        <div className="mt-1 h-2 w-full rounded-full bg-[#f3eee0]"><div className="h-2 rounded-full bg-[#d6b97a]" style={{ width: `${dueW}%` }} /></div>
                      </div>
                      <p className="text-right text-sm font-semibold leading-none text-[#111827]">{moneyExact(row.total)}</p>
                    </div>
                  );
                })}
                {topSuppliers.length === 0 && <p className="text-sm text-[#6b7280]">No supplier activity yet.</p>}
              </div>
            </div>

            <div className="rounded-xl border border-[#ccd1d8] bg-white p-3">
              <p className="text-sm font-semibold leading-none text-[#111827]">Monthly purchase trend</p>
              <div className="mt-2 flex gap-3 text-xs font-medium leading-none">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e4f9e]" />Purchases</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#8b1e1e]" />Payments</span>
              </div>
              <div className="mt-3 h-[230px] rounded-md border border-[#eef1f4] bg-[#fafafa] p-3">
                {(() => {
                  const series = monthlyTrend.length ? monthlyTrend : [
                    { label: 'Nov', purchases: 0, payments: 0 },
                    { label: 'Dec', purchases: 0, payments: 0 },
                    { label: 'Jan', purchases: 0, payments: 0 },
                    { label: 'Feb', purchases: 0, payments: 0 },
                    { label: 'Mar', purchases: 0, payments: 0 },
                    { label: 'Apr', purchases: 0, payments: 0 },
                  ];
                  const max = Math.max(1, ...series.flatMap((m) => [Number(m.purchases || 0), Number(m.payments || 0)]));
                  return (
                    <div className="flex h-full items-end gap-5 px-2">
                      {series.map((m) => {
                        const pH = Math.max(6, Math.round((Number(m.purchases || 0) / max) * 160));
                        const payH = Math.max(6, Math.round((Number(m.payments || 0) / max) * 160));
                        return (
                          <div key={m.label} className="flex flex-1 flex-col items-center gap-1">
                            <div className="flex h-[170px] items-end gap-1">
                              <div className="w-4 rounded-t bg-[#1e4f9e]" style={{ height: `${pH}px` }} />
                              <div className="w-4 rounded-t bg-[#8b1e1e]" style={{ height: `${payH}px` }} />
                            </div>
                            <span className="text-xs text-[#64748b]">{m.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#ccd1d8] bg-white p-3">
            <p className="text-sm font-semibold text-[#111827]">Top purchase orders</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[860px]">
                <thead className="bg-[#f4f5f1]">
                  <tr>{['Reference', 'Supplier', 'Date', 'Total', 'Paid', 'Due'].map((h) => <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#111827]">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {filteredRows.slice(0, 5).map((row) => (
                    <tr key={`summary-${row.id}`} className="border-t border-[#eceff3] text-sm text-[#111827]">
                      <td className="px-3 py-2 font-medium">{row.reference_no}</td>
                      <td className="px-3 py-2">{row.supplier?.name || '-'}</td>
                      <td className="px-3 py-2">{formatDate(row.purchase_date || row.createdAt || row.created_at)}</td>
                      <td className="px-3 py-2 font-mono">{moneyExact(row.total)}</td>
                      <td className="px-3 py-2 font-mono text-[#166534]">{moneyExact(row.paid)}</td>
                      <td className="px-3 py-2 font-mono text-[#991b1b]">{moneyExact(row.due)}</td>
                    </tr>
                  ))}
                  {filteredRows.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-sm text-[#6b7280]">No rows found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">{filteredRows.length} purchases</p>
            <div className="relative">
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="h-9 w-[170px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-7 text-sm text-[#111827]">
                <option value="date_desc">Sort: Newest</option>
                <option value="date_asc">Sort: Oldest</option>
                <option value="amount_desc">Sort: High total</option>
                <option value="amount_asc">Sort: Low total</option>
                <option value="due_desc">Sort: High due</option>
                <option value="due_asc">Sort: Low due</option>
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
          </div>
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full min-w-[980px]">
              <thead className="sticky top-0 z-10 bg-[#f4f5f1]">
                <tr>{['Reference', 'Date', 'Supplier', 'Total', 'Paid', 'Due', 'Payment', 'Status'].map((h) => <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#111827]">{h}</th>)}</tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => (
                  <tr key={row.id} className="border-t border-[#eceff3] text-sm text-[#111827] hover:bg-[#f8fafc]">
                    <td className="px-3 py-2 font-medium">{row.reference_no}</td>
                    <td className="px-3 py-2">{formatDate(row.purchase_date || row.createdAt || row.created_at)}</td>
                    <td className="px-3 py-2">{row.supplier?.name || '-'}</td>
                    <td className="px-3 py-2 font-mono">{moneyExact(row.total)}</td>
                    <td className="px-3 py-2 font-mono text-[#166534]">{moneyExact(row.paid)}</td>
                    <td className="px-3 py-2 font-mono text-[#991b1b]">{moneyExact(row.due)}</td>
                    <td className="px-3 py-2">{row.payment_status || '-'}</td>
                    <td className="px-3 py-2">{row.status || '-'}</td>
                  </tr>
                ))}
                {pagedRows.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-sm text-[#6b7280]">No rows found.</td></tr>}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#d7dce3] bg-[#fafbfc] text-sm font-semibold text-[#111827]">
                  <td colSpan={3} className="px-3 py-2">Totals</td>
                  <td className="px-3 py-2 font-mono">{moneyExact(totals.total)}</td>
                  <td className="px-3 py-2 font-mono text-[#166534]">{moneyExact(totals.paid)}</td>
                  <td className="px-3 py-2 font-mono text-[#991b1b]">{moneyExact(totals.due)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">Showing {startIdx}-{endIdx} of {filteredRows.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&lt;</button>
              <button type="button" className="h-8 min-w-8 rounded-lg border border-[#94a3b8] bg-[#eff6ff] text-sm">{page}</button>
              <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&gt;</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ LOW STOCK REPORT ============
export function LowStockReport() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const res = await api.get('/inventory/low-stock');
        const data = Array.isArray(res.data) ? res.data : (res.data?.data || []);
        setRows(data);
      } catch {
        setRows([]);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const qty = Number(r.stock_qty || 0);
      const reorder = Number(r.reorder_level || 0);
      if (status === 'out' && qty > 0) return false;
      if (status === 'low' && !(qty > 0 && qty <= reorder)) return false;
      if (!q) return true;
      return String(r.name || '').toLowerCase().includes(q) || String(r.sku || '').toLowerCase().includes(q);
    });
  }, [rows, search, status]);

  useEffect(() => { setPage(1); }, [search, status]);
  const pages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const startIdx = filteredRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, filteredRows.length);
  const pagedRows = filteredRows.slice((page - 1) * rowsPerPage, (page - 1) * rowsPerPage + rowsPerPage);

  const totalStockAtRisk = filteredRows.reduce((sum, r) => sum + Number(r.stock_qty || 0), 0);
  const outCount = filteredRows.filter((r) => Number(r.stock_qty || 0) <= 0).length;
  const lowCount = filteredRows.filter((r) => Number(r.stock_qty || 0) > 0 && Number(r.stock_qty || 0) <= Number(r.reorder_level || 0)).length;

  const exportRows = filteredRows.map((r) => ({
    name: r.name, sku: r.sku || '-', category: r.category?.name || '-', stock: Number(r.stock_qty || 0), reorder: Number(r.reorder_level || 0), unit: r.unit?.abbreviation || '-',
  }));
  const exportColumns = [
    { header: 'Product', key: 'name' }, { header: 'SKU', key: 'sku' }, { header: 'Category', key: 'category' },
    { header: 'Stock', key: 'stock' }, { header: 'Reorder', key: 'reorder' }, { header: 'Unit', key: 'unit' },
  ];

  return (
    <div className="mx-auto max-w-[1140px] rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Low Stock<br />Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[112px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All</option><option value="low">Low stock</option><option value="out">Out of stock</option>
              </select><ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(exportRows, 'low_stock_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Low Stock Report', exportColumns, exportRows)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><FileText size={14} />PDF</button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[180px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]">Loading report...</div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">Low stock items</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{lowCount}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">Out of stock</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{outCount}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] uppercase text-[#64748b]">Units at risk</p><p className="mt-2 text-4xl font-semibold leading-none text-[#111827]">{totalStockAtRisk}</p></div>
          </div>

          <div className="rounded-xl border border-[#ccd1d8] bg-white">
            <div className="max-h-[520px] overflow-auto">
              <table className="w-full min-w-[920px]">
                <thead className="sticky top-0 z-10 bg-[#f4f5f1]">
                  <tr>{['Product', 'SKU', 'Category', 'Stock', 'Reorder', 'Unit', 'Status'].map((h) => <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#111827]">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {pagedRows.map((row) => {
                    const qty = Number(row.stock_qty || 0);
                    const reorder = Number(row.reorder_level || 0);
                    const statusLabel = qty <= 0 ? 'Out' : (qty <= reorder ? 'Low' : 'Normal');
                    return (
                      <tr key={row.id} className="border-t border-[#eceff3] text-sm text-[#111827] hover:bg-[#f8fafc]">
                        <td className="px-3 py-2 font-medium">{row.name}</td>
                        <td className="px-3 py-2">{row.sku || '-'}</td>
                        <td className="px-3 py-2">{row.category?.name || '-'}</td>
                        <td className="px-3 py-2">{qty}</td>
                        <td className="px-3 py-2">{reorder}</td>
                        <td className="px-3 py-2">{row.unit?.abbreviation || '-'}</td>
                        <td className="px-3 py-2">{statusLabel}</td>
                      </tr>
                    );
                  })}
                  {pagedRows.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-sm text-[#6b7280]">No rows found.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-[#e1e4e8] px-3 py-2">
              <p className="text-sm text-[#111827]">Showing {startIdx}-{endIdx} of {filteredRows.length}</p>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&lt;</button>
                <button type="button" className="h-8 min-w-8 rounded-lg border border-[#94a3b8] bg-[#eff6ff] text-sm">{page}</button>
                <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&gt;</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



// ============ VENDOR REPORT ============
export function VendorReport() {
  const [loading, setLoading] = useState(true);
  const [vendors, setVendors] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [period, setPeriod] = useState('this_month');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [vendorRes, purchaseRes] = await Promise.all([
          api.get('/suppliers?limit=500'),
          api.get('/purchases?limit=1000'),
        ]);
        setVendors(vendorRes.data.data || vendorRes.data || []);
        setPurchases(purchaseRes.data.data || purchaseRes.data || []);
      } catch (error) {
        setVendors([]);
        setPurchases([]);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [period]);

  const exactMoney = (value) => formatCurrency(parseFloat(value || 0));

  const filteredPurchases = useMemo(() => {
    const range = period === 'all' ? { from: undefined, to: undefined } : getPeriodRange(period);
    const fromDate = range.from ? new Date(`${range.from}T00:00:00`) : null;
    const toDate = range.to ? new Date(`${range.to}T23:59:59`) : null;
    return purchases.filter((p) => {
      const d = safeDate(p.purchase_date || p.createdAt || p.created_at);
      if (!d) return period === 'all';
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    });
  }, [purchases, period]);

  const allVendorRows = useMemo(() => {
    const grouped = {};
    filteredPurchases.forEach((p) => {
      const sid = Number(p.supplier_id || 0);
      if (!sid) return;
      if (!grouped[sid]) grouped[sid] = { orders: 0, totalPurchases: 0, totalPaid: 0, lastTransaction: null };
      grouped[sid].orders += 1;
      grouped[sid].totalPurchases += parseFloat(p.total || 0);
      grouped[sid].totalPaid += parseFloat(p.paid || 0);
      const txDate = p.purchase_date || p.createdAt || p.created_at;
      if (!grouped[sid].lastTransaction || new Date(txDate) > new Date(grouped[sid].lastTransaction)) {
        grouped[sid].lastTransaction = txDate;
      }
    });

    return vendors.map((vendor) => {
      const g = grouped[vendor.id] || { orders: 0, totalPurchases: 0, totalPaid: 0, lastTransaction: null };
      // Keep report payable aligned with Supplier page (single source of truth).
      const balanceDue = Math.max(0, parseFloat(vendor.balance || 0));
      return {
        ...vendor,
        orders: g.orders,
        totalPurchases: g.totalPurchases,
        totalPaid: g.totalPaid,
        lastTransaction: g.lastTransaction,
        balanceDue,
        avgOrderValue: g.orders > 0 ? g.totalPurchases / g.orders : 0,
      };
    });
  }, [vendors, filteredPurchases]);

  const vendorRows = useMemo(() => {
    const rows = [...allVendorRows];

    const q = searchText.trim().toLowerCase();
    const searched = q
      ? rows.filter((r) => r.name?.toLowerCase().includes(q) || r.company?.toLowerCase().includes(q) || r.phone?.toLowerCase().includes(q))
      : rows;

    return searched.filter((r) => {
      if (statusFilter === 'paid') return r.balanceDue <= 0;
      if (statusFilter === 'unpaid') return r.balanceDue > 0;
      if (statusFilter === 'active') return r.status === 'active';
      if (statusFilter === 'inactive') return r.status === 'inactive';
      return true;
    }).sort((a, b) => b.totalPurchases - a.totalPurchases);
  }, [allVendorRows, statusFilter, searchText]);

  const summary = useMemo(() => {
    const totalVendors = allVendorRows.length;
    const totalPurchases = allVendorRows.reduce((sum, r) => sum + r.totalPurchases, 0);
    const totalPaid = allVendorRows.reduce((sum, r) => sum + r.totalPaid, 0);
    const totalPayables = allVendorRows.reduce((sum, r) => sum + Math.max(0, r.balanceDue), 0);
    const activeVendors = allVendorRows.filter((r) => r.status === 'active').length;
    const avgOrderValue = totalPurchases > 0 ? totalPurchases / Math.max(1, allVendorRows.reduce((sum, r) => sum + r.orders, 0)) : 0;
    const settledRate = totalPurchases > 0 ? (totalPaid / totalPurchases) * 100 : 0;
    return { totalVendors, totalPurchases, totalPaid, totalPayables, activeVendors, avgOrderValue, settledRate };
  }, [allVendorRows]);

  const topVendors = [...allVendorRows].sort((a, b) => b.totalPurchases - a.totalPurchases).slice(0, 5);
  const pages = Math.max(1, Math.ceil(vendorRows.length / rowsPerPage));
  const startIdx = vendorRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, vendorRows.length);
  const pagedRows = vendorRows.slice((page - 1) * rowsPerPage, (page - 1) * rowsPerPage + rowsPerPage);

  const monthlyTrend = useMemo(() => {
    const map = new Map();
    filteredPurchases.forEach((p) => {
      const d = safeDate(p.purchase_date || p.createdAt || p.created_at);
      if (!d) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short' });
      const prev = map.get(key) || { label, purchases: 0, payments: 0 };
      prev.purchases += Number(p.total || 0);
      prev.payments += Number(p.paid || 0);
      map.set(key, prev);
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-6).map(([, v]) => v);
  }, [filteredPurchases]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, searchText]);

  const exportColumns = [
    { header: 'Vendor', key: 'name' },
    { header: 'Phone', key: 'phone' },
    { header: 'Orders', key: 'orders' },
    { header: 'Total Purchases', key: 'totalPurchases' },
    { header: 'Paid', key: 'totalPaid' },
    { header: 'Payable', key: 'balanceDue' },
  ];
  const exportRows = vendorRows.map((r) => ({
    name: r.name,
    phone: r.phone || '-',
    orders: r.orders,
    totalPurchases: formatCurrency(r.totalPurchases),
    totalPaid: formatCurrency(r.totalPaid),
    balanceDue: formatCurrency(r.balanceDue),
  }));

  return (
    <div className="mx-auto max-w-[1140px] rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Vendor<br />Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option>
                <option value="this_week">This week</option>
                <option value="this_month">This month</option>
                <option value="this_year">This year</option>
                <option value="all">All</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 w-[112px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All</option>
                <option value="paid">Paid</option>
                <option value="unpaid">Payable</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(exportRows, 'vendor_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Vendor Report', exportColumns, vendorRows, `Period: ${period}`)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><FileText size={14} />PDF</button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Search..." className="h-10 w-[180px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
      </div>

      <div className="mb-3 border-b border-[#ccd2d9]">
        <button onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'summary' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Summary</button>
        <button onClick={() => setActiveTab('detailed')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'detailed' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Detailed</button>
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]">Loading report...</div>
      ) : activeTab === 'summary' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Total Vendors</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{summary.totalVendors}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Total Purchases</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{exactMoney(summary.totalPurchases)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Total Paid</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{exactMoney(summary.totalPaid)}</p><p className="mt-1 text-sm leading-none text-[#166534]">{summary.settledRate.toFixed(0)}% settled</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Total Payables</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{exactMoney(summary.totalPayables)}</p><p className="mt-1 text-sm leading-none text-[#b91c1c]">outstanding AP</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Active Vendors</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{summary.activeVendors}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[13px] font-medium leading-none text-[#64748b] uppercase">Avg Order Value</p><p className="mt-2 text-4xl leading-none font-semibold text-[#111827]">{exactMoney(summary.avgOrderValue)}</p></div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[#ccd1d8] bg-white p-3">
              <p className="text-sm font-semibold leading-none text-[#111827]">Top 5 vendors by purchase volume</p>
              <div className="mt-2 flex gap-3 text-xs font-medium leading-none">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e4f9e]" />Purchased</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#d6b97a]" />Due</span>
              </div>
              <div className="mt-3 space-y-2">
                {topVendors.map((row) => {
                  const max = Math.max(1, Number(topVendors[0]?.totalPurchases || 1));
                  const purchaseW = Math.max(8, Math.round((Number(row.totalPurchases || 0) / max) * 100));
                  const dueW = Math.max(4, Math.round((Math.max(0, Number(row.balanceDue || 0)) / max) * 100));
                  return (
                    <div key={row.id} className="grid grid-cols-[1fr_82px] items-center gap-2">
                      <div>
                        <p className="truncate text-sm leading-none text-[#111827]">{row.name}</p>
                        <div className="mt-1 h-2.5 w-full rounded-full bg-[#e9edf2]"><div className="h-2.5 rounded-full bg-[#1e4f9e]" style={{ width: `${purchaseW}%` }} /></div>
                        <div className="mt-1 h-2 w-full rounded-full bg-[#f3eee0]"><div className="h-2 rounded-full bg-[#d6b97a]" style={{ width: `${dueW}%` }} /></div>
                      </div>
                      <p className="text-right text-sm font-semibold leading-none text-[#111827]">{exactMoney(row.totalPurchases)}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#ccd1d8] bg-white p-3">
              <p className="text-sm font-semibold leading-none text-[#111827]">Monthly purchase trend</p>
              <div className="mt-2 flex gap-3 text-xs font-medium leading-none">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e4f9e]" />Purchases</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#8b1e1e]" />Payments</span>
              </div>
              <div className="mt-4 rounded-md border border-[#eef1f4] bg-[#fafafa] p-3">
                <svg viewBox="0 0 620 230" className="h-[230px] w-full">
                  <defs>
                    <pattern id="grid-lines" width="100" height="38" patternUnits="userSpaceOnUse">
                      <path d="M 100 0 L 0 0 0 38" fill="none" stroke="#e8ecf1" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect x="0" y="0" width="620" height="190" fill="url(#grid-lines)" />
                  {(() => {
                    const series = monthlyTrend.length ? monthlyTrend : [
                      { label: 'Nov', purchases: 0, payments: 0 },
                      { label: 'Dec', purchases: 0, payments: 0 },
                      { label: 'Jan', purchases: 0, payments: 0 },
                      { label: 'Feb', purchases: 0, payments: 0 },
                      { label: 'Mar', purchases: 0, payments: 0 },
                      { label: 'Apr', purchases: 0, payments: 0 },
                    ];
                    const max = Math.max(1, ...series.flatMap((m) => [Number(m.purchases || 0), Number(m.payments || 0)]));
                    const toPoint = (idx, value) => {
                      const x = 30 + (idx * (560 / Math.max(1, series.length - 1)));
                      const y = 190 - ((Number(value || 0) / max) * 165);
                      return `${x},${y}`;
                    };
                    const purchasePoints = series.map((m, i) => toPoint(i, m.purchases)).join(' ');
                    const paymentPoints = series.map((m, i) => toPoint(i, m.payments)).join(' ');
                    return (
                      <>
                        <polyline fill="none" stroke="#1e4f9e" strokeWidth="2.5" points={purchasePoints} />
                        <polyline fill="none" stroke="#8b1e1e" strokeWidth="2.5" strokeDasharray="4 4" points={paymentPoints} />
                        {series.map((m, i) => {
                          const px = 30 + (i * (560 / Math.max(1, series.length - 1)));
                          const py = 190 - ((Number(m.purchases || 0) / max) * 165);
                          const qy = 190 - ((Number(m.payments || 0) / max) * 165);
                          return (
                            <g key={`${m.label}-${i}`}>
                              <circle cx={px} cy={py} r="3.5" fill="#1e4f9e" />
                              <circle cx={px} cy={qy} r="3.5" fill="#8b1e1e" />
                              <text x={px} y="214" textAnchor="middle" className="fill-[#6b7280] text-[10px]">{m.label}</text>
                            </g>
                          );
                        })}
                      </>
                    );
                  })()}
                </svg>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1160px]">
              <thead className="bg-[#f4f5f1]">
                <tr>
                  {['Vendor', 'Contact', 'Orders', 'Total Amount', 'Paid', 'Due', 'Last Transaction', 'Status'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => (
                  <tr key={row.id} className="border-t border-[#eceff3] text-sm leading-none text-[#111827]">
                    <td className="px-3 py-2 font-semibold">{row.name}</td>
                    <td className="px-3 py-2">{row.phone || row.email || '-'}</td>
                    <td className="px-3 py-2">{row.orders}</td>
                    <td className="px-3 py-2 font-mono">{formatCurrency(row.totalPurchases)}</td>
                    <td className="px-3 py-2 font-mono text-[#166534]">{formatCurrency(row.totalPaid)}</td>
                    <td className="px-3 py-2 font-mono text-[#991b1b]">{formatCurrency(row.balanceDue)}</td>
                    <td className="px-3 py-2">{row.lastTransaction ? formatDate(row.lastTransaction) : '-'}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${row.balanceDue > 0 ? 'bg-[#f5e8cf] text-[#a36a10]' : 'bg-[#dbeed1] text-[#2f6b13]'}`}>
                        {row.balanceDue > 0 ? 'Payable' : 'Settled'}
                      </span>
                    </td>
                  </tr>
                ))}
                {pagedRows.length === 0 && (
                  <tr><td colSpan={8} className="px-3 py-6 text-center text-sm text-[#6b7280]">No vendor rows found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm leading-none text-[#111827]">Showing {startIdx}-{endIdx} of {vendorRows.length}</p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPage(1)} disabled={page === 1} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-3 text-sm leading-none disabled:opacity-50">1</button>
              <button type="button" onClick={() => setPage(Math.min(pages, Math.max(1, page + 1)))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-3 text-sm leading-none">2</button>
              <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-3 text-sm leading-none">&gt;</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ SHARE REPORT ============
export function ShareReport() {
  const [shareholders, setShareholders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const [page, setPage] = useState(1);
  const [netProfit, setNetProfit] = useState(0);
  const rowsPerPage = 8;

  const compactMoney = (value) => {
    const n = Number(value || 0);
    return moneyExact(n);
  };

  const loadReport = async () => {
    setLoading(true);
    try {
      const range = period === 'all' ? { from: undefined, to: undefined } : getPeriodRange(period);
      const params = { limit: 5000 };
      if (status !== 'all') params.status = status;

      const shareRes = await api.get('/shareholders', { params });
      setShareholders(shareRes.data?.data || shareRes.data || []);

      // Profit/Loss can be restricted by route permissions; load it with safe fallbacks.
      try {
        const pnlRes = await api.get('/financial/profit-loss', { params: range.from ? { from: range.from, to: range.to } : {} });
        setNetProfit(Number(pnlRes.data?.netProfit || pnlRes.data?.summary?.netProfit || pnlRes.data?.summary?.net_profit || 0));
      } catch {
        try {
          const dashRes = await api.get('/dashboard');
          setNetProfit(Number(dashRes.data?.kpis?.netProfit || 0));
        } catch {
          setNetProfit(0);
        }
      }
    } catch (error) {
      setShareholders([]);
      setNetProfit(0);
      toast.error('Failed to load shareholder report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, status]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shareholders.filter((row) => {
      if (!q) return true;
      return (
        String(row.name || '').toLowerCase().includes(q) ||
        String(row.phone || '').toLowerCase().includes(q) ||
        String(row.email || '').toLowerCase().includes(q) ||
        String(row.status || '').toLowerCase().includes(q)
      );
    });
  }, [shareholders, search]);

  const normalizedRows = useMemo(() => {
    const base = filteredRows.map((row) => ({
      ...row,
      invested: Number(row.total_invested ?? row.investment ?? 0),
      withdrawn: Number(row.total_withdrawn ?? row.withdrawn ?? 0),
      rawShare: Number(row.share_percentage ?? row.ownership ?? 0),
    }));
    const investedTotal = base.reduce((sum, row) => sum + row.invested, 0);
    return base.map((row) => ({
      ...row,
      sharePct: row.rawShare > 0 ? row.rawShare : (investedTotal > 0 ? (row.invested / investedTotal) * 100 : 0),
    }));
  }, [filteredRows]);

  useEffect(() => { setPage(1); }, [search, period, status]);
  const pages = Math.max(1, Math.ceil(normalizedRows.length / rowsPerPage));
  const startIdx = normalizedRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, normalizedRows.length);
  const pagedRows = normalizedRows.slice((page - 1) * rowsPerPage, (page - 1) * rowsPerPage + rowsPerPage);

  const totalInvested = normalizedRows.reduce((sum, row) => sum + row.invested, 0);
  const totalWithdrawn = normalizedRows.reduce((sum, row) => sum + row.withdrawn, 0);
  const largestShareholder = [...normalizedRows].sort((a, b) => b.sharePct - a.sharePct)[0];
  const largestShare = Number(largestShareholder?.sharePct || 0);
  const equityBalance = totalInvested - totalWithdrawn + netProfit;

  const ownership = normalizedRows.map((row) => ({
    name: row.name || 'Shareholder',
    share: Number(row.sharePct || 0),
  })).filter((r) => r.share > 0);

  const ownershipColors = ['#1f5ea8', '#2f6b13', '#b47815', '#4435a8', '#a32b2b', '#0f766e'];
  const gradientStops = ownership.length
    ? ownership.reduce((acc, row, idx) => {
      const start = acc.position;
      const end = start + row.share;
      acc.parts.push(`${ownershipColors[idx % ownershipColors.length]} ${start}% ${end}%`);
      return { position: end, parts: acc.parts };
    }, { position: 0, parts: [] }).parts
    : ['#dbe3ef 0% 100%'];

  const detailedExportRows = normalizedRows.map((row) => {
    const invested = Number(row.invested || 0);
    const withdrawn = Number(row.withdrawn || 0);
    const sharePct = Number(row.sharePct || 0);
    const equityShare = (equityBalance * sharePct) / 100;
    return {
      name: row.name || '-',
      share: `${sharePct.toFixed(1)}%`,
      invested: moneyExact(invested),
      withdrawn: moneyExact(withdrawn),
      net: moneyExact(invested - withdrawn),
      equity_share: moneyExact(equityShare),
      status: row.status || '-',
    };
  });
  const detailedExportCols = [
    { header: 'Name', key: 'name' },
    { header: 'Share %', key: 'share' },
    { header: 'Invested', key: 'invested' },
    { header: 'Withdrawn', key: 'withdrawn' },
    { header: 'Net', key: 'net' },
    { header: 'Equity Share', key: 'equity_share' },
    { header: 'Status', key: 'status' },
  ];

  const summaryExportRows = ownership.map((o) => ({
    shareholder: o.name,
    ownership: `${o.share.toFixed(1)}%`,
  }));
  const summaryExportCols = [
    { header: 'Shareholder', key: 'shareholder' },
    { header: 'Ownership', key: 'ownership' },
  ];

  if (loading) return <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-8"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Shareholder Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="this_year">This Year</option>
                <option value="all">All</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(activeTab === 'summary' ? summaryExportRows : detailedExportRows, 'shareholder_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Shareholder Report', activeTab === 'summary' ? summaryExportCols : detailedExportCols, activeTab === 'summary' ? summaryExportRows : detailedExportRows, period)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-[#1e5ca8] px-4 text-[14px] font-semibold text-white"><FileText size={14} />PDF</button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[220px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
      </div>

      <div className="mb-3 border-b border-[#ccd2d9]">
        <button type="button" onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'summary' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Summary</button>
        <button type="button" onClick={() => setActiveTab('detailed')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'detailed' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Detailed</button>
      </div>

      {activeTab === 'summary' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-6">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Shareholders</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{filteredRows.length}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Total Investment</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(totalInvested)}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Net Profit</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(netProfit)}</p>
              <p className="mt-1 text-[12px] text-[#2f6b13]">distributable</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Total Withdrawn</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{moneyExact(totalWithdrawn)}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Largest Share</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{largestShare.toFixed(0)}%</p>
                      <p className="mt-1 text-[12px] text-[#111827]">{largestShareholder?.name || '-'}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Equity Balance</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(equityBalance)}</p>
            </div>
          </div>

          <div className="rounded-xl border border-[#d5dae2] bg-white p-4">
            <p className="text-[13px] font-semibold text-[#111827]">Ownership distribution</p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[12px]">
              {ownership.map((item, idx) => (
                <span key={item.name} className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: ownershipColors[idx % ownershipColors.length] }} />
                  {item.name} {item.share.toFixed(0)}%
                </span>
              ))}
            </div>
            <div className="mt-4 flex justify-center">
              <div
                className="h-44 w-44 rounded-full border border-[#d7dbe2]"
                style={{ background: `conic-gradient(${gradientStops.join(', ')})` }}
              >
                <div className="m-auto mt-8 h-28 w-28 rounded-full bg-white" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full min-w-[980px]">
              <thead className="sticky top-0 z-10 bg-[#f4f5f1]">
                <tr>
                  {['NAME', 'SHARE %', 'INVESTED', 'WITHDRAWN', 'NET', 'EQUITY SHARE', 'STATUS'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => {
                  const invested = Number(row.invested || 0);
                  const withdrawn = Number(row.withdrawn || 0);
                  const net = invested - withdrawn;
                  const share = Number(row.sharePct || 0);
                  const eqShare = (equityBalance * share) / 100;
                  return (
                    <tr key={row.id || row.name} className="border-t border-[#eceff3] text-sm text-[#111827]">
                      <td className="px-3 py-2 font-medium">{row.name || '-'}</td>
                      <td className="px-3 py-2">{share.toFixed(1)}%</td>
                      <td className="px-3 py-2 font-mono">{moneyExact(invested)}</td>
                      <td className="px-3 py-2 font-mono">{moneyExact(withdrawn)}</td>
                      <td className="px-3 py-2 font-mono">{moneyExact(net)}</td>
                      <td className="px-3 py-2 font-mono text-[#166534]">{moneyExact(eqShare)}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${
                          String(row.status || '').toLowerCase() === 'active'
                            ? 'bg-[#dbeed1] text-[#2f6b13]'
                            : 'bg-[#f2dddd] text-[#a32b2b]'
                        }`}>
                          {row.status || 'active'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {pagedRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-[#64748b]">No shareholders found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">Showing {startIdx}-{endIdx} of {normalizedRows.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&lt;</button>
              <button type="button" className="h-8 min-w-8 rounded-lg border border-[#94a3b8] bg-[#eff6ff] text-sm">{page}</button>
              <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&gt;</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ ASSET REPORT ============
export function AssetReport() {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const [page, setPage] = useState(1);
  const rowsPerPage = 8;

  const compactMoney = (value) => {
    const n = Number(value || 0);
    return moneyExact(n);
  };

  const loadReport = async () => {
    setLoading(true);
    try {
      const params = { limit: 5000 };
      if (status !== 'all') params.status = status;
      const res = await api.get('/assets', { params });
      setAssets(res.data?.data || res.data || []);
    } catch (error) {
      setAssets([]);
      toast.error('Failed to load asset report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const range = period === 'all' ? { from: undefined, to: undefined } : getPeriodRange(period);
    const fromDate = range.from ? new Date(`${range.from}T00:00:00`) : null;
    const toDate = range.to ? new Date(`${range.to}T23:59:59`) : null;
    return assets.filter((row) => {
      const d = safeDate(row.purchase_date || row.createdAt);
      if (fromDate && d && d < fromDate) return false;
      if (toDate && d && d > toDate) return false;
      if (!q) return true;
      return (
        String(row.name || '').toLowerCase().includes(q) ||
        String(row.location || '').toLowerCase().includes(q) ||
        String(row.category?.name || '').toLowerCase().includes(q) ||
        String(row.status || '').toLowerCase().includes(q)
      );
    });
  }, [assets, period, search]);

  useEffect(() => { setPage(1); }, [period, status, search]);
  const pages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const startIdx = filteredRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, filteredRows.length);
  const pagedRows = filteredRows.slice((page - 1) * rowsPerPage, (page - 1) * rowsPerPage + rowsPerPage);

  const totalCost = filteredRows.reduce((s, a) => s + Number(a.purchase_cost || a.cost || 0), 0);
  const totalValue = filteredRows.reduce((s, a) => s + Number(a.current_value || 0), 0);
  const totalDep = filteredRows.reduce((s, a) => s + Number(a.accumulated_depreciation || 0), 0);
  const activeAssets = filteredRows.filter((a) => String(a.status || '').toLowerCase() === 'active').length;

  const categoryTotals = useMemo(() => {
    const map = new Map();
    filteredRows.forEach((a) => {
      const key = a.category?.name || 'Uncategorized';
      map.set(key, (map.get(key) || 0) + Number(a.current_value || a.purchase_cost || a.cost || 0));
    });
    return [...map.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredRows]);

  const topCategory = categoryTotals[0]?.name || '-';
  const topCategoryValue = categoryTotals[0]?.amount || 0;

  const summaryExportRows = categoryTotals.map((row) => ({
    category: row.name,
    value: moneyExact(row.amount),
  }));
  const summaryExportCols = [
    { header: 'Category', key: 'category' },
    { header: 'Current Value', key: 'value' },
  ];

  const detailedExportRows = filteredRows.map((a) => ({
    asset: a.name || '-',
    category: a.category?.name || '-',
    purchased: formatDate(a.purchase_date),
    cost: moneyExact(a.purchase_cost || a.cost || 0),
    depreciation: moneyExact(a.accumulated_depreciation || 0),
    current_value: moneyExact(a.current_value || 0),
    location: a.location || '-',
    status: a.status || '-',
  }));
  const detailedExportCols = [
    { header: 'Asset Name', key: 'asset' },
    { header: 'Category', key: 'category' },
    { header: 'Purchased', key: 'purchased' },
    { header: 'Cost', key: 'cost' },
    { header: 'Accum. Depr.', key: 'depreciation' },
    { header: 'Current Value', key: 'current_value' },
    { header: 'Location', key: 'location' },
    { header: 'Status', key: 'status' },
  ];

  if (loading) return <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-8"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Assets Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="this_year">This Year</option>
                <option value="all">All</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="disposed">Disposed</option>
                <option value="maintenance">Maintenance</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(activeTab === 'summary' ? summaryExportRows : detailedExportRows, 'asset_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Asset Report', activeTab === 'summary' ? summaryExportCols : detailedExportCols, activeTab === 'summary' ? summaryExportRows : detailedExportRows, period)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-[#1e5ca8] px-4 text-[14px] font-semibold text-white"><FileText size={14} />PDF</button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[220px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
      </div>

      <div className="mb-3 border-b border-[#ccd2d9]">
        <button type="button" onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'summary' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Summary</button>
        <button type="button" onClick={() => setActiveTab('detailed')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'detailed' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Detailed</button>
      </div>

      {activeTab === 'summary' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-6">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Total Assets</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{filteredRows.length}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Purchase Cost</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(totalCost)}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Current Value</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(totalValue)}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Depreciation</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(totalDep)}</p>
              <p className="mt-1 text-[12px] text-[#a32b2b]">accumulated</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Active Assets</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{activeAssets}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Top Category</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{topCategory}</p>
              <p className="mt-1 text-[12px] text-[#111827]">{compactMoney(topCategoryValue)}</p>
            </div>
          </div>

          <div className="grid gap-3 xl:grid-cols-2">
            <div className="rounded-xl border border-[#d5dae2] bg-white p-4">
              <p className="text-[13px] font-semibold text-[#111827]">Asset value by category</p>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-[12px]">
                {categoryTotals.slice(0, 5).map((cat, idx) => {
                  const colors = ['#1f5ea8', '#2f6b13', '#b47815', '#4435a8', '#a32b2b'];
                  return <span key={cat.name} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors[idx % colors.length] }} />{cat.name}</span>;
                })}
              </div>
              <div className="mt-4 space-y-2">
                {categoryTotals.slice(0, 6).map((row, idx) => {
                  const maxVal = Math.max(1, categoryTotals[0]?.amount || 1);
                  const pct = (Number(row.amount || 0) / maxVal) * 100;
                  return (
                    <div key={`${row.name}-${idx}`} className="grid grid-cols-[160px_1fr_90px] items-center gap-3 text-sm">
                      <span className="truncate text-[#111827]">{row.name}</span>
                      <div className="h-2 rounded bg-[#e7ebf1]"><div className="h-2 rounded bg-[#1f5ea8]" style={{ width: `${Math.max(4, pct)}%` }} /></div>
                      <span className="text-right font-mono text-[#111827]">{moneyExact(row.amount)}</span>
                    </div>
                  );
                })}
                {categoryTotals.length === 0 && (
                  <p className="text-sm text-[#64748b]">No category data found.</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#d5dae2] bg-white p-4">
              <p className="text-[13px] font-semibold text-[#111827]">Assets by depreciation impact</p>
              <div className="mt-2 text-[12px]">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#b47815]" />Depreciation %</span>
              </div>
              <div className="mt-4 space-y-2">
                {filteredRows.slice(0, 6).map((row) => {
                  const cost = Number(row.purchase_cost || row.cost || 0);
                  const dep = Number(row.accumulated_depreciation || 0);
                  const pct = cost > 0 ? (dep / cost) * 100 : 0;
                  return (
                    <div key={row.id || row.name} className="grid grid-cols-[170px_1fr_70px] items-center gap-3 text-sm">
                      <span className="truncate text-[#111827]">{row.name}</span>
                      <div className="h-2 rounded bg-[#e7ebf1]"><div className="h-2 rounded bg-[#b47815]" style={{ width: `${Math.max(3, Math.min(100, pct))}%` }} /></div>
                      <span className="text-right text-[#111827]">{pct.toFixed(1)}%</span>
                    </div>
                  );
                })}
                {filteredRows.length === 0 && (
                  <p className="text-sm text-[#64748b]">No assets found for this period.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full min-w-[1120px]">
              <thead className="sticky top-0 z-10 bg-[#f4f5f1]">
                <tr>
                  {['ASSET NAME', 'CATEGORY', 'PURCHASED', 'COST', 'ACCUM. DEPR.', 'CURRENT VALUE', 'LOCATION', 'STATUS'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => (
                  <tr key={row.id || row.name} className="border-t border-[#eceff3] text-sm text-[#111827]">
                    <td className="px-3 py-2 font-medium">{row.name || '-'}</td>
                    <td className="px-3 py-2">{row.category?.name || '-'}</td>
                    <td className="px-3 py-2">{formatDate(row.purchase_date)}</td>
                    <td className="px-3 py-2 font-mono">{moneyExact(row.purchase_cost || row.cost || 0)}</td>
                    <td className="px-3 py-2 font-mono">{moneyExact(row.accumulated_depreciation || 0)}</td>
                    <td className="px-3 py-2 font-mono">{moneyExact(row.current_value || 0)}</td>
                    <td className="px-3 py-2">{row.location || '-'}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${
                        String(row.status || '').toLowerCase() === 'active'
                          ? 'bg-[#dbeed1] text-[#2f6b13]'
                          : 'bg-[#f2dddd] text-[#a32b2b]'
                      }`}>
                        {row.status || 'active'}
                      </span>
                    </td>
                  </tr>
                ))}
                {pagedRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-sm text-[#64748b]">No assets found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">Showing {startIdx}-{endIdx} of {filteredRows.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&lt;</button>
              <button type="button" className="h-8 min-w-8 rounded-lg border border-[#94a3b8] bg-[#eff6ff] text-sm">{page}</button>
              <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&gt;</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ EXPENSE REPORT ============
export function ExpenseReport() {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const [page, setPage] = useState(1);
  const rowsPerPage = 8;

  const compactMoney = (value) => {
    const n = Number(value || 0);
    return moneyExact(n);
  };

  const loadReport = async () => {
    setLoading(true);
    try {
      const range = period === 'all' ? { from: undefined, to: undefined } : getPeriodRange(period);
      const params = { limit: 5000 };
      if (range.from) params.from = range.from;
      if (range.to) params.to = range.to;
      if (status !== 'all') params.status = status;
      const res = await api.get('/expenses', { params });
      setExpenses(res.data?.data || res.data || []);
    } catch (error) {
      setExpenses([]);
      toast.error('Failed to load expense report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, status]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((row) => {
      if (!q) return true;
      return (
        String(row.category?.name || '').toLowerCase().includes(q) ||
        String(row.description || '').toLowerCase().includes(q) ||
        String(row.payment_method || '').toLowerCase().includes(q) ||
        String(row.status || '').toLowerCase().includes(q)
      );
    });
  }, [expenses, search]);

  useEffect(() => { setPage(1); }, [search, period, status]);
  const pages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const startIdx = filteredRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, filteredRows.length);
  const pagedRows = filteredRows.slice((page - 1) * rowsPerPage, (page - 1) * rowsPerPage + rowsPerPage);

  const totalExpenses = filteredRows.reduce((s, e) => s + Number(e.amount || 0), 0);
  const expenseCount = filteredRows.length;
  const cashExpenses = filteredRows
    .filter((e) => String(e.payment_method || '').toLowerCase() === 'cash')
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const bankExpenses = filteredRows
    .filter((e) => String(e.payment_method || '').toLowerCase() === 'bank')
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  const categoryTotals = useMemo(() => {
    const map = new Map();
    filteredRows.forEach((e) => {
      const name = e.category?.name || 'Other';
      map.set(name, (map.get(name) || 0) + Number(e.amount || 0));
    });
    return [...map.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredRows]);
  const largestCategory = categoryTotals[0]?.name || '-';
  const largestCategoryTotal = categoryTotals[0]?.amount || 0;

  const now = new Date();
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  const thisMonthTotal = filteredRows.reduce((s, e) => {
    const d = safeDate(e.date);
    if (!d) return s;
    return d >= thisMonthStart ? s + Number(e.amount || 0) : s;
  }, 0);
  const prevMonthTotal = filteredRows.reduce((s, e) => {
    const d = safeDate(e.date);
    if (!d) return s;
    return d >= prevMonthStart && d <= prevMonthEnd ? s + Number(e.amount || 0) : s;
  }, 0);
  const monthlyGrowth = prevMonthTotal > 0 ? ((thisMonthTotal - prevMonthTotal) / prevMonthTotal) * 100 : 0;

  const monthlyTrend = useMemo(() => {
    const map = new Map();
    filteredRows.forEach((e) => {
      const d = safeDate(e.date);
      if (!d) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short' });
      map.set(key, { label, amount: (map.get(key)?.amount || 0) + Number(e.amount || 0) });
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-6).map(([, v]) => v);
  }, [filteredRows]);
  const maxTrend = Math.max(1, ...monthlyTrend.map((m) => Number(m.amount || 0)));

  const detailedExportRows = filteredRows.map((e) => ({
    date: formatDate(e.date),
    category: e.category?.name || '-',
    description: e.description || '-',
    method: e.payment_method || '-',
    amount: moneyExact(e.amount),
    status: e.status || '-',
  }));
  const detailedExportCols = [
    { header: 'Date', key: 'date' },
    { header: 'Category', key: 'category' },
    { header: 'Description', key: 'description' },
    { header: 'Method', key: 'method' },
    { header: 'Amount', key: 'amount' },
    { header: 'Status', key: 'status' },
  ];

  const summaryExportRows = categoryTotals.map((c) => ({ category: c.name, total: moneyExact(c.amount) }));
  const summaryExportCols = [
    { header: 'Category', key: 'category' },
    { header: 'Total', key: 'total' },
  ];

  if (loading) return <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-8"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Expenses Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="this_year">This Year</option>
                <option value="all">All</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All Status</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(activeTab === 'summary' ? summaryExportRows : detailedExportRows, 'expense_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Expense Report', activeTab === 'summary' ? summaryExportCols : detailedExportCols, activeTab === 'summary' ? summaryExportRows : detailedExportRows, period)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-[#1e5ca8] px-4 text-[14px] font-semibold text-white"><FileText size={14} />PDF</button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[220px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
      </div>

      <div className="mb-3 border-b border-[#ccd2d9]">
        <button type="button" onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'summary' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Summary</button>
        <button type="button" onClick={() => setActiveTab('detailed')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'detailed' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Detailed</button>
      </div>

      {activeTab === 'summary' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-6">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Total Expenses</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(totalExpenses)}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">This Month</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(thisMonthTotal)}</p>
              <p className={`mt-1 text-[12px] ${monthlyGrowth >= 0 ? 'text-[#a32b2b]' : 'text-[#166534]'}`}>{monthlyGrowth >= 0 ? '+' : ''}{monthlyGrowth.toFixed(1)}% vs last</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Largest Category</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{largestCategory}</p>
              <p className="mt-1 text-[12px] text-[#111827]">{moneyExact(largestCategoryTotal)} total</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Expense Count</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{expenseCount}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Cash Expenses</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(cashExpenses)}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Bank Expenses</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(bankExpenses)}</p>
            </div>
          </div>

          <div className="grid gap-3 xl:grid-cols-2">
            <div className="rounded-xl border border-[#d5dae2] bg-white p-4">
              <p className="text-[13px] font-semibold text-[#111827]">Expenses by category</p>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-[12px]">
                {categoryTotals.slice(0, 4).map((c, i) => {
                  const colors = ['#1f5ea8', '#2f6b13', '#b47815', '#a32b2b'];
                  return <span key={c.name} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors[i % colors.length] }} />{c.name}</span>;
                })}
              </div>
              <div className="mt-4 space-y-2">
                {categoryTotals.slice(0, 6).map((row, idx) => {
                  const maxCategory = Math.max(1, categoryTotals[0]?.amount || 1);
                  const pct = (Number(row.amount || 0) / maxCategory) * 100;
                  return (
                    <div key={`${row.name}-${idx}`} className="grid grid-cols-[160px_1fr_80px] items-center gap-3 text-sm">
                      <span className="truncate text-[#111827]">{row.name}</span>
                      <div className="h-2 rounded bg-[#e7ebf1]"><div className="h-2 rounded bg-[#1f5ea8]" style={{ width: `${Math.max(4, pct)}%` }} /></div>
                      <span className="text-right font-mono text-[#111827]">{moneyExact(row.amount)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#d5dae2] bg-white p-4">
              <p className="text-[13px] font-semibold text-[#111827]">Monthly expense trend</p>
              <div className="mt-2 text-[12px]">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#a32b2b]" />Expense</span>
              </div>
              <div className="mt-4 grid h-[220px] grid-cols-6 items-end gap-4">
                {monthlyTrend.map((m, idx) => {
                  const h = Math.max(4, (Number(m.amount || 0) / maxTrend) * 170);
                  return (
                    <div key={`${m.label}-${idx}`} className="flex flex-col items-center gap-2">
                      <div className="w-7 rounded-t bg-[#a32b2b]" style={{ height: `${h}px` }} />
                      <span className="text-[11px] text-[#6b7280]">{m.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="max-h-[540px] overflow-auto">
            <table className="w-full min-w-[980px]">
              <thead className="sticky top-0 z-10 bg-[#f4f5f1]">
                <tr>
                  {['DATE', 'CATEGORY', 'DESCRIPTION', 'METHOD', 'AMOUNT', 'STATUS'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => {
                  const statusValue = String(row.status || 'approved').toLowerCase();
                  const badgeClass =
                    statusValue === 'approved'
                      ? 'bg-[#dbeed1] text-[#2f6b13]'
                      : statusValue === 'pending'
                        ? 'bg-[#f5e8cf] text-[#a36a10]'
                        : 'bg-[#f2dddd] text-[#a32b2b]';
                  return (
                    <tr key={row.id} className="border-t border-[#eceff3] text-sm text-[#111827]">
                      <td className="px-3 py-2">{formatDate(row.date)}</td>
                      <td className="px-3 py-2 font-medium">{row.category?.name || '-'}</td>
                      <td className="px-3 py-2">{row.description || '-'}</td>
                      <td className="px-3 py-2 capitalize">{row.payment_method || 'cash'}</td>
                      <td className="px-3 py-2 font-mono">{moneyExact(row.amount || 0)}</td>
                      <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${badgeClass}`}>{statusValue}</span></td>
                    </tr>
                  );
                })}
                {pagedRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-[#64748b]">No expenses found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">Showing {startIdx}-{endIdx} of {filteredRows.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&lt;</button>
              <button type="button" className="h-8 min-w-8 rounded-lg border border-[#94a3b8] bg-[#eff6ff] text-sm">{page}</button>
              <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&gt;</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ BANK REPORT ============
export function BankReport() {
  const [accounts, setAccounts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;

  const compactMoney = (value) => {
    const n = Number(value || 0);
    return moneyExact(n);
  };

  const loadReport = async () => {
    setLoading(true);
    try {
      const range = period === 'all' ? { from: undefined, to: undefined } : getPeriodRange(period);
      const params = { limit: 5000 };
      if (range.from) params.from = range.from;
      if (range.to) params.to = range.to;
      if (status !== 'all') params.type = status;

      const [accountRes, txRes] = await Promise.all([
        api.get('/bank-accounts'),
        api.get('/bank-transactions', { params }),
      ]);

      const accountRows = accountRes.data?.data || accountRes.data || [];
      const txRows = txRes.data?.data || [];
      setAccounts(accountRows);
      setTransactions(txRows);
    } catch (error) {
      setAccounts([]);
      setTransactions([]);
      toast.error('Failed to load bank report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, status]);

  const totalBalance = accounts.reduce((s, a) => s + Number(a.balance || 0), 0);
  const topAccounts = [...accounts].sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0)).slice(0, 3);
  const totalDeposits = transactions
    .filter((t) => String(t.type || '').toLowerCase() === 'deposit')
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalWithdrawals = transactions
    .filter((t) => String(t.type || '').toLowerCase() === 'withdrawal')
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  const accountRows = accounts.map((a) => ({
    account: a.name || a.account_name || '-',
    bank: a.bank_name || '-',
    number: a.account_number || '-',
    balance: moneyExact(a.balance),
  }));

  const txRowsFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (!q) return true;
      return (
        String(tx.bankAccount?.bank_name || tx.bankAccount?.name || '').toLowerCase().includes(q) ||
        String(tx.description || '').toLowerCase().includes(q) ||
        String(tx.reference || '').toLowerCase().includes(q) ||
        String(tx.type || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, search]);

  useEffect(() => { setPage(1); }, [search, period, status]);
  const pages = Math.max(1, Math.ceil(txRowsFiltered.length / rowsPerPage));
  const startIdx = txRowsFiltered.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, txRowsFiltered.length);
  const pagedTxRows = txRowsFiltered.slice((page - 1) * rowsPerPage, (page - 1) * rowsPerPage + rowsPerPage);

  const monthlyMap = useMemo(() => {
    const map = new Map();
    transactions.forEach((tx) => {
      const d = safeDate(tx.date || tx.created_at || tx.createdAt);
      if (!d) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short' });
      const prev = map.get(key) || { label, deposits: 0, withdrawals: 0 };
      if (String(tx.type || '').toLowerCase() === 'deposit') prev.deposits += Number(tx.amount || 0);
      if (String(tx.type || '').toLowerCase() === 'withdrawal') prev.withdrawals += Number(tx.amount || 0);
      map.set(key, prev);
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-6).map(([, v]) => v);
  }, [transactions]);

  const maxMonthly = Math.max(
    1,
    ...monthlyMap.map((m) => Math.max(Number(m.deposits || 0), Number(m.withdrawals || 0)))
  );

  const derivedBalanceAfterByTxId = useMemo(() => {
    const runningByAccount = new Map(
      accounts.map((a) => [Number(a.id), Number(a.balance || 0)])
    );
    const derived = new Map();

    txRowsFiltered.forEach((tx) => {
      const txId = Number(tx.id);
      const accountId = Number(tx.bank_account_id);
      const currentBalance = Number(runningByAccount.get(accountId) || 0);
      const hasStoredBalance =
        tx.balance_after !== null &&
        tx.balance_after !== undefined &&
        tx.balance_after !== '';

      const shownBalance = hasStoredBalance ? Number(tx.balance_after || 0) : currentBalance;
      derived.set(txId, shownBalance);

      const amount = Number(tx.amount || 0);
      const type = String(tx.type || '').toLowerCase();
      let previousBalance = currentBalance;
      if (type === 'deposit') previousBalance = currentBalance - amount;
      else if (type === 'withdrawal' || type === 'transfer') previousBalance = currentBalance + amount;
      runningByAccount.set(accountId, previousBalance);
    });

    return derived;
  }, [accounts, txRowsFiltered]);

  const summaryExportCols = [
    { header: 'Account', key: 'account' },
    { header: 'Bank', key: 'bank' },
    { header: 'Account #', key: 'number' },
    { header: 'Balance', key: 'balance' },
  ];

  const detailedExportRows = txRowsFiltered.map((tx) => ({
    date: formatDate(tx.date || tx.created_at || tx.createdAt),
    account: tx.bankAccount?.bank_name || tx.bankAccount?.name || '-',
    type: tx.type || '-',
    description: tx.description || tx.reference || '-',
    amount: Number(String(tx.type || '').toLowerCase() === 'withdrawal' ? -Number(tx.amount || 0) : Number(tx.amount || 0)),
    balance_after: Number(tx.balance_after || 0),
  }));
  const detailedExportCols = [
    { header: 'Date', key: 'date' },
    { header: 'Account', key: 'account' },
    { header: 'Type', key: 'type' },
    { header: 'Description', key: 'description' },
    { header: 'Amount', key: 'amount', pdf: (r) => moneyExact(r.amount) },
    { header: 'Balance After', key: 'balance_after', pdf: (r) => moneyExact(r.balance_after) },
  ];

  if (loading) return <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-8"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Bank Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="this_year">This Year</option>
                <option value="all">All</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All Status</option>
                <option value="deposit">Deposits</option>
                <option value="withdrawal">Withdrawals</option>
                <option value="transfer">Transfers</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(activeTab === 'summary' ? accountRows : detailedExportRows, 'bank_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Bank Report', activeTab === 'summary' ? summaryExportCols : detailedExportCols, activeTab === 'summary' ? accountRows : detailedExportRows, period)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-[#1e5ca8] px-4 text-[14px] font-semibold text-white"><FileText size={14} />PDF</button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[220px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
      </div>

      <div className="mb-3 border-b border-[#ccd2d9]">
        <button type="button" onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'summary' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Summary</button>
        <button type="button" onClick={() => setActiveTab('detailed')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'detailed' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Detailed</button>
      </div>

      {activeTab === 'summary' ? (
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-6">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Total Balance</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(totalBalance)}</p>
            </div>
            {[0, 1, 2].map((i) => {
              const acc = topAccounts[i];
              return (
                <div key={`top-bank-${i}`} className="rounded-xl border border-[#e2e8f0] bg-white p-4">
                  <p className="text-[12px] uppercase text-[#64748b]">{acc?.bank_name || acc?.name || '—'}</p>
                  <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(acc?.balance || 0)}</p>
                  <p className="mt-1 text-[12px] text-[#64748b]">{acc?.account_number ? `Account #${acc.account_number}` : 'Main account'}</p>
                </div>
              );
            })}
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Total Deposits</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(totalDeposits)}</p>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4">
              <p className="text-[12px] uppercase text-[#64748b]">Total Withdrawals</p>
              <p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(totalWithdrawals)}</p>
            </div>
          </div>

          <div className="rounded-xl border border-[#d5dae2] bg-white p-4">
            <p className="text-[13px] font-semibold text-[#111827]">Monthly deposits vs withdrawals</p>
            <div className="mt-2 flex items-center gap-4 text-[12px]">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#2f6b13]" />Deposits</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#a32b2b]" />Withdrawals</span>
            </div>
            <div className="mt-4 grid h-[220px] grid-cols-6 items-end gap-4">
              {monthlyMap.map((m, idx) => {
                const depH = Math.max(4, (Number(m.deposits || 0) / maxMonthly) * 160);
                const witH = Math.max(4, (Number(m.withdrawals || 0) / maxMonthly) * 160);
                return (
                  <div key={`${m.label}-${idx}`} className="flex flex-col items-center gap-2">
                    <div className="flex items-end gap-1">
                      <div className="w-4 rounded-t bg-[#2f6b13]" style={{ height: `${depH}px` }} />
                      <div className="w-4 rounded-t bg-[#a32b2b]" style={{ height: `${witH}px` }} />
                    </div>
                    <span className="text-[11px] text-[#6b7280]">{m.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="max-h-[540px] overflow-auto">
            <table className="w-full min-w-[980px]">
              <thead className="sticky top-0 z-10 bg-[#f4f5f1]">
                <tr>
                  {['DATE', 'ACCOUNT', 'TYPE', 'DESCRIPTION', 'AMOUNT', 'BALANCE AFTER'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedTxRows.map((tx) => {
                  const isWithdrawal = String(tx.type || '').toLowerCase() === 'withdrawal';
                  const typeClass =
                    String(tx.type || '').toLowerCase() === 'deposit'
                      ? 'bg-[#dbeed1] text-[#2f6b13]'
                      : isWithdrawal
                        ? 'bg-[#f2dddd] text-[#a32b2b]'
                        : 'bg-[#dbe7f5] text-[#1f5ea8]';
                  return (
                    <tr key={tx.id} className="border-t border-[#eceff3] text-sm text-[#111827]">
                      <td className="px-3 py-2">{formatDate(tx.date || tx.created_at || tx.createdAt)}</td>
                      <td className="px-3 py-2 font-medium">{tx.bankAccount?.bank_name || tx.bankAccount?.name || '-'}</td>
                      <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${typeClass}`}>{tx.type || '-'}</span></td>
                      <td className="px-3 py-2">{tx.description || tx.reference || '-'}</td>
                      <td className={`px-3 py-2 font-mono ${isWithdrawal ? 'text-[#a32b2b]' : 'text-[#2f6b13]'}`}>{isWithdrawal ? '-' : '+'}{moneyExact(tx.amount || 0)}</td>
                      <td className="px-3 py-2 font-mono">{moneyExact(derivedBalanceAfterByTxId.get(Number(tx.id)) ?? 0)}</td>
                    </tr>
                  );
                })}
                {pagedTxRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-[#64748b]">No bank transactions found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">Showing {startIdx}-{endIdx} of {txRowsFiltered.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&lt;</button>
              <button type="button" className="h-8 min-w-8 rounded-lg border border-[#94a3b8] bg-[#eff6ff] text-sm">{page}</button>
              <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">&gt;</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ PROFITABILITY REPORT ============
export function ProfitabilityReport() {
  const [report, setReport] = useState({
    summary: {
      revenue: 0,
      cogs: 0,
      grossProfit: 0,
      expenses: 0,
      netProfit: 0,
      netMargin: 0,
      bestCategory: '-',
      bestCategoryMargin: 0,
    },
    monthlySeries: [],
    categoryMargins: [],
    productRows: [],
  });
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary');

  const compactMoney = (value) => {
    const n = Number(value || 0);
    return moneyExact(n);
  };

  useEffect(() => {
    const loadProfitability = async () => {
      setLoading(true);
      try {
        const range = period === 'all' ? { from: undefined, to: undefined } : getPeriodRange(period);
        const params = {};
        if (range.from) params.from = range.from;
        if (range.to) params.to = range.to;

        const [salesRes, expensesRes, categoriesRes] = await Promise.all([
          api.get('/reports/sales', { params }),
          api.get('/reports/expenses', { params }),
          api.get('/categories'),
        ]);

        const sales = salesRes.data?.sales || [];
        const salesSummary = salesRes.data?.summary || {};
        const expenseSummary = expensesRes.data?.summary || {};
        const categories = categoriesRes.data?.data || categoriesRes.data || [];

        const categoryNameById = new Map(
          categories.map((c) => [String(c.id), c.name || `Category ${c.id}`])
        );

        const productMap = new Map();
        const categoryMap = new Map();
        const monthMap = new Map();

        sales.forEach((sale) => {
          const d = safeDate(sale.sale_date || sale.created_at || sale.createdAt);
          const monthKey = d
            ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
            : 'unknown';
          const monthLabel = d
            ? d.toLocaleString('en-US', { month: 'short' })
            : '-';
          const saleRevenue = Number(sale.total || 0) - Number(sale.tax || 0);
          const currentMonth = monthMap.get(monthKey) || { label: monthLabel, revenue: 0, cogs: 0, profit: 0 };
          currentMonth.revenue += saleRevenue;

          (sale.items || []).forEach((item) => {
            const qty = Number(item.qty || 0);
            const revenue = Number(item.total || 0);
            const cost = Number(item.cost_price || 0) * qty;
            const profit = revenue - cost;

            const productId = String(item.product_id || item.product_name || Math.random());
            const categoryId = String(item.product?.category_id || '');
            const categoryName = categoryNameById.get(categoryId) || 'Uncategorized';

            const prevProduct = productMap.get(productId) || {
              productId,
              productName: item.product_name || 'Product',
              category: categoryName,
              qty: 0,
              revenue: 0,
              cogs: 0,
              profit: 0,
            };
            prevProduct.qty += qty;
            prevProduct.revenue += revenue;
            prevProduct.cogs += cost;
            prevProduct.profit += profit;
            productMap.set(productId, prevProduct);

            const prevCategory = categoryMap.get(categoryName) || { category: categoryName, revenue: 0, cogs: 0, profit: 0 };
            prevCategory.revenue += revenue;
            prevCategory.cogs += cost;
            prevCategory.profit += profit;
            categoryMap.set(categoryName, prevCategory);

            currentMonth.cogs += cost;
            currentMonth.profit += profit;
          });

          monthMap.set(monthKey, currentMonth);
        });

        const revenue = Number(salesSummary.totalRevenue || 0);
        const cogs = Number(salesSummary.totalCost || 0);
        const grossProfit = Number(salesSummary.grossProfit ?? (revenue - cogs));
        const expenses = Number(expenseSummary.totalAmount || 0);
        const netProfit = grossProfit - expenses;
        const netMargin = revenue > 0 ? (netProfit / revenue) * 100 : 0;

        const categoryMargins = [...categoryMap.values()]
          .map((row) => ({
            ...row,
            marginPct: row.revenue > 0 ? (row.profit / row.revenue) * 100 : 0,
          }))
          .sort((a, b) => b.marginPct - a.marginPct);

        const bestCategory = categoryMargins[0]?.category || '-';
        const bestCategoryMargin = categoryMargins[0]?.marginPct || 0;

        const productRows = [...productMap.values()]
          .map((row) => ({
            ...row,
            marginPct: row.revenue > 0 ? (row.profit / row.revenue) * 100 : 0,
          }))
          .sort((a, b) => b.profit - a.profit);

        const monthlySeries = [...monthMap.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(-6)
          .map(([, v]) => v);

        setReport({
          summary: {
            revenue,
            cogs,
            grossProfit,
            expenses,
            netProfit,
            netMargin,
            bestCategory,
            bestCategoryMargin,
          },
          monthlySeries,
          categoryMargins,
          productRows,
        });
      } catch (error) {
        setReport({
          summary: { revenue: 0, cogs: 0, grossProfit: 0, expenses: 0, netProfit: 0, netMargin: 0, bestCategory: '-', bestCategoryMargin: 0 },
          monthlySeries: [],
          categoryMargins: [],
          productRows: [],
        });
        toast.error('Failed to load profitability report');
      } finally {
        setLoading(false);
      }
    };

    loadProfitability();
  }, [period]);

  const filteredProductRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.productRows.filter((row) => {
      if (status === 'profit' && row.profit <= 0) return false;
      if (status === 'loss' && row.profit >= 0) return false;
      if (!q) return true;
      return (
        String(row.productName || '').toLowerCase().includes(q) ||
        String(row.category || '').toLowerCase().includes(q)
      );
    });
  }, [report.productRows, search, status]);

  const maxRevenue = Math.max(1, ...report.monthlySeries.map((m) => Number(m.revenue || 0)));
  const maxMarginPct = Math.max(1, ...report.categoryMargins.map((c) => Number(c.marginPct || 0)));

  const exportRows = filteredProductRows.map((r) => ({
    product: r.productName,
    category: r.category,
    qty: r.qty,
    revenue: moneyExact(r.revenue),
    cogs: moneyExact(r.cogs),
    gross_profit: moneyExact(r.profit),
    margin_pct: `${r.marginPct.toFixed(1)}%`,
  }));
  const exportColumns = [
    { header: 'Product', key: 'product' },
    { header: 'Category', key: 'category' },
    { header: 'Units Sold', key: 'qty' },
    { header: 'Revenue', key: 'revenue' },
    { header: 'COGS', key: 'cogs' },
    { header: 'Gross Profit', key: 'gross_profit' },
    { header: 'Margin %', key: 'margin_pct' },
  ];

  if (loading) return <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-8"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3 border-b border-[#ccd2d9] pb-3">
        <h1 className="text-[34px] font-semibold leading-tight text-[#111827]">Profitability Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="this_year">This Year</option>
                <option value="all">All</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All Status</option>
                <option value="profit">Profitable</option>
                <option value="loss">Loss</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToCSV(exportRows, 'profitability_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-[14px] font-semibold text-[#111827]"><Download size={14} />Excel</button>
            <button type="button" onClick={() => genPDF('Profitability Report', exportColumns, exportRows, period)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-[#1e5ca8] px-4 text-[14px] font-semibold text-white"><FileText size={14} />PDF</button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[220px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
      </div>

      <div className="mb-3 border-b border-[#ccd2d9]">
        <button type="button" onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'summary' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>Summary</button>
        <button type="button" onClick={() => setActiveTab('product')} className={`px-4 py-2 text-sm font-semibold ${activeTab === 'product' ? 'border-b-2 border-[#3b82f6] text-[#1d4ed8]' : 'text-[#111827]'}`}>By Product</button>
      </div>

      {activeTab === 'summary' ? (
        <>
          <div className="grid gap-3 md:grid-cols-6">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Total Revenue</p><p className="mt-2 text-[36px] font-semibold leading-none text-[#111827]">{compactMoney(report.summary.revenue)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">COGS</p><p className="mt-2 text-[36px] font-semibold leading-none text-[#111827]">{compactMoney(report.summary.cogs)}</p><p className="mt-1 text-[12px] text-[#111827]">cost of goods sold</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Gross Profit</p><p className="mt-2 text-[36px] font-semibold leading-none text-[#111827]">{compactMoney(report.summary.grossProfit)}</p><p className="mt-1 text-[12px] text-[#166534]">{report.summary.revenue > 0 ? `${((report.summary.grossProfit / report.summary.revenue) * 100).toFixed(1)}% margin` : '0.0% margin'}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Expenses</p><p className="mt-2 text-[36px] font-semibold leading-none text-[#111827]">{compactMoney(report.summary.expenses)}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Net Profit</p><p className={`mt-2 text-[36px] font-semibold leading-none ${report.summary.netProfit >= 0 ? 'text-[#166534]' : 'text-[#991b1b]'}`}>{compactMoney(report.summary.netProfit)}</p><p className={`mt-1 text-[12px] ${report.summary.netProfit >= 0 ? 'text-[#166534]' : 'text-[#991b1b]'}`}>{report.summary.netMargin.toFixed(1)}% margin</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Best Category</p><p className="mt-2 text-[36px] font-semibold leading-none text-[#111827]">{report.summary.bestCategory}</p><p className="mt-1 text-[12px] text-[#166534]">{report.summary.bestCategoryMargin.toFixed(1)}% margin</p></div>
          </div>

          <div className="mt-3 grid gap-3 xl:grid-cols-2">
            <div className="rounded-xl border border-[#d5dae2] bg-white p-4">
              <p className="text-[13px] font-semibold text-[#111827]">Revenue vs cost vs profit (monthly)</p>
              <div className="mt-2 flex items-center gap-4 text-[12px]">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#1f5ea8]" />Revenue</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#a32b2b]" />COGS</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#2f6b13]" />Profit</span>
              </div>
              <div className="mt-4 grid h-[210px] grid-cols-6 items-end gap-4">
                {report.monthlySeries.map((month, idx) => {
                  const revH = Math.max(4, (Number(month.revenue || 0) / maxRevenue) * 150);
                  const cogsH = Math.max(4, (Number(month.cogs || 0) / maxRevenue) * 150);
                  const profH = Math.max(4, (Math.max(0, Number(month.profit || 0)) / maxRevenue) * 150);
                  return (
                    <div key={`${month.label}-${idx}`} className="flex flex-col items-center gap-2">
                      <div className="flex items-end gap-1">
                        <div className="w-3 rounded-t bg-[#1f5ea8]" style={{ height: `${revH}px` }} />
                        <div className="w-3 rounded-t bg-[#a32b2b]" style={{ height: `${cogsH}px` }} />
                        <div className="w-3 rounded-t bg-[#2f6b13]" style={{ height: `${profH}px` }} />
                      </div>
                      <span className="text-[11px] text-[#6b7280]">{month.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#d5dae2] bg-white p-4">
              <p className="text-[13px] font-semibold text-[#111827]">Profit margin % by category</p>
              <div className="mt-2 text-[12px]">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#1f5ea8]" />Margin %</span>
              </div>
              <div className="mt-4 grid h-[210px] grid-cols-6 items-end gap-4">
                {report.categoryMargins.slice(0, 6).map((row, idx) => {
                  const h = Math.max(4, (Number(row.marginPct || 0) / maxMarginPct) * 160);
                  return (
                    <div key={`${row.category}-${idx}`} className="flex flex-col items-center gap-2">
                      <div className="w-16 rounded-t bg-[#1f5ea8]" style={{ height: `${h}px` }} />
                      <span className="text-center text-[11px] text-[#6b7280]">{row.category}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead className="bg-[#f4f5f1]">
                <tr>
                  {['PRODUCT', 'CATEGORY', 'UNITS SOLD', 'REVENUE', 'COGS', 'GROSS PROFIT', 'MARGIN %'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredProductRows.map((row, idx) => (
                  <tr key={`${row.productId}-${idx}`} className="border-t border-[#eceff3] text-sm text-[#111827]">
                    <td className="px-3 py-2 font-medium">{row.productName}</td>
                    <td className="px-3 py-2">{row.category}</td>
                    <td className="px-3 py-2">{row.qty}</td>
                    <td className="px-3 py-2 font-mono">{moneyExact(row.revenue)}</td>
                    <td className="px-3 py-2 font-mono">{moneyExact(row.cogs)}</td>
                    <td className={`px-3 py-2 font-mono ${row.profit >= 0 ? 'text-[#166534]' : 'text-[#991b1b]'}`}>{moneyExact(row.profit)}</td>
                    <td className={`px-3 py-2 font-semibold ${row.marginPct >= 0 ? 'text-[#166534]' : 'text-[#991b1b]'}`}>{row.marginPct.toFixed(1)}%</td>
                  </tr>
                ))}
                {filteredProductRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-sm text-[#64748b]">No product profitability data found for this period.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}



export function BalanceSheetReport() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const wasHiddenRef = useRef(false);

  const loadBalanceSheet = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const range = getPeriodRange(period);
      const params = {};
      if (range.from) params.from = range.from;
      if (range.to) params.to = range.to;

      // Primary endpoint + fallback for older backend route naming.
      // This prevents hard failures when one route exists but the other does not.
      let balanceSheetRes;
      try {
        balanceSheetRes = await api.get('/financial/balance-sheet', { params });
      } catch (primaryErr) {
        balanceSheetRes = await api.get('/reports/balance-sheet', { params });
      }
      const settled = await Promise.allSettled([
        api.get('/assets?limit=5000'),
        api.get('/shareholders?limit=5000'),
        api.get('/reports/sales', { params: { ...params, limit: 5000 } }),
        api.get('/expenses?limit=5000'),
        api.get('/other-income?limit=5000'),
      ]);
      const pickData = (result) => (result?.status === 'fulfilled' ? result.value?.data : null);
      const fixedAssetRes = pickData(settled[0]);
      const shareholderRes = pickData(settled[1]);
      const salesReportRes = pickData(settled[2]);
      const expenseRes = pickData(settled[3]);
      const otherIncomeRes = pickData(settled[4]);

      const payload = balanceSheetRes.data || {};
      const assets = Array.isArray(payload.assets) ? payload.assets : (payload.balanceSheet?.assets || []);
      const liabilities = Array.isArray(payload.liabilities) ? payload.liabilities : (payload.balanceSheet?.liabilities || []);
      const equity = Array.isArray(payload.equity) ? payload.equity : (payload.balanceSheet?.equity || []);
      const totalAssets = Number(payload.totalAssets ?? payload.balanceSheet?.totalAssets ?? 0);
      const totalLiabilities = Number(payload.totalLiabilities ?? payload.balanceSheet?.totalLiabilities ?? 0);
      const totalEquity = Number(payload.totalEquity ?? payload.balanceSheet?.totalEquity ?? 0);

      const fixedAssets = fixedAssetRes?.data || fixedAssetRes || [];
      const shareholders = shareholderRes?.data || shareholderRes || [];
      const salesSummary = salesReportRes?.summary || {};
      const expenses = expenseRes?.data || expenseRes || [];
      const otherIncome = otherIncomeRes?.data || otherIncomeRes || [];

      const activeFixedAssets = fixedAssets.filter((a) => String(a.status || '').toLowerCase() !== 'disposed');
      const fixedAssetLines = activeFixedAssets.map((a, idx) => ({
        id: `fx_${a.id || idx}`,
        name: a.name || `Fixed Asset ${idx + 1}`,
        balance: Number(a.current_value || 0),
      }));

      const totalInvested = shareholders.reduce((sum, sh) => sum + Number(sh.total_invested || 0), 0);
      const totalWithdrawn = shareholders.reduce((sum, sh) => sum + Number(sh.total_withdrawn || 0), 0);

      const periodExpenses = expenses.reduce((sum, e) => {
        const d = safeDate(e.date);
        if (!d) return sum;
        if (range.from && d < new Date(range.from)) return sum;
        if (range.to && d > new Date(range.to)) return sum;
        if (String(e.status || '').toLowerCase() === 'rejected') return sum;
        return sum + Number(e.amount || 0);
      }, 0);
      const periodExpenseRows = expenses.filter((e) => {
        const d = safeDate(e.date);
        if (!d) return false;
        if (range.from && d < new Date(range.from)) return false;
        if (range.to && d > new Date(range.to)) return false;
        if (String(e.status || '').toLowerCase() === 'rejected') return false;
        return true;
      });
      const expenseByCategoryMap = periodExpenseRows.reduce((acc, row) => {
        const key = String(row.category_name || row.category?.name || row.expense_category_name || row.description || 'General Expense').trim() || 'General Expense';
        acc[key] = (acc[key] || 0) + Number(row.amount || 0);
        return acc;
      }, {});
      const expenseBreakdown = Object.entries(expenseByCategoryMap)
        .map(([name, amount]) => ({ name, amount }))
        .sort((a, b) => b.amount - a.amount);

      const periodOtherIncome = otherIncome.reduce((sum, oi) => {
        const d = safeDate(oi.date);
        if (!d) return sum;
        if (range.from && d < new Date(range.from)) return sum;
        if (range.to && d > new Date(range.to)) return sum;
        return sum + Number(oi.amount || 0);
      }, 0);
      const periodOtherIncomeRows = otherIncome.filter((oi) => {
        const d = safeDate(oi.date);
        if (!d) return false;
        if (range.from && d < new Date(range.from)) return false;
        if (range.to && d > new Date(range.to)) return false;
        return true;
      });
      const otherIncomeByNameMap = periodOtherIncomeRows.reduce((acc, row) => {
        const key = String(row.source || row.title || row.description || row.name || 'Other Income').trim() || 'Other Income';
        acc[key] = (acc[key] || 0) + Number(row.amount || 0);
        return acc;
      }, {});
      const incomeBreakdown = [
        { name: 'Sales', amount: Number(salesSummary.totalRevenue || 0) },
        ...Object.entries(otherIncomeByNameMap).map(([name, amount]) => ({ name, amount })),
      ].filter((entry) => Math.abs(Number(entry.amount || 0)) > 0.0001);

      const periodRevenue = Number(salesSummary.totalRevenue || 0);
      const periodCOGS = Number(salesSummary.totalCost || 0);
      const currentPeriodResult = periodRevenue + periodOtherIncome - periodCOGS - periodExpenses;

      setData({
        assets,
        liabilities,
        equity,
        totalAssets,
        totalLiabilities,
        totalEquity,
        periodRevenue,
        periodCOGS,
        periodExpenses,
        periodOtherIncome,
        currentPeriodResult,
        incomeBreakdown,
        expenseBreakdown,
        fixedAssetLines,
        totalInvested,
        totalWithdrawn,
      });
    } catch (error) {
      setData(null);
      if (!silent) toast.error('Unable to load balance sheet');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadBalanceSheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period]);

  useEffect(() => {
    // Refresh only when tab was hidden and becomes visible again.
    // Prevents random reloads while user is actively on the page.
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        wasHiddenRef.current = true;
        return;
      }
      if (document.visibilityState === 'visible' && wasHiddenRef.current) {
        wasHiddenRef.current = false;
        loadBalanceSheet({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compactMoney = (value) => {
    const n = Number(value || 0);
    return moneyExact(n);
  };

  const filteredRows = useMemo(() => {
    if (!data) return { assets: [], liabilities: [], equity: [] };
    const q = search.trim().toLowerCase();
    const filterList = (list = []) => {
      const base = q ? list.filter((a) => String(a.name || '').toLowerCase().includes(q) || String(a.code || '').toLowerCase().includes(q)) : list;
      if (status === 'all') return base;
      return base.filter((a) => String(a.status || '').toLowerCase() === status);
    };
    return {
      assets: filterList(data.assets || []),
      liabilities: filterList(data.liabilities || []),
      equity: filterList(data.equity || []),
    };
  }, [data, search, status]);

  const sumOf = (list = []) => list.reduce((s, a) => s + Number(a.balance || 0), 0);
  const assetsTotal = Number(data?.totalAssets ?? sumOf(filteredRows.assets));
  const liabilitiesTotal = Number(data?.totalLiabilities ?? sumOf(filteredRows.liabilities));
  const equityTotal = Number(data?.totalEquity ?? sumOf(filteredRows.equity));
  const leTotal = liabilitiesTotal + equityTotal;
  const balanced = Math.abs(assetsTotal - leTotal) < 0.01;
  const filteredAssetsTotal = sumOf(filteredRows.assets);
  const filteredLiabilitiesTotal = sumOf(filteredRows.liabilities);
  const filteredEquityTotal = sumOf(filteredRows.equity);
  const filteredLeTotal = filteredLiabilitiesTotal + filteredEquityTotal;
  const totalIncome = Number(data?.periodRevenue || 0) + Number(data?.periodOtherIncome || 0);
  const profitPct = totalIncome > 0 ? (Number(data?.currentPeriodResult || 0) / totalIncome) * 100 : 0;
  const sectionDate = formatDate(new Date().toISOString().slice(0, 10));

  const cashAccounts = useMemo(
    () => filteredRows.assets.filter((a) => String(a.id || '').startsWith('bank_')),
    [filteredRows.assets],
  );
  const totalCash = sumOf(cashAccounts);
  const currentAssetOthers = useMemo(
    () => filteredRows.assets.filter((a) => !String(a.id || '').startsWith('bank_') && !String(a.id || '').startsWith('fixed_assets')),
    [filteredRows.assets],
  );
  const fixedAssetRows = useMemo(() => {
    const rows = (data?.fixedAssetLines || []).filter((row) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return String(row.name || '').toLowerCase().includes(q);
    });
    return status === 'all'
      ? rows
      : rows.filter(() => String('active').toLowerCase() === status);
  }, [data?.fixedAssetLines, search, status]);
  const totalCurrentAssets = totalCash + sumOf(currentAssetOthers);
  const totalFixedAssets = sumOf(fixedAssetRows);

  const exportRows = [
    ...filteredRows.assets.map((a) => ({ section: 'Asset', code: a.code || '-', account: a.name, balance: moneyExact(a.balance) })),
    ...filteredRows.liabilities.map((a) => ({ section: 'Liability', code: a.code || '-', account: a.name, balance: moneyExact(a.balance) })),
    ...filteredRows.equity.map((a) => ({ section: 'Equity', code: a.code || '-', account: a.name, balance: moneyExact(a.balance) })),
  ];
  const exportColumns = [
    { header: 'Section', key: 'section' },
    { header: 'Code', key: 'code' },
    { header: 'Account', key: 'account' },
    { header: 'Balance', key: 'balance' },
  ];

  const renderLineItem = (key, label, amount, tone = 'normal') => (
    <div key={key} className="flex items-center justify-between border-b border-[#eceff3] py-2.5 text-[15px]">
      <span className="text-[#1f2937]">{label}</span>
      <span className={`font-semibold ${tone === 'danger' ? 'text-[#b42332]' : 'text-[#0f172a]'}`}>{moneyExact(amount || 0)}</span>
    </div>
  );

  const renderSimpleList = (list = [], keyPrefix = 'line') => (
    <div className="space-y-0">
      {list.map((a, idx) => renderLineItem(`${keyPrefix}-${idx}-${a.id || a.code || a.name}`, a.name, Number(a.balance || 0), Number(a.balance || 0) < 0 ? 'danger' : 'normal'))}
      {list.length === 0 && (
        <div className="py-3 text-sm text-[#64748b]">No entries</div>
      )}
    </div>
  );

  const summaryCards = [
    { key: 'assets', title: 'Total Assets', value: filteredAssetsTotal, icon: Building, iconBox: 'bg-[#e7f7ef] text-[#16a34a]' },
    { key: 'liabilities', title: 'Total Liabilities', value: filteredLiabilitiesTotal, icon: HandCoins, iconBox: 'bg-[#fff2e8] text-[#ea580c]' },
    { key: 'equity', title: 'Total Equity', value: filteredEquityTotal, icon: PieChart, iconBox: 'bg-[#eaf1ff] text-[#2563eb]' },
    { key: 'profit', title: 'Profit Percentage', value: `${profitPct.toFixed(2)}%`, icon: Landmark, iconBox: 'bg-[#e8f8f2] text-[#059669]' },
  ];

  const equityRows = useMemo(
    () =>
      (filteredRows.equity || []).map((row) => ({
        ...row,
        name:
          row.id === 'current_result' || String(row.code || '') === '3020' || row.id === 'period_result'
            ? 'Net Profit'
            : row.id === 'owner_drawings'
              ? 'Owner Drawings'
              : row.name,
      })),
    [filteredRows.equity],
  );

  const totalLiabilitiesBlock = sumOf(filteredRows.liabilities);
  const totalEquityBlock = sumOf(equityRows);
  const totalLiabEquity = totalLiabilitiesBlock + totalEquityBlock;

  const titleCase = (value = '') =>
    String(value)
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const groupedExpenseRows = (data?.expenseBreakdown || []).map((row) => ({
    name: titleCase(row.name),
    amount: Number(row.amount || 0),
  }));

  const groupedIncomeRows = (data?.incomeBreakdown || []).map((row) => ({
    name: titleCase(row.name),
    amount: Number(row.amount || 0),
  }));

  return (
    <div className="mx-auto max-w-[1400px] rounded-2xl border border-[#dde2e8] bg-[#f8fafc] p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[42px] font-semibold leading-none text-[#0f172a]">Balance Sheet Report</h1>
          <p className="mt-1 text-sm text-[#64748b]">as of {sectionDate}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => genPDF('Balance Sheet', exportColumns, exportRows, `Period: ${period}`)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#cdd5df] bg-white px-5 text-lg font-semibold text-[#0f172a]"><FileText size={18} />PDF</button>
          <button type="button" onClick={() => exportToCSV(exportRows, 'balance_sheet_report')} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#cdd5df] bg-white px-5 text-lg font-semibold text-[#0f172a]"><Download size={18} />Excel</button>
          <button type="button" onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#cdd5df] bg-white px-5 text-lg font-semibold text-[#0f172a]"><Printer size={18} />Print</button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#d7dce3] bg-white p-10 text-center text-sm text-[#64748b]"><LoadingSpinner size="md" /></div>
      ) : !data ? (
        <div className="rounded-xl border border-[#d7dce3] bg-white p-10 text-center text-sm text-[#64748b]">Unable to load balance sheet.</div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.key} className="rounded-2xl border border-[#d8dfe7] bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className={`grid h-14 w-14 place-items-center rounded-xl ${card.iconBox}`}>
                      <Icon size={26} />
                    </div>
                    <p className="text-sm font-semibold uppercase tracking-wide text-[#64748b]">{card.title}</p>
                  </div>
                  <div className="mt-3 text-right text-[44px] font-bold leading-none text-[#0f172a]">
                    {typeof card.value === 'string' ? card.value : moneyExact(card.value || 0)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-[#d8dfe7] bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-[#e7ecf2] px-5 py-4">
                <h2 className="text-[34px] font-semibold text-[#129668]">ASSETS</h2>
                <span className="text-lg font-semibold uppercase tracking-wide text-[#64748b]">Amount (USD)</span>
              </div>
              <div className="p-5">
                <p className="mb-3 text-[15px] font-bold uppercase text-[#0f172a]">Current Assets</p>
                {renderSimpleList(cashAccounts, 'cash')}
                {renderLineItem('total-cash', 'Total Cash', totalCash)}
                {renderSimpleList(currentAssetOthers, 'current-other')}
                {renderLineItem('total-current-assets', 'Total Current Assets', totalCurrentAssets)}

                <p className="mb-3 mt-6 text-[15px] font-bold uppercase text-[#0f172a]">Fixed Assets</p>
                {renderSimpleList(fixedAssetRows, 'fixed')}
                {renderLineItem('total-fixed-assets', 'Total Fixed Assets', totalFixedAssets)}
              </div>
              <div className="flex items-center justify-between bg-[#08a853] px-5 py-3 text-[30px] font-bold text-white">
                <span>Total Assets</span>
                <span>{moneyExact(filteredAssetsTotal)}</span>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#d8dfe7] bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-[#e7ecf2] px-5 py-4">
                <h2 className="text-[34px] font-semibold text-[#129668]">LIABILITIES &amp; EQUITY</h2>
                <span className="text-lg font-semibold uppercase tracking-wide text-[#64748b]">Amount (USD)</span>
              </div>
              <div className="p-5">
                <p className="mb-3 text-[15px] font-bold uppercase text-[#0f172a]">Liabilities</p>
                {renderSimpleList(filteredRows.liabilities, 'liabilities')}
                {renderLineItem('total-liabilities', 'Total Liabilities', totalLiabilitiesBlock)}

                <p className="mb-3 mt-6 text-[15px] font-bold uppercase text-[#0f172a]">Equity</p>
                {renderSimpleList(equityRows, 'equity')}
                {renderLineItem('total-equity', 'Total Equity', totalEquityBlock)}
              </div>
              <div className="flex items-center justify-between bg-[#08a853] px-5 py-3 text-[30px] font-bold text-white">
                <span>Total Liab. &amp; Equity</span>
                <span>{moneyExact(totalLiabEquity)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CashFlowReport() {
  const [data, setData] = useState(null);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadCashFlow = async () => {
    setLoading(true);
    try {
      const range = getPeriodRange(period);
      const params = {};
      if (range.from) params.from = range.from;
      if (range.to) params.to = range.to;

      const [cashFlowRes, bankRes] = await Promise.all([
        api.get('/financial/cash-flow', { params }),
        api.get('/bank-accounts'),
      ]);

      const payload = cashFlowRes.data || {};
      const banks = bankRes.data?.data || bankRes.data || [];
      const closingCash = banks.reduce((sum, b) => sum + Number(b.balance || 0), 0);
      const netCashFlow = Number(payload.netCashFlow || 0);
      const openingCash = closingCash - netCashFlow;

      const cashIn = payload.cashIn || [];
      const cashOut = payload.cashOut || [];
      const normalize = (arr = []) => arr.map((t) => ({
        amount: Number(t.amount || 0),
        category: String(t.category || t.type || ''),
        description: String(t.description || ''),
      }));
      const ins = normalize(cashIn);
      const outs = normalize(cashOut);
      const sumBy = (rows, regex) => rows.reduce((sum, r) => (regex.test(`${r.category} ${r.description}`.toLowerCase()) ? sum + r.amount : sum), 0);

      const cashFromSales = sumBy(ins, /(sale|invoice|pos)/i);
      const customerReceipts = sumBy(ins, /(customer|receipt|receivable|collection)/i);
      const supplierPayments = sumBy(outs, /(supplier|purchase|payable|vendor)/i);
      const expensesPaid = sumBy(outs, /(expense|salary|rent|utility|fuel|maintenance|marketing)/i);
      const netOperating = (cashFromSales + customerReceipts) - (supplierPayments + expensesPaid);

      const assetPurchases = sumBy(outs, /(asset|equipment|fixed)/i);
      const assetDisposals = sumBy(ins, /(asset disposal|dispose|asset sale|fixed sale)/i);
      const netInvesting = assetDisposals - assetPurchases;

      const capitalInvested = sumBy(ins, /(capital|investment|shareholder)/i);
      const drawings = sumBy(outs, /(withdrawal|draw|shareholder)/i);
      const loanRepayments = sumBy(outs, /(loan|debt)/i);
      const netFinancing = capitalInvested - drawings - loanRepayments;

      setData({
        ...payload,
        openingCash,
        closingCash,
        netCashFlow,
        operating: { cashFromSales, supplierPayments, expensesPaid, customerReceipts, netOperating },
        investing: { assetPurchases, assetDisposals, netInvesting },
        financing: { capitalInvested, drawings, loanRepayments, netFinancing },
      });
    } catch (error) {
      setData(null);
      toast.error('Unable to load cash flow');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCashFlow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period]);

  const signed = (n = 0) => {
    const v = Number(n || 0);
    if (v > 0) return `+${moneyExact(v)}`;
    if (v < 0) return `-${moneyExact(Math.abs(v))}`;
    return moneyExact(0);
  };

  const compactSigned = (n = 0) => {
    const v = Number(n || 0);
    const formatted = moneyExact(Math.abs(v));
    if (v > 0) return `+${formatted}`;
    if (v < 0) return `-${formatted}`;
    return formatted;
  };

  return (
    <div className="mx-auto max-w-[1420px] rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-4">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#d6dbe2] pb-3">
        <div className="flex items-center gap-4">
          <h1 className="text-[28px] font-semibold text-[#111827]">Cash Flow Statement</h1>
          <div className="relative">
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[140px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
              <option value="this_year">This Year</option>
              <option value="all">All</option>
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
          </div>
          <div className="relative">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[140px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
              <option value="all">All Status</option>
              <option value="inflow">Inflow Focus</option>
              <option value="outflow">Outflow Focus</option>
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
          </div>
          <div className="relative w-[200px]">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-full rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
          <button type="button" onClick={() => exportToCSV([
            { section: 'Operating', item: 'Cash from Sales', amount: data?.operating?.cashFromSales || 0 },
            { section: 'Operating', item: 'Cash to Suppliers', amount: -(data?.operating?.supplierPayments || 0) },
            { section: 'Operating', item: 'Expenses Paid', amount: -(data?.operating?.expensesPaid || 0) },
            { section: 'Operating', item: 'Customer Receipts', amount: data?.operating?.customerReceipts || 0 },
            { section: 'Investing', item: 'Asset Purchases', amount: -(data?.investing?.assetPurchases || 0) },
            { section: 'Investing', item: 'Asset Disposals', amount: data?.investing?.assetDisposals || 0 },
            { section: 'Financing', item: 'Capital Invested', amount: data?.financing?.capitalInvested || 0 },
            { section: 'Financing', item: 'Drawings/Withdrawals', amount: -(data?.financing?.drawings || 0) },
            { section: 'Financing', item: 'Loan Repayments', amount: -(data?.financing?.loanRepayments || 0) },
          ], 'cash_flow_statement')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Download size={14} />Excel</button>
          <button type="button" onClick={() => genPDF('Cash Flow Statement', [
            { header: 'Section', key: 'section' },
            { header: 'Item', key: 'item' },
            { header: 'Amount', key: 'amount' },
          ], [
            { section: 'Operating', item: 'Cash from Sales', amount: signed(data?.operating?.cashFromSales || 0) },
            { section: 'Operating', item: 'Cash to Suppliers', amount: signed(-(data?.operating?.supplierPayments || 0)) },
            { section: 'Operating', item: 'Expenses Paid', amount: signed(-(data?.operating?.expensesPaid || 0)) },
            { section: 'Operating', item: 'Customer Receipts', amount: signed(data?.operating?.customerReceipts || 0) },
            { section: 'Investing', item: 'Asset Purchases', amount: signed(-(data?.investing?.assetPurchases || 0)) },
            { section: 'Investing', item: 'Asset Disposals', amount: signed(data?.investing?.assetDisposals || 0) },
            { section: 'Financing', item: 'Capital Invested', amount: signed(data?.financing?.capitalInvested || 0) },
            { section: 'Financing', item: 'Drawings/Withdrawals', amount: signed(-(data?.financing?.drawings || 0)) },
            { section: 'Financing', item: 'Loan Repayments', amount: signed(-(data?.financing?.loanRepayments || 0)) },
          ], `Period: ${period}`)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1d5ca8] px-4 text-sm font-semibold text-white"><FileText size={14} />PDF</button>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : !data ? (
        <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]">Unable to load cash flow statement.</div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Operating Cash</p>
              <p className={`mt-2 text-[40px] font-semibold leading-none ${Number(data.operating?.netOperating || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{compactSigned(data.operating?.netOperating || 0)}</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Investing Cash</p>
              <p className={`mt-2 text-[40px] font-semibold leading-none ${Number(data.investing?.netInvesting || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{compactSigned(data.investing?.netInvesting || 0)}</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Financing Cash</p>
              <p className={`mt-2 text-[40px] font-semibold leading-none ${Number(data.financing?.netFinancing || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{compactSigned(data.financing?.netFinancing || 0)}</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Net Cash Flow</p>
              <p className={`mt-2 text-[40px] font-semibold leading-none ${Number(data.netCashFlow || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{compactSigned(data.netCashFlow || 0)}</p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-[#ccd1d8] bg-white p-4">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-[#111827]">Operating Activities</h3>
              <div className="mt-3 space-y-1">
                {(search.trim() === '' || 'cash from sales'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Cash from Sales</span><span className="font-mono text-[#3B6D11]">{signed(data.operating?.cashFromSales || 0)}</span></div>}
                {(search.trim() === '' || 'cash to suppliers'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Cash to Suppliers</span><span className="font-mono text-[#A32D2D]">{signed(-(data.operating?.supplierPayments || 0))}</span></div>}
                {(search.trim() === '' || 'expenses paid'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Expenses Paid</span><span className="font-mono text-[#A32D2D]">{signed(-(data.operating?.expensesPaid || 0))}</span></div>}
                {(search.trim() === '' || 'customer receipts'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Customer Receipts</span><span className="font-mono text-[#3B6D11]">{signed(data.operating?.customerReceipts || 0)}</span></div>}
                <div className="mt-2 border-t border-[#e5e7eb] pt-2 flex items-center justify-between text-[20px] font-semibold">
                  <span>Net Operating</span>
                  <span className={`font-mono ${Number(data.operating?.netOperating || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{signed(data.operating?.netOperating || 0)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#ccd1d8] bg-white p-4">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-[#111827]">Investing Activities</h3>
              <div className="mt-3 space-y-1">
                {(search.trim() === '' || 'asset purchases'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Asset Purchases</span><span className="font-mono text-[#A32D2D]">{signed(-(data.investing?.assetPurchases || 0))}</span></div>}
                {(search.trim() === '' || 'asset disposals'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Asset Disposals</span><span className="font-mono text-[#3B6D11]">{signed(data.investing?.assetDisposals || 0)}</span></div>}
                <div className="mt-2 border-t border-[#e5e7eb] pt-2 flex items-center justify-between text-[20px] font-semibold">
                  <span>Net Investing</span>
                  <span className={`font-mono ${Number(data.investing?.netInvesting || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{signed(data.investing?.netInvesting || 0)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#ccd1d8] bg-white p-4">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-[#111827]">Financing Activities</h3>
              <div className="mt-3 space-y-1">
                {(search.trim() === '' || 'capital invested'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Capital Invested</span><span className="font-mono text-[#3B6D11]">{signed(data.financing?.capitalInvested || 0)}</span></div>}
                {(search.trim() === '' || 'drawings/withdrawals'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Drawings/Withdrawals</span><span className="font-mono text-[#A32D2D]">{signed(-(data.financing?.drawings || 0))}</span></div>}
                {(search.trim() === '' || 'loan repayments'.includes(search.toLowerCase())) && <div className="flex items-center justify-between gap-4 py-1.5 text-[15px]"><span>Loan Repayments</span><span className="font-mono text-[#A32D2D]">{signed(-(data.financing?.loanRepayments || 0))}</span></div>}
                <div className="mt-2 border-t border-[#e5e7eb] pt-2 flex items-center justify-between text-[20px] font-semibold">
                  <span>Net Financing</span>
                  <span className={`font-mono ${Number(data.financing?.netFinancing || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{signed(data.financing?.netFinancing || 0)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#ccd1d8] bg-white p-4">
            <div className="space-y-2 text-[20px]">
              <div className="flex items-center justify-between">
                <span>Opening Cash Balance</span>
                <span className="font-mono">{moneyExact(data.openingCash || 0)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Add: Net Cash Flow</span>
                <span className={`font-mono ${Number(data.netCashFlow || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{signed(data.netCashFlow || 0)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-[#e5e7eb] pt-2 text-[24px] font-semibold">
                <span>Closing Cash Balance</span>
                <span className="font-mono text-[#3B6D11]">{moneyExact(data.closingCash || 0)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TrialBalanceReport() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');

  const loadTrialBalance = async () => {
    setLoading(true);
    try {
      const range = getPeriodRange(period);
      const params = {};
      if (range.from) params.from = range.from;
      if (range.to) params.to = range.to;
      const res = await api.get('/financial/trial-balance', { params });
      setData(res.data);
    } catch (error) {
      setData(null);
      toast.error('Unable to load trial balance');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrialBalance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period]);

  const rowsRaw = useMemo(() => data?.data || data?.accounts || data?.rows || [], [data]);
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rowsRaw.filter((row) => {
      const type = String(row.type || row.account_type || '').toLowerCase();
      const rowStatus = String(row.status || 'active').toLowerCase();
      const matchesSearch = !q
        || String(row.code || '').toLowerCase().includes(q)
        || String(row.name || '').toLowerCase().includes(q)
        || type.includes(q);
      const matchesStatus = status === 'all' ? true : rowStatus === status;
      return matchesSearch && matchesStatus;
    });
  }, [rowsRaw, search, status]);

  const totalDebits = filteredRows.reduce((sum, row) => sum + Number(row.debit || 0), 0);
  const totalCredits = filteredRows.reduce((sum, row) => sum + Number(row.credit || 0), 0);
  const difference = Math.abs(totalDebits - totalCredits);
  const isBalanced = difference < 0.01;

  const csvRows = filteredRows.map((row) => ({
    code: row.code || '-',
    account: row.name || '-',
    type: row.type || row.account_type || '-',
    debit: Number(row.debit || 0).toFixed(2),
    credit: Number(row.credit || 0).toFixed(2),
  }));
  const pdfColumns = [
    { header: 'Code', key: 'code' },
    { header: 'Account Name', key: 'account' },
    { header: 'Type', key: 'type' },
    { header: 'Debit', key: 'debit' },
    { header: 'Credit', key: 'credit' },
  ];

  const typeBadge = (rawType) => {
    const type = String(rawType || '').toLowerCase();
    if (type === 'asset') return 'bg-[#dceef9] text-[#1d4f91]';
    if (type === 'liability') return 'bg-[#f8eddc] text-[#935d00]';
    if (type === 'equity') return 'bg-[#eceae5] text-[#5b4631]';
    if (type === 'income') return 'bg-[#e5f0dc] text-[#3d6b0d]';
    if (type === 'expense') return 'bg-[#f8e7ea] text-[#8f1f2c]';
    return 'bg-[#eef2f7] text-[#334155]';
  };

  return (
    <div className="mx-auto max-w-[1420px] rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-4">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#d6dbe2] pb-3">
        <div className="flex items-center gap-4">
          <h1 className="text-[28px] font-semibold text-[#111827]">Trial Balance</h1>
          <div className="relative">
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[140px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
              <option value="this_year">This Year</option>
              <option value="all">All</option>
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
          </div>
          <div className="relative">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-[140px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
          </div>
          <div className="relative w-[200px]">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-full rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
          <button type="button" onClick={() => exportToCSV(csvRows, 'trial_balance_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Download size={14} />Excel</button>
          <button type="button" onClick={() => genPDF('Trial Balance', pdfColumns, csvRows, `As of: ${formatDate(new Date())}`)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1d5ca8] px-4 text-sm font-semibold text-white"><FileText size={14} />PDF</button>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : !data ? (
        <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]">Unable to load trial balance.</div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total Debits</p>
              <p className="mt-2 text-[36px] font-semibold leading-none text-[#111827]">{moneyExact(totalDebits)}</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total Credits</p>
              <p className="mt-2 text-[36px] font-semibold leading-none text-[#111827]">{moneyExact(totalCredits)}</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Difference</p>
              <p className="mt-2 text-[36px] font-semibold leading-none text-[#3B6D11]">{moneyExact(difference)}</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Status</p>
              <p className={`mt-2 text-[36px] font-semibold leading-none ${isBalanced ? 'text-[#3B6D11]' : 'text-[#A32D2D]'}`}>{isBalanced ? 'Balanced' : 'Mismatch'}</p>
            </div>
          </div>

          <div className="flex items-center justify-between px-1 text-sm text-[#1f2a37]">
            <p className="font-medium">Trial Balance — as of {formatDate(new Date())}</p>
            <p className="text-[#3B6D11]">Debit = Credit {isBalanced ? '✓' : ''}</p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#ccd1d8] bg-white">
            <table className="w-full min-w-[980px]">
              <thead>
                <tr className="border-b border-[#e1e4e8] bg-[#f7f8f6]">
                  <th className="px-4 py-3 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">Code</th>
                  <th className="px-4 py-3 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">Account Name</th>
                  <th className="px-4 py-3 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">Type</th>
                  <th className="px-4 py-3 text-right text-[12px] font-semibold uppercase tracking-wide text-[#111827]">Debit ($)</th>
                  <th className="px-4 py-3 text-right text-[12px] font-semibold uppercase tracking-wide text-[#111827]">Credit ($)</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, idx) => {
                  const type = row.type || row.account_type || '-';
                  return (
                    <tr key={`${row.code || 'tb'}-${idx}`} className="border-t border-[#eceff3] text-[14px] text-[#111827]">
                      <td className="px-4 py-2.5 font-mono">{row.code || '-'}</td>
                      <td className="px-4 py-2.5">{row.name || '-'}</td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${typeBadge(type)}`}>
                          {type ? type.charAt(0).toUpperCase() + type.slice(1) : '-'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{Number(row.debit || 0) > 0 ? moneyExact(row.debit) : '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{Number(row.credit || 0) > 0 ? moneyExact(row.credit) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#d7dce3] bg-[#fcfcfb]">
                  <td className="px-4 py-3 text-left text-[15px] font-semibold text-[#111827]" colSpan={3}>TOTAL</td>
                  <td className="px-4 py-3 text-right font-mono text-[15px] font-semibold text-[#111827]">{moneyExact(totalDebits)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[15px] font-semibold text-[#111827]">{moneyExact(totalCredits)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
