import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, DataTable, Pagination, Badge, Input, Select, LoadingSpinner } from '../../components/ui';
import { History, TrendingUp, TrendingDown } from 'lucide-react';
import { formatDate } from '../../utils/helpers';

export default function MovementHistory() {
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [filters, setFilters] = useState({ type: '', start: '', end: '' });

  const fetch = async () => {
    setLoading(true);
    try {
      const params = { page, limit: 20 };
      if (filters.type) params.type = filters.type;
      if (filters.start && filters.end) { params.start = filters.start; params.end = filters.end; }
      const { data } = await api.get('/stock-movements', { params });
      setMovements(data.data); setMeta({ total: data.total, pages: data.pages, page: data.page });
    } catch (e) {}
    setLoading(false);
  };
  useEffect(() => { fetch(); }, [page, filters]);

  const typeColors = {
    purchase: 'success', sale: 'danger', sale_return: 'info', purchase_return: 'warning',
    transfer_in: 'success', transfer_out: 'warning', damaged: 'danger', adjustment: 'info',
    opening: 'primary', internal_use: 'warning', free_sample: 'info', theft: 'danger',
  };

  const columns = [
    { header: 'Date', render: r => <span className="text-sm">{formatDate(r.date)}</span> },
    { header: 'Product', render: r => (
      <div><p className="font-medium dark:text-white">{r.product?.name || 'Unknown'}</p><p className="text-xs text-dark-400">{r.product?.sku}</p></div>
    )},
    { header: 'Type', render: r => <Badge color={typeColors[r.type] || 'default'}>{r.type?.replace(/_/g, ' ')}</Badge> },
    { header: 'In', render: r => r.qty_in > 0 ? <span className="font-semibold text-emerald-500 flex items-center gap-1"><TrendingUp size={14} />+{r.qty_in}</span> : <span className="text-dark-400">-</span> },
    { header: 'Out', render: r => r.qty_out > 0 ? <span className="font-semibold text-rose-500 flex items-center gap-1"><TrendingDown size={14} />-{r.qty_out}</span> : <span className="text-dark-400">-</span> },
    { header: 'Balance', render: r => <span className="font-bold text-primary-600 dark:text-primary-400">{r.balance}</span> },
    { header: 'Reference', render: r => <span className="text-xs font-mono text-dark-500">{r.reference || '-'}</span> },
    { header: 'User', render: r => r.user?.name || '-' },
    { header: 'Notes', render: r => <span className="text-xs text-dark-400 truncate max-w-[150px] block">{r.notes || '-'}</span> },
  ];

  const typeOptions = [
    { value: '', label: 'All Types' }, { value: 'purchase', label: 'Purchase' }, { value: 'sale', label: 'Sale' },
    { value: 'sale_return', label: 'Sale Return' }, { value: 'purchase_return', label: 'Purchase Return' },
    { value: 'adjustment', label: 'Adjustment' }, { value: 'transfer_in', label: 'Transfer In' },
    { value: 'transfer_out', label: 'Transfer Out' }, { value: 'damaged', label: 'Damaged' },
    { value: 'opening', label: 'Opening' }, { value: 'theft', label: 'Theft' },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Stock Movement History" subtitle={`${meta.total || 0} movements`} />
      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <Select label="Type" className="w-40" value={filters.type} onChange={e => { setFilters(f => ({ ...f, type: e.target.value })); setPage(1); }} options={typeOptions} />
          <Input label="Start Date" type="date" value={filters.start} onChange={e => setFilters(f => ({ ...f, start: e.target.value }))} />
          <Input label="End Date" type="date" value={filters.end} onChange={e => setFilters(f => ({ ...f, end: e.target.value }))} />
        </div>
      </Card>
      <Card noPad>
        <DataTable columns={columns} data={movements} loading={loading} emptyMessage="No movements found" />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>
    </div>
  );
}
