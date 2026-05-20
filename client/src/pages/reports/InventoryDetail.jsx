import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, LoadingSpinner, DataTable, Badge } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { ArrowLeft, Package } from 'lucide-react';

export default function InventoryDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const [prodRes, movRes] = await Promise.all([
          api.get(`/products/${id}`),
          api.get(`/stock-movements`, { params: { product_id: id, limit: 100 } })
        ]);
        setProduct(prodRes.data);
        setMovements(movRes.data.data || []);
      } catch (error) {
        console.error('Failed to fetch product details', error);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [id]);

  if (loading) return <LoadingSpinner size="lg" />;
  if (!product) return <div className="p-8 text-center text-dark-500">Product not found.</div>;

  const movementCols = [
    { header: 'Date', key: 'created_at', render: r => formatDate(r.created_at) },
    { header: 'Type', key: 'type', render: r => (
      <Badge color={r.type === 'in' || r.type === 'purchase' || r.type === 'return' ? 'success' : r.type === 'sale' || r.type === 'out' || r.type === 'damaged' ? 'danger' : 'info'}>
        {r.type?.toUpperCase()}
      </Badge>
    )},
    { header: 'Quantity', key: 'qty', render: r => (
      <span className={`font-bold ${r.qty > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
        {r.qty > 0 ? `+${r.qty}` : r.qty}
      </span>
    )},
    { header: 'Reference', key: 'reference' },
    { header: 'Notes', key: 'notes' }
  ];

  return (
    <div className="space-y-6 animate-fadeIn max-w-[1200px] mx-auto pb-10">
      <div className="flex items-center gap-4 mb-4">
        <button onClick={() => navigate('/reports/inventory')} className="p-2 bg-white border border-dark-200 rounded-xl hover:bg-dark-50 text-dark-500 transition-colors">
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-dark-900">{product.name}</h1>
          <p className="text-sm text-dark-500">SKU: {product.sku} | Category: {product.category?.name || 'N/A'}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="md:col-span-1">
          <div className="flex flex-col items-center justify-center text-center p-4">
            <div className="w-16 h-16 bg-primary-100 text-primary-600 rounded-2xl flex items-center justify-center mb-4">
              <Package size={32} />
            </div>
            <p className="text-sm text-dark-500 uppercase tracking-widest font-bold mb-1">Current Stock</p>
            <p className={`text-4xl font-black ${product.stock_qty <= product.reorder_level ? 'text-rose-600' : 'text-emerald-600'}`}>
              {product.stock_qty}
            </p>
            <p className="text-xs text-dark-400 mt-2">Reorder Level: {product.reorder_level}</p>
          </div>
        </Card>
        
        <Card className="md:col-span-3">
          <h3 className="text-sm font-bold text-dark-800 uppercase tracking-wider border-b border-dark-100 pb-3 mb-4">Financial Overview</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
            <div>
              <p className="text-xs text-dark-500 font-bold mb-1">Cost Price</p>
              <p className="text-xl font-bold text-dark-800">{formatCurrency(product.purchase_price)}</p>
            </div>
            <div>
              <p className="text-xs text-dark-500 font-bold mb-1">Selling Price</p>
              <p className="text-xl font-bold text-primary-600">{formatCurrency(product.selling_price)}</p>
            </div>
            <div>
              <p className="text-xs text-dark-500 font-bold mb-1">Margin</p>
              <p className="text-xl font-bold text-emerald-600">
                {product.purchase_price > 0 ? (((product.selling_price - product.purchase_price) / product.purchase_price) * 100).toFixed(2) : 100}%
              </p>
            </div>
            <div>
              <p className="text-xs text-dark-500 font-bold mb-1">Total Cost Value</p>
              <p className="text-xl font-bold text-dark-800">{formatCurrency(product.stock_qty * product.purchase_price)}</p>
            </div>
            <div>
              <p className="text-xs text-dark-500 font-bold mb-1">Total Retail Value</p>
              <p className="text-xl font-bold text-primary-600">{formatCurrency(product.stock_qty * product.selling_price)}</p>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Stock Movement History" noPad>
        <DataTable columns={movementCols} data={movements} emptyMessage="No stock movements recorded for this product." />
      </Card>
    </div>
  );
}
