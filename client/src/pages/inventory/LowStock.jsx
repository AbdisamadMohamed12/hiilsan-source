import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, DataTable, Badge, LoadingSpinner, StatCard } from '../../components/ui';
import { AlertTriangle, Package, TrendingDown } from 'lucide-react';
import { formatCurrency } from '../../utils/helpers';

export default function LowStock() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/products?limit=500').then(r => {
      const all = r.data.data || r.data;
      setProducts(all.filter(p => p.stock_qty <= p.reorder_level && p.status === 'active'));
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const outOfStock = products.filter(p => p.stock_qty <= 0);
  const lowStock = products.filter(p => p.stock_qty > 0);

  const columns = [
    { header: 'Product', render: r => (
      <div className="flex items-center gap-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${r.stock_qty <= 0 ? 'bg-gradient-to-br from-rose-500 to-rose-700' : 'bg-gradient-to-br from-amber-500 to-amber-700'}`}>
          <Package size={18} className="text-white" />
        </div>
        <div>
          <p className="font-semibold dark:text-white">{r.name}</p>
          <p className="text-xs text-dark-400">{r.sku || 'No SKU'}</p>
        </div>
      </div>
    )},
    { header: 'Category', render: r => r.category?.name || '-' },
    { header: 'Current Qty', render: r => (
      <span className={`text-lg font-bold ${r.stock_qty <= 0 ? 'text-rose-500' : 'text-amber-500'}`}>{r.stock_qty}</span>
    )},
    { header: 'Reorder Level', render: r => <span className="text-dark-500">{r.reorder_level}</span> },
    { header: 'Deficit', render: r => {
      const deficit = r.reorder_level - r.stock_qty;
      return <span className="font-semibold text-rose-500">-{deficit}</span>;
    }},
    { header: 'Cost', render: r => formatCurrency(r.purchase_price) },
    { header: 'Status', render: r => r.stock_qty <= 0 ? <Badge color="danger">Out of Stock</Badge> : <Badge color="warning">Low Stock</Badge> },
  ];

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Low Stock Alerts" subtitle="Products that need restocking" />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Alerts" value={products.length} icon={AlertTriangle} color="warning" />
        <StatCard title="Out of Stock" value={outOfStock.length} icon={TrendingDown} color="danger" />
        <StatCard title="Low Stock" value={lowStock.length} icon={Package} color="warning" />
      </div>

      <Card noPad>
        <DataTable columns={columns} data={products} loading={loading} emptyMessage="All products are well stocked! 🎉" />
      </Card>
    </div>
  );
}
