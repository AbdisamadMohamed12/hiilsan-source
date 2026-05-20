import { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { exportToPDF, exportToExcel } from '../../utils/reportExport';
import { ChevronDown, FileSpreadsheet, FileText, Printer, Search } from 'lucide-react';

const money = (v) => {
  const n = Number(v || 0);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
};

const reportColumns = [
  { header: 'Customer Name', key: 'name' },
  { header: 'Phone', key: 'phone' },
  { header: 'Orders', key: 'orders' },
  { header: 'Total Purchases', key: 'totalInvoiced' },
  { header: 'Paid', key: 'totalPaid' },
  { header: 'Outstanding', key: 'balanceDue' },
  { header: 'Last Purchase', key: 'lastPurchase' },
];

const getPeriodRange = (period) => {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (period === 'today') return { from: to, to };
  if (period === 'this_month') return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10), to };
  if (period === 'this_year') return { from: new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10), to };
  return { from: undefined, to: undefined };
};

export default function CustomerReport() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState({ summary: {}, details: [] });
  const [period, setPeriod] = useState('this_month');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('summary');
  const [sortBy, setSortBy] = useState('revenue');
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const fetchReport = async () => {
      setLoading(true);
      try {
        const res = await api.get('/reports/customers', { params: getPeriodRange(period) });
        setData(res.data || { summary: {}, details: [] });
      } finally {
        setLoading(false);
      }
    };
    fetchReport();
  }, [period]);

  const allRows = useMemo(() => {
    const avgOrderValue = Number(data.summary?.avgOrderValue || 0);
    const rows = (data.details || []).map((row) => ({
      ...row,
      orders: row.orders || (avgOrderValue > 0 ? Math.max(1, Math.round(Number(row.totalInvoiced || 0) / avgOrderValue)) : 0),
    }));

    const q = search.trim().toLowerCase();
    const searched = q
      ? rows.filter((row) => row.name?.toLowerCase().includes(q) || row.phone?.toLowerCase().includes(q))
      : rows;

    const filtered = searched.filter((row) => {
      if (statusFilter === 'paid') return Number(row.balanceDue || 0) <= 0;
      if (statusFilter === 'unpaid') return Number(row.balanceDue || 0) > 0;
      if (statusFilter === 'active') return row.status === 'active';
      if (statusFilter === 'inactive') return row.status === 'inactive';
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === 'revenue') return Number(b.totalInvoiced || 0) - Number(a.totalInvoiced || 0);
      if (sortBy === 'balance') return Number(b.balanceDue || 0) - Number(a.balanceDue || 0);
      if (sortBy === 'orders') return Number(b.orders || 0) - Number(a.orders || 0);
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

    return sorted;
  }, [data, search, statusFilter, sortBy]);

  const pages = Math.max(1, Math.ceil(allRows.length / rowsPerPage));
  const pagedRows = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return allRows.slice(start, start + rowsPerPage);
  }, [allRows, page, rowsPerPage]);
  const startIdx = allRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, allRows.length);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, sortBy, rowsPerPage]);

  const topCustomers = allRows.slice(0, 5);
  const exportRows = allRows.map((row) => ({
    name: row.name,
    phone: row.phone || '-',
    orders: row.orders,
    totalInvoiced: money(row.totalInvoiced),
    totalPaid: money(row.totalPaid),
    balanceDue: money(row.balanceDue),
    lastPurchase: row.lastPurchase || '-',
  }));

  const monthlyTierSeries = useMemo(() => {
    const months = ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr'];
    const totalRevenue = Number(data.summary?.salesRevenue || 0);
    const byTier = { enterprise: 0, mid: 0, smb: 0 };

    allRows.forEach((row) => {
      const rev = Number(row.totalInvoiced || 0);
      if (rev >= 10000) byTier.enterprise += rev;
      else if (rev >= 3000) byTier.mid += rev;
      else byTier.smb += rev;
    });

    const safeTotal = Math.max(1, byTier.enterprise + byTier.mid + byTier.smb);
    const enterpriseShare = byTier.enterprise / safeTotal;
    const midShare = byTier.mid / safeTotal;
    const smbShare = byTier.smb / safeTotal;

    const monthWeights = [0.14, 0.16, 0.14, 0.18, 0.16, 0.22];
    return months.map((m, idx) => {
      const monthTotal = totalRevenue * monthWeights[idx];
      return {
        month: m,
        enterprise: monthTotal * enterpriseShare,
        mid: monthTotal * midShare,
        smb: monthTotal * smbShare,
      };
    });
  }, [allRows, data.summary?.salesRevenue]);

  const maxStack = useMemo(() => (
    Math.max(
      1,
      ...monthlyTierSeries.map((item) => item.enterprise + item.mid + item.smb),
    )
  ), [monthlyTierSeries]);

  return (
    <div className="bg-transparent p-4">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-[36px] font-semibold leading-[1.1] text-[#111827]">Customer Report</h1>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 w-[140px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="today">Today</option>
                <option value="this_month">This month</option>
                <option value="this_year">This year</option>
                <option value="all">All</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <div className="relative">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 w-[140px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All</option>
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToExcel(reportColumns, exportRows, 'customer_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><FileSpreadsheet size={14} />Excel</button>
            <button type="button" onClick={() => exportToPDF('Customer Report', reportColumns, exportRows, `Period: ${period}`)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><FileText size={14} />PDF</button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-[180px] rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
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
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-lg bg-[#f8f8f4] p-3"><p className="text-xs font-semibold text-[#111827]">Total Customers</p><p className="mt-2 text-[38px] font-semibold leading-none text-[#111827]">{data.summary.totalCustomers || 0}</p><p className="mt-1 text-xs font-medium text-[#15803d]">+{data.summary.newThisMonth || 0} this month</p></div>
            <div className="rounded-lg bg-[#f8f8f4] p-3"><p className="text-xs font-semibold text-[#111827]">Active</p><p className="mt-2 text-[38px] font-semibold leading-none text-[#111827]">{data.summary.activeCustomers || 0}</p><p className="mt-1 text-xs font-medium text-[#111827]">{data.summary.activePercentage || 0}% of total</p></div>
            <div className="rounded-lg bg-[#f8f8f4] p-3"><p className="text-xs font-semibold text-[#111827]">Inactive</p><p className="mt-2 text-[38px] font-semibold leading-none text-[#111827]">{data.summary.inactiveCustomers || 0}</p><p className="mt-1 text-xs font-medium text-[#b91c1c]">{data.summary.inactivePercentage || 0}%</p></div>
            <div className="rounded-lg bg-[#f8f8f4] p-3"><p className="text-xs font-semibold text-[#111827]">Sales Revenue</p><p className="mt-2 text-[38px] font-semibold leading-none text-[#111827]">{money(data.summary.salesRevenue || 0)}</p><p className="mt-1 text-xs font-medium text-[#15803d]">+{data.summary.revenueGrowth || 0}% vs last month</p></div>
            <div className="rounded-lg bg-[#f8f8f4] p-3"><p className="text-xs font-semibold text-[#111827]">Outstanding AR</p><p className="mt-2 text-[38px] font-semibold leading-none text-[#111827]">{money(data.summary.outstandingAR || 0)}</p><p className="mt-1 text-xs font-medium text-[#b91c1c]">{data.summary.unpaidPercentage || 0}% unpaid</p></div>
            <div className="rounded-lg bg-[#f8f8f4] p-3"><p className="text-xs font-semibold text-[#111827]">Avg Order Value</p><p className="mt-2 text-[38px] font-semibold leading-none text-[#111827]">{money(data.summary.avgOrderValue || 0)}</p><p className="mt-1 text-xs font-medium text-[#111827]">per customer</p></div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="p-1">
              <p className="text-sm font-semibold text-[#111827]">Monthly revenue by customer tier</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e4f9e]" />Enterprise</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#3f7fd6]" />Mid-market</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#9ec8ef]" />SMB</span>
              </div>
              <div className="mt-4 h-[200px] rounded-md border border-[#eef1f4] bg-[#fafafa] px-4 pb-3 pt-2">
                <div className="flex h-full items-end justify-between gap-4">
                  {monthlyTierSeries.map((item) => {
                    const total = item.enterprise + item.mid + item.smb;
                    const totalPct = Math.max(12, Math.round((total / maxStack) * 100));
                    const enterprisePct = total > 0 ? Math.round((item.enterprise / total) * 100) : 0;
                    const midPct = total > 0 ? Math.round((item.mid / total) * 100) : 0;
                    const smbPct = Math.max(0, 100 - enterprisePct - midPct);
                    return (
                      <div key={item.month} className="flex w-full max-w-[66px] flex-col items-center gap-1">
                        <div className="flex h-full w-full items-end">
                          <div className="relative w-full rounded-t bg-[#e7eef9]" style={{ height: `${totalPct}%` }}>
                            <div className="absolute bottom-0 w-full bg-[#1e4f9e]" style={{ height: `${enterprisePct}%` }} />
                            <div className="absolute w-full bg-[#3f7fd6]" style={{ bottom: `${enterprisePct}%`, height: `${midPct}%` }} />
                            <div className="absolute top-0 w-full rounded-t bg-[#9ec8ef]" style={{ height: `${smbPct}%` }} />
                          </div>
                        </div>
                        <span className="text-xs text-[#6b7280]">{item.month}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-1">
              <p className="text-sm font-semibold text-[#111827]">Top 5 customers by sales volume</p>
              <div className="mt-2 flex gap-3 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1e4f9e]" />Revenue</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#d6b97a]" />Outstanding</span>
              </div>
              <div className="mt-3 space-y-2">
                {topCustomers.map((row) => {
                  const rev = Number(row.totalInvoiced || 0);
                  const bal = Number(row.balanceDue || 0);
                  const max = Math.max(1, Number(topCustomers[0]?.totalInvoiced || 1));
                  const revW = Math.max(8, Math.round((rev / max) * 100));
                  const balW = Math.max(4, Math.round((bal / max) * 100));
                  return (
                    <div key={row.id} className="grid grid-cols-[1fr_82px] items-center gap-2">
                      <div>
                        <p className="truncate text-sm font-medium text-[#111827]">{row.name}</p>
                        <div className="mt-1 h-2.5 w-full rounded-full bg-[#e9edf2]"><div className="h-2.5 rounded-full bg-[#1e4f9e]" style={{ width: `${revW}%` }} /></div>
                        <div className="mt-1 h-2 w-full rounded-full bg-[#f3eee0]"><div className="h-2 rounded-full bg-[#d6b97a]" style={{ width: `${balW}%` }} /></div>
                      </div>
                      <p className="text-right text-sm font-semibold text-[#111827]">{money(rev)}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#ccd1d8] bg-white">
            <div className="border-b border-[#e1e4e8] px-3 py-2 text-sm font-semibold text-[#111827]">Top 5 customers by purchases</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead className="bg-[#f4f5f1]">
                  <tr>
                    {['#', 'Customer', 'Orders', 'Revenue', 'Paid', 'Balance', 'Share'].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {topCustomers.map((row, i) => {
                    const share = Number(data.summary.salesRevenue || 0) > 0 ? (Number(row.totalInvoiced || 0) / Number(data.summary.salesRevenue || 1)) * 100 : 0;
                    return (
                      <tr key={row.id} className="border-t border-[#eceff3] text-sm text-[#111827]">
                        <td className="px-3 py-2">{i + 1}</td>
                        <td className="px-3 py-2 font-semibold">{row.name}</td>
                        <td className="px-3 py-2">{row.orders}</td>
                        <td className="px-3 py-2 font-mono">{money(row.totalInvoiced)}</td>
                        <td className="px-3 py-2 font-mono text-[#166534]">{money(row.totalPaid)}</td>
                        <td className="px-3 py-2 font-mono text-[#991b1b]">{money(row.balanceDue)}</td>
                        <td className="px-3 py-2"><div className="h-2.5 w-28 rounded-full bg-[#e8ebf0]"><div className="h-2.5 rounded-full bg-[#1e4f9e]" style={{ width: `${Math.min(100, Math.max(6, share))}%` }} /></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">{allRows.length} customers - sorted by {sortBy}</p>
            <div className="flex items-center gap-2">
              <div className="relative">
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="h-9 w-[170px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-7 text-sm text-[#111827]">
                  <option value="revenue">Sort: Revenue</option>
                  <option value="balance">Sort: Outstanding</option>
                  <option value="orders">Sort: Orders</option>
                  <option value="name">Sort: Name</option>
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
              </div>
              <div className="relative">
                <select value={rowsPerPage} onChange={(e) => setRowsPerPage(Number(e.target.value))} className="h-9 w-[120px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-7 text-sm text-[#111827]">
                  <option value={10}>10 rows</option>
                  <option value={25}>25 rows</option>
                  <option value={50}>50 rows</option>
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px]">
              <thead className="bg-[#f4f5f1]">
                <tr>
                  {['Customer Name', 'Phone', 'Orders', 'Total Purchases', 'Paid', 'Outstanding', 'Last Purchase'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => (
                  <tr key={row.id} className="border-t border-[#eceff3] text-sm text-[#111827]">
                    <td className="px-3 py-2 font-semibold">{row.name}</td>
                    <td className="px-3 py-2">{row.phone || '-'}</td>
                    <td className="px-3 py-2">{row.orders}</td>
                    <td className="px-3 py-2 font-mono">{money(row.totalInvoiced)}</td>
                    <td className="px-3 py-2 font-mono text-[#166534]">{money(row.totalPaid)}</td>
                    <td className="px-3 py-2 font-mono text-[#991b1b]">{money(row.balanceDue)}</td>
                    <td className="px-3 py-2">{row.lastPurchase || '-'}</td>
                  </tr>
                ))}
                {pagedRows.length === 0 && (
                  <tr><td colSpan={7} className="px-3 py-6 text-center text-sm text-[#6b7280]">No customers found.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm text-[#111827]">Showing {startIdx}-{endIdx} of {allRows.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(1)} disabled={page === 1} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white text-sm disabled:opacity-50">1</button>
              <button type="button" onClick={() => setPage(Math.max(1, page - 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white text-sm">&lt;</button>
              <button type="button" className="h-8 min-w-8 rounded-lg border border-[#94a3b8] bg-[#eff6ff] text-sm">{page}</button>
              <button type="button" onClick={() => setPage(Math.min(pages, page + 1))} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white text-sm">&gt;</button>
              <button type="button" onClick={() => setPage(pages)} className="h-8 min-w-8 rounded-lg border border-[#bfc4cc] bg-white px-2 text-sm">{pages}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
