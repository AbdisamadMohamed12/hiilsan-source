import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import { PageHeader, Card } from '../../components/ui';
import { formatCurrency } from '../../utils/helpers';
import { Landmark, TrendingUp, TrendingDown, Wallet, BarChart3, RefreshCw } from 'lucide-react';

const AccountCard = ({ title, icon: Icon, color, accounts, total }) => {
  const colorMap = {
    blue: { bg: 'bg-blue-500', light: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-600 dark:text-blue-400', border: 'border-blue-200 dark:border-blue-800' },
    amber: { bg: 'bg-amber-500', light: 'bg-amber-50 dark:bg-amber-900/20', text: 'text-amber-600 dark:text-amber-400', border: 'border-amber-200 dark:border-amber-800' },
    emerald: { bg: 'bg-emerald-500', light: 'bg-emerald-50 dark:bg-emerald-900/20', text: 'text-emerald-600 dark:text-emerald-400', border: 'border-emerald-200 dark:border-emerald-800' },
    violet: { bg: 'bg-violet-500', light: 'bg-violet-50 dark:bg-violet-900/20', text: 'text-violet-600 dark:text-violet-400', border: 'border-violet-200 dark:border-violet-800' },
    rose: { bg: 'bg-rose-500', light: 'bg-rose-50 dark:bg-rose-900/20', text: 'text-rose-600 dark:text-rose-400', border: 'border-rose-200 dark:border-rose-800' },
  };
  const c = colorMap[color] || colorMap.blue;

  return (
    <div className={`rounded-2xl border ${c.border} ${c.light} overflow-hidden transition-all duration-300 hover:shadow-lg`}>
      {/* Header */}
      <div className="p-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl ${c.bg} flex items-center justify-center text-white shadow-lg`}>
            <Icon size={20} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-dark-500 dark:text-dark-400 uppercase tracking-wider">{title}</h3>
            <p className={`text-2xl font-black ${c.text}`}>{formatCurrency(total)}</p>
          </div>
        </div>
      </div>
      
      {/* Account List */}
      <div className="px-5 pb-4 space-y-1">
        {accounts.map(account => (
          <div key={account.id} className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-white/60 dark:hover:bg-dark-800/40 transition-colors group">
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono font-bold text-dark-400 bg-dark-100 dark:bg-dark-700 px-2 py-0.5 rounded-md">{account.code}</span>
              <span className="text-sm font-medium text-dark-700 dark:text-dark-200">{account.name}</span>
            </div>
            <span className={`text-sm font-bold ${parseFloat(account.balance) >= 0 ? 'text-dark-900 dark:text-white' : 'text-rose-500'}`}>
              {formatCurrency(account.balance)}
            </span>
          </div>
        ))}
        {accounts.length === 0 && (
          <p className="text-center text-dark-400 text-sm py-4 italic">No accounts</p>
        )}
      </div>
    </div>
  );
};

export default function ChartOfAccounts() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchSummary = useCallback(async () => {
    try {
      const { data } = await api.get('/accounts/summary');
      setSummary(data);
      setLastUpdated(new Date());
    } catch (e) {
      console.error('Failed to fetch accounts summary');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchSummary();
    // Auto-refresh every 10 seconds
    const interval = setInterval(fetchSummary, 10000);
    return () => clearInterval(interval);
  }, [fetchSummary]);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Chart of Accounts" subtitle="Live financial position overview" />
        <div className="flex items-center justify-center py-20">
          <RefreshCw size={32} className="animate-spin text-primary-500" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Chart of Accounts" subtitle="Live financial position — auto-updates every 10 seconds">
        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="text-xs text-dark-400 flex items-center gap-1">
              <RefreshCw size={12} className="animate-spin" />
              Updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}
        </div>
      </PageHeader>

      {/* Main 3 Cards: Assets, Liabilities, Equity */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <AccountCard
          title="Assets"
          icon={Wallet}
          color="blue"
          accounts={summary?.assets?.accounts || []}
          total={summary?.assets?.total || 0}
        />
        <AccountCard
          title="Liabilities"
          icon={TrendingDown}
          color="amber"
          accounts={summary?.liabilities?.accounts || []}
          total={summary?.liabilities?.total || 0}
        />
        <AccountCard
          title="Equity"
          icon={Landmark}
          color="emerald"
          accounts={summary?.equity?.accounts || []}
          total={summary?.equity?.total || 0}
        />
      </div>

      {/* Income & Expense cards below */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <AccountCard
          title="Income"
          icon={TrendingUp}
          color="violet"
          accounts={summary?.income?.accounts || []}
          total={summary?.income?.total || 0}
        />
        <AccountCard
          title="Expenses"
          icon={BarChart3}
          color="rose"
          accounts={summary?.expense?.accounts || []}
          total={summary?.expense?.total || 0}
        />
      </div>

      {/* Balance Sheet Summary */}
      <Card>
        <div className="p-2">
          <h3 className="text-lg font-bold text-dark-900 dark:text-white mb-4">Balance Sheet Summary</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20">
              <p className="text-xs font-bold text-dark-400 uppercase mb-1">Total Assets</p>
              <p className="text-2xl font-black text-blue-600">{formatCurrency(summary?.assets?.total || 0)}</p>
            </div>
            <div className="text-center p-4 rounded-xl bg-dark-50 dark:bg-dark-800 flex items-center justify-center">
              <span className="text-2xl font-black text-dark-400">=</span>
            </div>
            <div className="text-center p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20">
              <p className="text-xs font-bold text-dark-400 uppercase mb-1">Liabilities + Equity</p>
              <p className="text-2xl font-black text-emerald-600">{formatCurrency((summary?.liabilities?.total || 0) + (summary?.equity?.total || 0))}</p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
