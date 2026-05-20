import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, DataTable, LoadingSpinner } from '../../components/ui';
import { formatCurrency } from '../../utils/helpers';
import { FileText } from 'lucide-react';

export default function FinancialStatements() {
  const [pl, setPl] = useState(null);
  const [bs, setBs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('pl');

  useEffect(() => {
    setLoading(true);
    Promise.all([api.get('/financial/profit-loss'), api.get('/financial/balance-sheet')])
      .then(([rPl, rBs]) => { setPl(rPl.data); setBs(rBs.data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Financial Statements" subtitle="Profit & Loss and Balance Sheet" />
      <div className="flex border-b border-dark-200 dark:border-dark-700">
        <button onClick={() => setTab('pl')} className={`py-3 px-6 text-sm font-semibold transition-colors ${tab==='pl' ? 'text-primary-600 border-b-2 border-primary-600 dark:text-primary-400 dark:border-primary-400' : 'text-dark-500 hover:text-dark-800 dark:hover:text-dark-200'}`}>Profit & Loss</button>
        <button onClick={() => setTab('bs')} className={`py-3 px-6 text-sm font-semibold transition-colors ${tab==='bs' ? 'text-primary-600 border-b-2 border-primary-600 dark:text-primary-400 dark:border-primary-400' : 'text-dark-500 hover:text-dark-800 dark:hover:text-dark-200'}`}>Balance Sheet</button>
      </div>

      {tab === 'pl' && pl && (
        <Card className="max-w-3xl mx-auto shadow-xl">
          <div className="text-center py-4 border-b border-dark-200 dark:border-dark-700">
            <h2 className="text-xl font-bold dark:text-white uppercase">Profit & Loss Statement</h2>
          </div>
          <div className="p-6 space-y-6">
            <div className="space-y-2">
              <h3 className="font-bold text-dark-900 dark:text-white mb-3">Revenue</h3>
              <div className="flex justify-between text-sm py-1"><span className="text-dark-600 dark:text-dark-300">Sales Revenue</span><span>{formatCurrency(pl.totalRevenue)}</span></div>
              <div className="flex justify-between font-bold pt-2 border-t border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white"><span>Total Revenue</span><span>{formatCurrency(pl.totalRevenue)}</span></div>
            </div>
            <div className="space-y-2">
              <h3 className="font-bold text-dark-900 dark:text-white mb-3">Cost of Goods Sold</h3>
              <div className="flex justify-between text-sm py-1"><span className="text-dark-600 dark:text-dark-300">Total COGS</span><span>{formatCurrency(pl.totalCOGS)}</span></div>
              <div className="flex justify-between font-bold pt-2 border-t border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white"><span>Total COGS</span><span>({formatCurrency(pl.totalCOGS)})</span></div>
            </div>
            <div className="flex justify-between font-bold text-lg pt-4 pb-4 border-y border-dark-200 dark:border-dark-700 text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/10 px-4 -mx-4">
              <span>Gross Profit</span><span>{formatCurrency(pl.grossProfit)}</span>
            </div>
            <div className="space-y-2">
              <h3 className="font-bold text-dark-900 dark:text-white mb-3">Expenses</h3>
              <div className="flex justify-between text-sm py-1"><span className="text-dark-600 dark:text-dark-300">Total Operating Expenses</span><span>{formatCurrency(pl.totalExpenses)}</span></div>
              <div className="flex justify-between font-bold pt-2 border-t border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white"><span>Total Expenses</span><span>({formatCurrency(pl.totalExpenses)})</span></div>
            </div>
            <div className={`flex justify-between font-bold text-xl pt-4 pb-4 border-t-4 ${pl.netProfit >= 0 ? 'border-emerald-500 text-emerald-600' : 'border-rose-500 text-rose-600'} ${pl.netProfit >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/10' : 'bg-rose-50 dark:bg-rose-900/10'} px-4 -mx-4 rounded-b-xl`}>
              <span>Net Profit (Loss)</span><span>{formatCurrency(pl.netProfit)}</span>
            </div>
          </div>
        </Card>
      )}

      {tab === 'bs' && bs && (
        <Card className="max-w-3xl mx-auto shadow-xl">
          <div className="text-center py-4 border-b border-dark-200 dark:border-dark-700">
            <h2 className="text-xl font-bold dark:text-white uppercase">Balance Sheet</h2>
          </div>
          <div className="p-6 space-y-6">
            <div className="space-y-2">
              <h3 className="font-bold text-indigo-600 dark:text-indigo-400 mb-3 text-lg border-b border-indigo-200 dark:border-indigo-800 pb-2">Assets</h3>
              {bs.assets.map(a => <div key={a.id} className="flex justify-between text-sm py-1 pl-4"><span className="text-dark-600 dark:text-dark-300">{a.name}</span><span>{formatCurrency(a.balance)}</span></div>)}
              <div className="flex justify-between font-bold pt-2 border-t border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white"><span>Total Assets</span><span>{formatCurrency(bs.totalAssets)}</span></div>
            </div>
            <div className="space-y-2 pt-4">
              <h3 className="font-bold text-rose-600 dark:text-rose-400 mb-3 text-lg border-b border-rose-200 dark:border-rose-800 pb-2">Liabilities</h3>
              {bs.liabilities.map(a => <div key={a.id} className="flex justify-between text-sm py-1 pl-4"><span className="text-dark-600 dark:text-dark-300">{a.name}</span><span>{formatCurrency(a.balance)}</span></div>)}
              <div className="flex justify-between font-bold pt-2 border-t border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white"><span>Total Liabilities</span><span>{formatCurrency(bs.totalLiabilities)}</span></div>
            </div>
            <div className="space-y-2 pt-4">
              <h3 className="font-bold text-amber-600 dark:text-amber-400 mb-3 text-lg border-b border-amber-200 dark:border-amber-800 pb-2">Equity</h3>
              {bs.equity.map(a => <div key={a.id} className="flex justify-between text-sm py-1 pl-4"><span className="text-dark-600 dark:text-dark-300">{a.name}</span><span>{formatCurrency(a.balance)}</span></div>)}
              <div className="flex justify-between font-bold pt-2 border-t border-dark-200 dark:border-dark-700 text-dark-900 dark:text-white"><span>Total Equity</span><span>{formatCurrency(bs.totalEquity)}</span></div>
            </div>
            <div className="flex justify-between font-bold text-lg pt-4 pb-4 bg-dark-50 dark:bg-dark-900/30 px-4 -mx-4 border-t-2 border-dark-300 dark:border-dark-600 rounded-b-xl text-dark-900 dark:text-white">
              <span>Total Liabilities & Equity</span><span>{formatCurrency(bs.totalLiabilities + bs.totalEquity)}</span>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
