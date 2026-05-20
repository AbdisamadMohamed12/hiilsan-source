import { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { exportToPDF, exportToExcel } from '../../utils/reportExport';
import { ChevronDown, FileSpreadsheet, FileText, Printer, Search } from 'lucide-react';

const money = (v) => {
  const n = Number(v || 0);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
};

const getStockTone = (row) => {
  const qty = Number(row.stock_qty || 0);
  const reorder = Number(row.reorder_level || 0);
  if (qty <= 0) return 'out_of_stock';
  if (qty <= reorder) return 'low_stock';
  return 'normal';
};

export default function InventoryReport() {
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState([]);
  const [activeTab, setActiveTab] = useState('summary');
  const [period, setPeriod] = useState('this_month');
  const [stockFilter, setStockFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;

  useEffect(() => {
    const fetchReport = async () => {
      setLoading(true);
      try {
        const allRows = [];
        let currentPage = 1;
        let totalPages = 1;

        do {
          const res = await api.get('/products', {
            params: { page: currentPage, limit: 500 },
          });
          const rows = res.data?.data || [];
          allRows.push(...rows);
          totalPages = Number(res.data?.pages || 1);
          currentPage += 1;
        } while (currentPage <= totalPages);

        setProducts(allRows);
      } finally {
        setLoading(false);
      }
    };
    fetchReport();
  }, [period]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const bySearch = q
      ? products.filter((row) =>
          row.name?.toLowerCase().includes(q) ||
          row.sku?.toLowerCase().includes(q) ||
          row.category?.name?.toLowerCase().includes(q),
        )
      : products;

    const byStatus = bySearch.filter((row) => {
      if (stockFilter === 'all') return true;
      return getStockTone(row) === stockFilter;
    });

    return byStatus.map((row) => {
      const qty = Number(row.stock_qty || 0);
      const cost = Number(row.purchase_price || 0);
      const sell = Number(row.selling_price || 0);
      const sellForValuation = sell > 0 ? sell : cost;
      const total = qty * cost;
      const totalSell = qty * sellForValuation;
      const margin = cost > 0 && sell > 0 ? ((sell - cost) / cost) * 100 : 0;
      return {
        ...row,
        qty,
        cost,
        sell,
        totalSell,
        total,
        margin,
      };
    });
  }, [products, search, stockFilter]);

  const summary = useMemo(() => {
    const totalProducts = filteredRows.length;
    const totalQty = filteredRows.reduce((sum, r) => sum + r.qty, 0);
    const totalCostValue = filteredRows.reduce((sum, r) => sum + r.total, 0);
    const totalSellValue = filteredRows.reduce((sum, r) => sum + r.totalSell, 0);
    const lowStock = filteredRows.filter((r) => getStockTone(r) === 'low_stock').length;
    const outStock = filteredRows.filter((r) => getStockTone(r) === 'out_of_stock').length;
    const profitPotential = totalSellValue - totalCostValue;
    const profitMargin = totalSellValue > 0 ? (profitPotential / totalSellValue) * 100 : 0;
    return { totalProducts, totalQty, totalCostValue, totalSellValue, lowStock, outStock, profitPotential, profitMargin };
  }, [filteredRows]);

  const compactMoney = (v) => {
    const n = Number(v || 0);
    return money(n);
  };

  const categoryTotals = useMemo(() => {
    const map = new Map();
    filteredRows.forEach((row) => {
      const key = row.category?.name || 'Other';
      map.set(key, (map.get(key) || 0) + Number(row.total || 0));
    });
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filteredRows]);

  const stockDistribution = useMemo(() => {
    const normal = filteredRows.filter((r) => getStockTone(r) === 'normal').length;
    const low = filteredRows.filter((r) => getStockTone(r) === 'low_stock').length;
    const out = filteredRows.filter((r) => getStockTone(r) === 'out_of_stock').length;
    return { normal, low, out };
  }, [filteredRows]);

  const pages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const pagedRows = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredRows.slice(start, start + rowsPerPage);
  }, [filteredRows, page, rowsPerPage]);
  const startIdx = filteredRows.length ? (page - 1) * rowsPerPage + 1 : 0;
  const endIdx = Math.min(page * rowsPerPage, filteredRows.length);

  useEffect(() => {
    setPage(1);
  }, [search, stockFilter, period]);

  const exportColumns = [
    { header: 'Product', key: 'name' },
    { header: 'SKU', key: 'sku' },
    { header: 'Category', key: 'category' },
    { header: 'Qty', key: 'qty' },
    { header: 'Cost', key: 'cost' },
    { header: 'Sell', key: 'sell' },
    { header: 'Margin %', key: 'margin' },
    { header: 'Total Value', key: 'total' },
    { header: 'Status', key: 'status' },
  ];
  const exportRows = filteredRows.map((row) => ({
    name: row.name,
    sku: row.sku || '-',
    category: row.category?.name || '-',
    qty: row.qty,
    cost: money(row.cost),
    sell: row.sell > 0 ? money(row.sell) : 'Manual',
    margin: `${row.margin.toFixed(1)}%`,
    total: money(row.total),
    status: getStockTone(row).replace('_', ' '),
  }));

  const categoryColors = ['#1f5ea8', '#2f6b13', '#b47815', '#8a2f5f', '#4f46b7'];
  const categoryDonutStops = categoryTotals.length
    ? categoryTotals.reduce((acc, row, idx) => {
      const total = Math.max(1, categoryTotals.reduce((s, c) => s + c.value, 0));
      const pct = (row.value / total) * 100;
      const start = acc.pos;
      const end = start + pct;
      acc.parts.push(`${categoryColors[idx % categoryColors.length]} ${start}% ${end}%`);
      return { pos: end, parts: acc.parts };
    }, { pos: 0, parts: [] }).parts
    : ['#dbe3ef 0% 100%'];

  const distTotal = Math.max(1, stockDistribution.normal + stockDistribution.low + stockDistribution.out);
  const statusStops = [
    `#3f7f10 0% ${(stockDistribution.normal / distTotal) * 100}%`,
    `#b97810 ${(stockDistribution.normal / distTotal) * 100}% ${((stockDistribution.normal + stockDistribution.low) / distTotal) * 100}%`,
    `#9b1c1c ${((stockDistribution.normal + stockDistribution.low) / distTotal) * 100}% 100%`,
  ];

  const Donut = ({ stops, size = 168, thickness = 24 }) => {
    const inner = size - (thickness * 2);
    return (
      <div
        className="relative rounded-full"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          background: `conic-gradient(${stops.join(', ')})`,
        }}
      >
        <div
          className="absolute rounded-full bg-[#f3f3f2]"
          style={{
            width: `${inner}px`,
            height: `${inner}px`,
            top: `${thickness}px`,
            left: `${thickness}px`,
          }}
        />
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1140px] rounded-xl border border-[#ccd2d9] bg-[#f3f3f2] p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-semibold leading-tight text-[#111827]">Inventory<br />Report</h1>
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
              <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className="h-10 w-[132px] appearance-none rounded-lg border border-[#bfc4cc] bg-white px-3 pr-8 text-sm text-[#111827]">
                <option value="all">All Status</option>
                <option value="normal">Normal</option>
                <option value="low_stock">Low stock</option>
                <option value="out_of_stock">Out of stock</option>
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#111827]" />
            </div>
            <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><Printer size={14} />Print</button>
            <button type="button" onClick={() => exportToExcel(exportColumns, exportRows, 'inventory_report')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><FileSpreadsheet size={14} />Excel</button>
            <button type="button" onClick={() => exportToPDF('Inventory Report', exportColumns, exportRows, `Period: ${period}`)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#bfc4cc] bg-white px-4 text-sm font-semibold text-[#111827]"><FileText size={14} />PDF</button>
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
          <div className="grid gap-3 md:grid-cols-6">
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Total Products</p><p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{summary.totalProducts}</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Stock Cost Value</p><p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(summary.totalCostValue)}</p><p className="mt-1 text-[12px]">at purchase price</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Selling Value</p><p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(summary.totalSellValue)}</p><p className="mt-1 text-[12px]">at retail price</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Profit Potential</p><p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{compactMoney(summary.profitPotential)}</p><p className="mt-1 text-[12px] text-[#166534]">{summary.profitMargin.toFixed(1)}% margin</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Low Stock Items</p><p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{summary.lowStock}</p><p className="mt-1 text-[12px] text-[#b91c1c]">needs reorder</p></div>
            <div className="rounded-xl border border-[#e2e8f0] bg-white p-4"><p className="text-[12px] uppercase text-[#64748b]">Out of Stock</p><p className="mt-2 text-[34px] font-semibold leading-none text-[#111827]">{summary.outStock}</p><p className="mt-1 text-[12px] text-[#b91c1c]">critical</p></div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="p-1">
              <p className="text-sm font-semibold text-[#111827]">Stock value by category</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                {categoryTotals.slice(0, 5).map((cat, idx) => (
                  <span key={cat.name} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: categoryColors[idx % categoryColors.length] }} />{cat.name}</span>
                ))}
              </div>
              <div className="mt-6 flex min-h-[240px] items-center justify-center">
                <Donut stops={categoryDonutStops} />
              </div>
            </div>

            <div className="p-1">
              <p className="text-sm font-semibold text-[#111827]">Stock status distribution</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#3f7f10]" />Normal</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#b97810]" />Low</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#9b1c1c]" />Out</span>
              </div>
              <div className="mt-6 flex min-h-[240px] items-center justify-center">
                <Donut stops={statusStops} />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ccd1d8] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px]">
              <thead className="bg-[#f4f5f1]">
                <tr>
                  {['Product', 'SKU', 'Category', 'Qty', 'Cost', 'Sell', 'Margin %', 'Total Value', 'Status'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[12px] font-semibold uppercase tracking-wide text-[#111827]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => (
                  <tr key={row.id} className="border-t border-[#eceff3] text-sm leading-none text-[#111827]">
                    <td className="px-3 py-2 font-semibold">{row.name}</td>
                    <td className="px-3 py-2">{row.sku || '-'}</td>
                    <td className="px-3 py-2">{row.category?.name || '-'}</td>
                    <td className="px-3 py-2">{row.qty}</td>
                    <td className="px-3 py-2 font-mono">{money(row.cost)}</td>
                    <td className="px-3 py-2 font-mono">{row.sell > 0 ? money(row.sell) : 'Manual'}</td>
                    <td className="px-3 py-2">{row.margin.toFixed(1)}%</td>
                    <td className="px-3 py-2 font-mono">{money(row.total)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        getStockTone(row) === 'out_of_stock' ? 'bg-[#f2dddd] text-[#9b1c1c]' :
                          getStockTone(row) === 'low_stock' ? 'bg-[#f5e8cf] text-[#a36a10]' :
                            'bg-[#dbeed1] text-[#2f6b13]'
                      }`}>
                        {getStockTone(row) === 'out_of_stock' ? 'Out' : getStockTone(row) === 'low_stock' ? 'Low' : 'Normal'}
                      </span>
                    </td>
                  </tr>
                ))}
                {pagedRows.length === 0 && (
                  <tr><td colSpan={9} className="px-3 py-6 text-center text-sm text-[#6b7280]">No inventory rows found.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e1e4e8] px-3 py-2">
            <p className="text-sm leading-none text-[#111827]">Showing {startIdx}-{endIdx} of {filteredRows.length}</p>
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
