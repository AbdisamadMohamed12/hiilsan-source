import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { Search, Eye, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Returns() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [search, setSearch] = useState('');
  const [viewReturn, setViewReturn] = useState(null);

  const fetchReturns = async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15, search };
      const { data } = await api.get('/returns', { params });
      setRows(data.data || data);
      setMeta({ total: data.total || 0, pages: data.pages || 1, page: data.page || page });
    } catch (e) {
      toast.error('Failed to load returns');
    }
    setLoading(false);
  };

  useEffect(() => { fetchReturns(); }, [page, search]);

  const columns = [
    { header: 'Return #', render: r => <span className="font-mono font-medium text-primary-600">{r.return_no}</span> },
    { header: 'Date', render: r => formatDate(r.return_date) },
    { header: 'Customer', render: r => r.customer?.name || 'Walk-in' },
    { header: 'Total', render: r => <span className="font-semibold">{formatCurrency(r.total)}</span> },
    { header: 'Status', render: r => <span className="px-2 py-0.5 rounded-full text-xs font-semibold">{r.status}</span> },
    { header: 'Actions', render: r => (
      <div className="flex items-center gap-1">
        <button onClick={() => setViewReturn(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Eye size={15} /></button>
      </div>
    )},
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Sales Returns" subtitle="Manage returned stock and customer credits">
        <div>
          <Button onClick={() => navigate('/sales-return/new')} icon={RotateCcw}>New Sales Return</Button>
        </div>
      </PageHeader>

      <Card>
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search returns..." className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent focus:border-primary-500 outline-none dark:text-white" />
          </div>
        </div>
      </Card>

      <Card noPad>
        <DataTable columns={columns} data={rows} loading={loading} />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>

      <Modal isOpen={!!viewReturn} onClose={() => setViewReturn(null)} title={`Return ${viewReturn?.return_no}`} size="lg">
        {viewReturn && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><span className="text-dark-400 block">Date</span><span className="font-medium">{formatDate(viewReturn.return_date)}</span></div>
              <div><span className="text-dark-400 block">Customer</span><span className="font-medium">{viewReturn.customer?.name || 'Walk-in'}</span></div>
            </div>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-dark-200 dark:border-dark-700"><th className="text-left py-2 text-xs text-dark-500">Product</th><th className="text-right py-2 text-xs text-dark-500">Qty</th><th className="text-right py-2 text-xs text-dark-500">Total</th></tr></thead>
              <tbody>{(viewReturn.items || []).map(item => (
                <tr key={item.id} className="border-b border-dark-100 dark:border-dark-700/50"><td className="py-2">{item.product_name}</td><td className="text-right">{item.qty}</td><td className="text-right font-medium">{formatCurrency(item.total)}</td></tr>
              ))}</tbody>
            </table>
            <div className="text-right text-lg font-bold">Total: {formatCurrency(viewReturn.total)}</div>
          </div>
        )}
      </Modal>
    </div>
  );
}
