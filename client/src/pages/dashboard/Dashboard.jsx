import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Eye,
  Plus,
  Search,
  Settings,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react';
import api from '../../services/api';
import { formatCurrency } from '../../utils/helpers';
import { LoadingSpinner } from '../../components/ui';

const toNum = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const shortMoney = (value) => {
  const amount = toNum(value);
  return formatCurrency(amount);
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/dashboard')
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};
  const recentSales = Array.isArray(data?.recent?.sales) ? data.recent.sales : [];

  const totalProducts = toNum(kpis.totalProducts);
  const lowStock = toNum(kpis.lowStockProducts);
  const outOfStock = toNum(kpis.outOfStockProducts);
  const normalStock = Math.max(0, totalProducts - lowStock - outOfStock);
  const stockTotal = Math.max(0, totalProducts);
  const normalPct = stockTotal > 0 ? (normalStock / stockTotal) * 100 : 0;
  const lowPct = stockTotal > 0 ? (lowStock / stockTotal) * 100 : 0;
  const outPct = stockTotal > 0 ? (outOfStock / stockTotal) * 100 : 0;
  const c1 = normalPct;
  const c2 = normalPct + lowPct;
  const c3 = normalPct + lowPct + outPct;
  const donutBg = stockTotal > 0
    ? `conic-gradient(#3f7f1e 0% ${c1}%, #b56a00 ${c1}% ${c2}%, #8b1f1f ${c2}% ${c3}%, #e2e8f0 ${c3}% 100%)`
    : 'conic-gradient(#e2e8f0 0% 100%)';

  const sales = Array.isArray(charts.monthlySales) ? charts.monthlySales : [];
  const expenses = Array.isArray(charts.monthlyExpenses) ? charts.monthlyExpenses : [];
  const start = Math.max(0, sales.length - 6);
  const sliced = sales.slice(start).map((item, idx) => ({
    month: String(item.month || '').slice(0, 3),
    revenue: toNum(item.amount),
    expense: toNum(expenses[start + idx]?.amount),
  }));
  const maxValue = Math.max(1, ...sliced.map((x) => Math.max(x.revenue, x.expense)));
  const monthly = sliced.map((x) => ({
    ...x,
    revenueHeight: Math.max(12, Math.round((x.revenue / maxValue) * 100)),
    expenseHeight: Math.max(10, Math.round((x.expense / maxValue) * 100)),
  }));

  const dashboardDate = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const todaySales = toNum(kpis.todaySales || 0);
  const yesterdaySales = toNum(kpis.yesterdaySales || 0);
  const todayDelta = todaySales - yesterdaySales;
  const todayDeltaPct = yesterdaySales > 0
    ? (todayDelta / yesterdaySales) * 100
    : todaySales > 0
      ? 100
      : 0;
  const trendUp = todayDelta >= 0;
  const trendText = `${trendUp ? '+' : ''}${todayDeltaPct.toFixed(1)}% vs yesterday`;

  const cards = [
    {
      title: "Today's sales",
      value: formatCurrency(kpis.todaySales || 0),
      note: `${kpis.todaySalesCount || 0} invoices`,
      trend: trendText,
      trendUp,
    },
    { title: 'Total revenue', value: formatCurrency(kpis.totalSales || 0), note: 'Sales total' },
    { title: 'Expenses', value: formatCurrency(kpis.totalExpenses || 0), note: 'Operating costs' },
    { title: 'Net profit', value: formatCurrency(kpis.netProfit || 0), note: 'After expenses' },
    { title: 'Total products', value: String(totalProducts), note: `${lowStock} low stock` },
    { title: 'Bank balance', value: formatCurrency(kpis.bankBalance || 0), note: 'All banks' },
    { title: 'Accounts payable', value: formatCurrency(kpis.accountsPayable || 0), note: 'Supplier dues' },
    { title: 'Outstanding AR', value: shortMoney(kpis.accountsReceivable || 0), note: 'Unpaid balance' },
  ];

  if (loading) return <LoadingSpinner size="lg" />;
  if (!data) return <p className="py-10 text-center text-[#64748b]">Failed to load dashboard</p>;

  return (
    <div className="rounded-2xl border border-[#d8dee6] bg-white">
      <div className="flex items-center justify-between border-b border-[#e5e7eb] px-4 py-3">
        <h1 className="text-xl font-bold text-[#0f172a]">Dashboard</h1>
        <div className="flex items-center gap-2">
          <p className="mr-1 text-sm font-medium text-[#334155]">{dashboardDate}</p>
          <button type="button" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d8dee6] text-[#475569] hover:bg-[#f8fafc]">
            <Search size={15} />
          </button>
          <button type="button" onClick={() => navigate('/notifications')} className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d8dee6] text-[#475569] hover:bg-[#f8fafc]">
            <Bell size={15} />
          </button>
          <button type="button" onClick={() => navigate('/settings')} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d8dee6] text-[#475569] hover:bg-[#f8fafc]">
            <Settings size={15} />
          </button>
        </div>
      </div>

      <div className="space-y-3 p-4">
        {(lowStock > 0 || outOfStock > 0) && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
            {lowStock > 0 ? `${lowStock} products are below reorder level` : ''}
            {lowStock > 0 && outOfStock > 0 ? ' | ' : ''}
            {outOfStock > 0 ? `${outOfStock} products are out of stock` : ''}
            {' - '}
            <button type="button" onClick={() => navigate('/low-stock')} className="font-bold underline">
              view low stock
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/pos')}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            <Plus size={14} />
            <ShoppingCart size={14} />
            Add Sale
          </button>
          <button
            type="button"
            onClick={() => navigate('/purchases/new')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#d8dee6] bg-white px-3 py-2 text-sm font-semibold text-[#0f172a] transition hover:bg-[#f8fafc]"
          >
            <Plus size={14} />
            <Truck size={14} />
            Create Purchase
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          {cards.map((card) => (
            <div key={card.title} className="rounded-xl border border-[#e5e7eb] bg-[#fafaf9] p-3">
              <p className="text-xs font-semibold text-[#334155]">{card.title}</p>
              <p className="mt-1 text-4xl font-bold text-[#0f172a]">{card.value}</p>
              <p className="mt-1 text-xs text-[#64748b]">{card.note}</p>
              {card.trend && (
                <p className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${card.trendUp ? 'text-emerald-700' : 'text-red-700'}`}>
                  {card.trendUp ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  {card.trend}
                </p>
              )}
            </div>
          ))}
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-[#d8dee6] bg-white p-3">
            <p className="text-sm font-semibold text-[#0f172a]">Monthly revenue vs expenses</p>
            <div className="mt-3 flex h-56 items-end justify-between gap-3">
              {monthly.map((item) => (
                <div key={item.month} className="flex flex-col items-center gap-1">
                  <div className="flex h-44 items-end gap-1">
                    <div className="w-4 rounded-t bg-[#2563eb]" style={{ height: `${item.revenueHeight}%` }} />
                    <div className="w-4 rounded-t bg-[#991b1b]" style={{ height: `${item.expenseHeight}%` }} />
                  </div>
                  <span className="text-xs text-[#64748b]">{item.month}</span>
                </div>
              ))}
              {monthly.length === 0 && <p className="text-sm text-[#64748b]">No monthly data</p>}
            </div>
          </div>

          <div className="rounded-xl border border-[#d8dee6] bg-white p-3">
            <p className="text-sm font-semibold text-[#0f172a]">Stock status breakdown</p>
            <div className="mt-3 rounded-xl border border-[#d8dee6] bg-white p-3">
              <div className="flex items-center gap-4">
                <div className="relative h-24 w-24 shrink-0">
                  <div className="h-24 w-24 rounded-full" style={{ background: donutBg }} />
                  <div className="absolute inset-[14px] flex flex-col items-center justify-center rounded-full bg-white text-center">
                    <p className="text-xl font-bold leading-none text-[#0f172a]">{stockTotal}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-[#475569]">products</p>
                  </div>
                </div>
                <div className="flex-1 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[#0f172a]">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#3f7f1e]" />
                      Normal
                    </span>
                    <span className="font-semibold text-[#0f172a]">{normalStock}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[#0f172a]">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#b56a00]" />
                      Low stock
                    </span>
                    <span className="font-semibold text-[#b56a00]">{lowStock}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[#0f172a]">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#8b1f1f]" />
                      Out of stock
                    </span>
                    <span className="font-semibold text-[#8b1f1f]">{outOfStock}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#d8dee6]">
          <div className="flex items-center justify-between border-b border-[#e5e7eb] bg-[#fcfdff] px-3 py-2">
            <p className="text-sm font-semibold text-[#0f172a]">Recent sales</p>
            <button type="button" onClick={() => navigate('/sales')} className="inline-flex items-center gap-1 rounded-lg border border-[#d8dee6] bg-white px-3 py-1.5 text-sm font-semibold text-[#0f172a] hover:bg-[#f8fafc]">
              <Eye size={14} /> View all
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left">
              <thead className="bg-[#f8fafc]">
                <tr>
                  <th className="px-3 py-2 text-xs font-bold uppercase text-[#64748b]">Invoice</th>
                  <th className="px-3 py-2 text-xs font-bold uppercase text-[#64748b]">Customer</th>
                  <th className="px-3 py-2 text-xs font-bold uppercase text-[#64748b]">Date</th>
                  <th className="px-3 py-2 text-xs font-bold uppercase text-[#64748b]">Total</th>
                  <th className="px-3 py-2 text-xs font-bold uppercase text-[#64748b]">Paid</th>
                  <th className="px-3 py-2 text-xs font-bold uppercase text-[#64748b]">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f7]">
                {recentSales.slice(0, 6).map((sale) => (
                  <tr key={sale.id} className="hover:bg-[#f8fafc]">
                    <td className="px-3 py-2 font-semibold text-[#0f172a]">{sale.invoice_no}</td>
                    <td className="px-3 py-2 text-[#0f172a]">{sale.customer?.name || 'Walk-in'}</td>
                    <td className="px-3 py-2 text-[#334155]">{sale.sale_date}</td>
                    <td className="px-3 py-2 font-semibold text-[#0f172a]">{formatCurrency(sale.total)}</td>
                    <td className="px-3 py-2 font-semibold text-[#0f172a]">{formatCurrency(sale.paid || 0)}</td>
                    <td className="px-3 py-2">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">{sale.payment_status}</span>
                    </td>
                  </tr>
                ))}
                {recentSales.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-sm text-[#64748b]">No recent sales</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
