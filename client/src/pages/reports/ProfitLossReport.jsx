import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Download, FileText, Printer, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { exportToPDF, exportToExcel } from '../../utils/reportExport';

const moneyExact = (value) => {
  const n = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
};

const compactMoney = (value) => {
  const n = Number(value || 0);
  return moneyExact(n);
};

const pct = (value) => `${Number(value || 0).toFixed(1)}%`;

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
  if (period === 'this_month') {
    const fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: fromDate.toISOString().slice(0, 10), to };
  }
  if (period === 'this_year') {
    const fromDate = new Date(now.getFullYear(), 0, 1);
    return { from: fromDate.toISOString().slice(0, 10), to };
  }
  return {};
};

export default function ProfitLossReport() {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('this_month');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [pl, setPl] = useState(null);

  const loadReport = async () => {
    setLoading(true);
    try {
      const range = getPeriodRange(period);
      const params = {};
      if (range.from) params.from = range.from;
      if (range.to) params.to = range.to;
      const res = await api.get('/financial/profit-loss', { params });
      setPl(res.data || null);
    } catch (error) {
      setPl(null);
      toast.error('Unable to load profit & loss statement');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period]);

  const computed = useMemo(() => {
    const salesRevenueGross = Number(pl?.totalRevenueGross || 0);
    const salesRevenueTax = Number(pl?.totalRevenueTax || 0);
    const salesDiscount = Number(pl?.totalDiscount || 0);
    const salesRevenue = Number(pl?.totalRevenue || 0); // Revenue used for profit calculation (gross - tax, discounts shown for info only)
    const otherIncome = Number(pl?.totalOtherIncome || 0);
    const totalRevenue = salesRevenue + otherIncome;
    const totalCOGS = Number(pl?.totalCOGS || 0);
    const grossProfit = Number(pl?.grossProfit ?? (totalRevenue - totalCOGS));

    const categoryRowsRaw = Array.isArray(pl?.expensesByCategory)
      ? pl.expensesByCategory.map((row) => ({
          name: row?.category?.name || 'Uncategorized Expense',
          amount: Number(row?.total || 0),
        }))
      : [];

    const filteredCategoryRows = categoryRowsRaw
      .filter((r) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return String(r.name).toLowerCase().includes(q);
      })
      .filter((r) => {
        if (status === 'all') return true;
        if (status === 'positive') return r.amount > 0;
        if (status === 'zero') return r.amount <= 0;
        return true;
      });

    const totalOperatingExpenses = filteredCategoryRows.length > 0
      ? filteredCategoryRows.reduce((sum, r) => sum + r.amount, 0)
      : Number(pl?.totalExpenses || 0);

    const netProfitBeforeTax = grossProfit - totalOperatingExpenses;
    const incomeTax = 0;
    const netProfitAfterTax = netProfitBeforeTax - incomeTax;

    const grossMargin = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
    const netMargin = totalRevenue > 0 ? (netProfitAfterTax / totalRevenue) * 100 : 0;

    return {
      salesRevenueGross,
      salesRevenueTax,
      salesDiscount,
      salesRevenue,
      otherIncome,
      totalRevenue,
      totalCOGS,
      grossProfit,
      categoryRows: filteredCategoryRows,
      totalOperatingExpenses,
      netProfitBeforeTax,
      incomeTax,
      netProfitAfterTax,
      grossMargin,
      netMargin,
    };
  }, [pl, search, status]);

  const exportColumns = [
    { header: 'Section', key: 'section' },
    { header: 'Item', key: 'item' },
    { header: 'Amount', key: 'amount' },
  ];
  const exportRows = [
    { section: 'Revenue', item: 'Sales (Gross)', amount: moneyExact(computed.salesRevenueGross) },
    { section: 'Revenue', item: 'Sales Discounts', amount: moneyExact(computed.salesDiscount) },
    { section: 'Revenue', item: 'Sales Tax', amount: moneyExact(computed.salesRevenueTax) },
    { section: 'Revenue', item: 'Total Sales Revenue', amount: moneyExact(computed.salesRevenue) },
    { section: 'Revenue', item: 'Other Income', amount: moneyExact(computed.otherIncome) },
    { section: 'Revenue', item: 'Total Revenue', amount: moneyExact(computed.totalRevenue) },
    { section: 'COGS', item: 'Cost of Goods Sold', amount: moneyExact(computed.totalCOGS) },
    { section: 'Gross Profit', item: 'Gross Profit', amount: moneyExact(computed.grossProfit) },
    ...computed.categoryRows.map((r) => ({ section: 'Operating Expenses', item: r.name, amount: moneyExact(r.amount) })),
    { section: 'Operating Expenses', item: 'Total Operating Expenses', amount: moneyExact(computed.totalOperatingExpenses) },
    { section: 'Net Profit', item: 'Net Profit Before Tax', amount: moneyExact(computed.netProfitBeforeTax) },
    { section: 'Net Profit', item: 'Income Tax (est. 0%)', amount: moneyExact(computed.incomeTax) },
    { section: 'Net Profit', item: 'Net Profit After Tax', amount: moneyExact(computed.netProfitAfterTax) },
  ];

  const valueTone = (n) => (Number(n || 0) >= 0 ? 'text-[#3B6D11]' : 'text-[#A32D2D]');

  return (
    <div className="mx-auto max-w-[1420px] rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-4">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#d6dbe2] pb-3">
        <div className="flex items-center gap-4">
          <h1 className="text-[28px] font-semibold text-[#111827]">Profit &amp; Loss Statement</h1>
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
              <option value="positive">Amount &gt; 0</option>
              <option value="zero">Zero Amount</option>
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
          </div>
          <div className="relative w-[220px]">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-10 w-full rounded-lg border border-[#bfc4cc] bg-white pl-8 pr-3 text-sm text-[#111827]" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
          <button type="button" onClick={() => exportToExcel(exportColumns, exportRows, 'profit_loss_statement')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Download size={14} />Excel</button>
          <button type="button" onClick={() => exportToPDF('Profit & Loss Statement', exportColumns, exportRows, `Period: ${period}`)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1d5ca8] px-4 text-sm font-semibold text-white"><FileText size={14} />PDF</button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]">Loading statement...</div>
      ) : !pl ? (
        <div className="rounded-lg border border-[#d7dce3] bg-white p-8 text-center text-sm text-[#64748b]">Unable to load profit &amp; loss statement.</div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Net Revenue</p>
              <p className="mt-2 text-[40px] font-semibold leading-none text-[#111827]">{compactMoney(computed.totalRevenue)}</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Net Profit</p>
              <p className={`mt-2 text-[40px] font-semibold leading-none ${valueTone(computed.netProfitAfterTax)}`}>{compactMoney(computed.netProfitAfterTax)}</p>
              <p className={`mt-1 text-sm ${valueTone(computed.netProfitAfterTax)}`}>{pct(computed.netMargin)} margin</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Gross Profit</p>
              <p className={`mt-2 text-[40px] font-semibold leading-none ${valueTone(computed.grossProfit)}`}>{compactMoney(computed.grossProfit)}</p>
              <p className={`mt-1 text-sm ${valueTone(computed.grossProfit)}`}>{pct(computed.grossMargin)} margin</p>
            </div>
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Operating Expenses</p>
              <p className="mt-2 text-[40px] font-semibold leading-none text-[#A32D2D]">{compactMoney(computed.totalOperatingExpenses)}</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-[#ccd1d8] bg-white p-4">
              <p className="text-sm font-semibold uppercase tracking-wide text-[#111827]">Revenue</p>
              <div className="mt-3 space-y-2 text-[15px]">
                <div className="flex items-center justify-between"><span>Sales (Gross)</span><span className="font-mono">{moneyExact(computed.salesRevenueGross)}</span></div>
                <div className="flex items-center justify-between"><span>Sales Discounts</span><span className="font-mono text-[#999]">({moneyExact(computed.salesDiscount)})</span></div>
                <div className="flex items-center justify-between"><span>Sales Tax</span><span className="font-mono">{moneyExact(computed.salesRevenueTax)}</span></div>
                <div className="mt-1 border-t border-[#e5e7eb] pt-2 flex items-center justify-between text-[18px] font-semibold"><span>Total Revenue</span><span className="font-mono">{moneyExact(computed.salesRevenue)}</span></div>
                <div className="flex items-center justify-between"><span>Other Income</span><span className="font-mono">{moneyExact(computed.otherIncome)}</span></div>
                <div className="mt-1 border-t border-[#e5e7eb] pt-2 flex items-center justify-between text-[18px] font-semibold"><span>Total Revenue</span><span className="font-mono">{moneyExact(computed.totalRevenue)}</span></div>
              </div>

              <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-[#111827]">Cost of Goods Sold</p>
              <div className="mt-3 space-y-2 text-[15px]">
                <div className="flex items-center justify-between"><span>Opening Inventory</span><span className="font-mono">{moneyExact(0)}</span></div>
                <div className="flex items-center justify-between"><span>Purchases / Production Cost</span><span className="font-mono">{moneyExact(computed.totalCOGS)}</span></div>
                <div className="flex items-center justify-between"><span>Closing Inventory</span><span className="font-mono text-[#A32D2D]">({moneyExact(0)})</span></div>
                <div className="mt-1 border-t border-[#e5e7eb] pt-2 flex items-center justify-between text-[18px] font-semibold"><span>Total COGS</span><span className="font-mono">{moneyExact(computed.totalCOGS)}</span></div>
              </div>

              <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-[#111827]">Gross Profit</p>
              <div className="mt-3 space-y-2 text-[15px]">
                <div className="flex items-center justify-between"><span>Gross Profit</span><span className={`font-mono ${valueTone(computed.grossProfit)}`}>{moneyExact(computed.grossProfit)}</span></div>
                <div className="flex items-center justify-between"><span>Gross Margin</span><span className={`font-mono ${valueTone(computed.grossProfit)}`}>{pct(computed.grossMargin)}</span></div>
              </div>
            </div>

            <div className="rounded-xl border border-[#ccd1d8] bg-white p-4">
              <p className="text-sm font-semibold uppercase tracking-wide text-[#111827]">Operating Expenses</p>
              <div className="mt-3 space-y-2 text-[15px]">
                {computed.categoryRows.length > 0 ? computed.categoryRows.map((row, idx) => (
                  <div key={`${row.name}-${idx}`} className="flex items-center justify-between">
                    <span>{row.name}</span>
                    <span className="font-mono">{moneyExact(row.amount)}</span>
                  </div>
                )) : (
                  <div className="flex items-center justify-between">
                    <span>Operating Expenses</span>
                    <span className="font-mono">{moneyExact(computed.totalOperatingExpenses)}</span>
                  </div>
                )}
                <div className="mt-1 border-t border-[#e5e7eb] pt-2 flex items-center justify-between text-[18px] font-semibold"><span>Total Operating Expenses</span><span className="font-mono">{moneyExact(computed.totalOperatingExpenses)}</span></div>
              </div>

              <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-[#111827]">Net Profit</p>
              <div className="mt-3 space-y-2 text-[15px]">
                <div className="flex items-center justify-between"><span>Net Profit Before Tax</span><span className={`font-mono ${valueTone(computed.netProfitBeforeTax)}`}>{moneyExact(computed.netProfitBeforeTax)}</span></div>
                <div className="flex items-center justify-between"><span>Income Tax (est. 0%)</span><span className="font-mono">{moneyExact(computed.incomeTax)}</span></div>
                <div className="mt-1 border-t border-[#e5e7eb] pt-2 flex items-center justify-between text-[18px] font-semibold"><span>Net Profit After Tax</span><span className={`font-mono ${valueTone(computed.netProfitAfterTax)}`}>{moneyExact(computed.netProfitAfterTax)}</span></div>
                <div className="flex items-center justify-between"><span>Net Margin</span><span className={`font-mono ${valueTone(computed.netProfitAfterTax)}`}>{pct(computed.netMargin)}</span></div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
