import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { Button, Modal, Input, Select, Badge, LoadingSpinner } from '../../components/ui';
import { exportToCSV, formatCurrency } from '../../utils/helpers';
import { Download, Edit, Plus, Search, Trash2, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';

const defaultForm = {
  name: '',
  sku: '',
  barcode: '',
  category_id: '',
  brand_id: '',
  purchase_price: '',
  selling_price: '',
  stock_qty: '',
  reorder_level: '10',
  unit: 'pcs',
  is_taxable: 'true',
  tax_id: '',
  expiry_date: '',
  description: '',
};

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const getRowStatus = (product) => {
  const stock = toNumber(product.stock_qty);
  const reorder = toNumber(product.reorder_level, 5);
  if (stock <= 0) return 'out';
  if (stock <= reorder) return 'low';
  return 'normal';
};

const statusBadge = {
  normal: { label: 'Normal', color: 'success' },
  low: { label: 'Low', color: 'warning' },
  out: { label: 'Out', color: 'danger' },
};

export default function Products() {
  const [searchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [taxes, setTaxes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, pages: 1, page: 1 });
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [filters, setFilters] = useState({ category_id: '', low_stock: '' });
  const [stockStatus, setStockStatus] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef(null);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15, search, ...filters };
      Object.keys(params).forEach((key) => !params[key] && delete params[key]);
      const { data } = await api.get('/products', { params });
      setProducts(data.data || []);
      setMeta({
        total: data.total || 0,
        pages: data.pages || 1,
        page: data.page || 1,
      });
    } catch (error) {
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/categories?limit=100').then((res) => setCategories(res.data.data || []));
    api.get('/brands?limit=100').then((res) => setBrands(res.data.data || []));
    api.get('/taxes?status=active').then((res) => setTaxes(res.data.data || [])).catch(() => setTaxes([]));
  }, []);

  useEffect(() => {
    const querySearch = searchParams.get('search') || '';
    setSearch(querySearch);
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    fetchProducts();
  }, [page, search, filters]);

  const filteredProducts = useMemo(() => {
    if (stockStatus === 'all') return products;
    return products.filter((product) => getRowStatus(product) === stockStatus);
  }, [products, stockStatus]);

  const summary = useMemo(() => {
    const stockValue = products.reduce((sum, product) => (
      sum + (toNumber(product.purchase_price) * toNumber(product.stock_qty))
    ), 0);
    const lowStock = products.filter((product) => getRowStatus(product) === 'low').length;
    const outStock = products.filter((product) => getRowStatus(product) === 'out').length;
    return { stockValue, lowStock, outStock };
  }, [products]);

  const pageStart = meta.total ? ((meta.page - 1) * 15) + 1 : 0;
  const pageEnd = meta.total ? Math.min(meta.page * 15, meta.total) : 0;

  const handleSubmit = async (event) => {
    event.preventDefault();
    try {
      if (editing) {
        await api.put(`/products/${editing.id}`, form);
        toast.success('Product updated');
      } else {
        await api.post('/products', form);
        toast.success('Product created');
      }
      setShowModal(false);
      setEditing(null);
      setForm(defaultForm);
      fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Server error');
    }
  };

  const handleEdit = (product) => {
    setEditing(product);
    setForm({
      name: product.name || '',
      sku: product.sku || '',
      barcode: product.barcode || '',
      category_id: product.category_id || '',
      brand_id: product.brand_id || '',
      purchase_price: product.purchase_price ?? '',
      selling_price: product.selling_price ?? '',
      stock_qty: product.stock_qty ?? '',
      reorder_level: product.reorder_level ?? '10',
      unit: product.unit || 'pcs',
      is_taxable: product.is_taxable === false ? 'false' : 'true',
      tax_id: product.tax_id || '',
      expiry_date: product.expiry_date || '',
      description: product.description || '',
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    try {
      await api.delete(`/products/${id}`);
      toast.success('Product deleted');
      fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete product');
    }
  };

  const handleNew = () => {
    setEditing(null);
    setForm(defaultForm);
    setShowModal(true);
  };

  const exportCurrentView = () => {
    if (!filteredProducts.length) {
      toast.error('No products to export');
      return;
    }

    const rows = filteredProducts.map((product) => {
      const status = getRowStatus(product);
      const cost = toNumber(product.purchase_price);
      const sell = toNumber(product.selling_price);
      const margin = cost > 0 && sell > 0 ? ((sell - cost) / cost) * 100 : 0;

      return {
        Product: product.name,
        SKU: product.sku,
        Category: product.category?.name || '-',
        Qty: product.stock_qty,
        Cost: cost.toFixed(2),
        Sell: sell > 0 ? sell.toFixed(2) : 'Manual',
        Margin: `${Math.max(0, margin).toFixed(1)}%`,
        Status: statusBadge[status].label,
      };
    });

    exportToCSV(rows, `products-page-${meta.page}`);
    toast.success('Exported');
  };

  const openImportPicker = () => {
    importInputRef.current?.click();
  };

  const handleImportProducts = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      if (!rows.length) {
        toast.error('No rows found in uploaded file');
        return;
      }

      const { data } = await api.post('/products/import', { rows });
      toast.success(`Imported ${data.created || 0} products`);
      if (data.skipped > 0) {
        toast(`${data.skipped} rows skipped (see server validation)`, { icon: '⚠️' });
      }
      fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to import products');
    } finally {
      setImporting(false);
    }
  };

  const renderPager = () => {
    if (!meta.pages || meta.pages <= 1) return null;

    const pages = [];
    const start = Math.max(1, meta.page - 2);
    const end = Math.min(meta.pages, start + 4);
    for (let p = start; p <= end; p += 1) pages.push(p);

    return (
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setPage((prev) => Math.max(1, prev - 1))}
          disabled={meta.page <= 1}
          className="h-8 min-w-8 rounded-lg border border-[#d7dde5] bg-white px-2 text-xs font-semibold text-[#64748b] disabled:opacity-45"
        >
          &lt;
        </button>
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPage(p)}
            className={`h-8 min-w-8 rounded-lg border px-2 text-xs font-semibold ${
              p === meta.page
                ? 'border-[#10b981] bg-[#ecfdf5] text-[#047857]'
                : 'border-[#d7dde5] bg-white text-[#64748b]'
            }`}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPage((prev) => Math.min(meta.pages, prev + 1))}
          disabled={meta.page >= meta.pages}
          className="h-8 min-w-8 rounded-lg border border-[#d7dde5] bg-white px-2 text-xs font-semibold text-[#64748b] disabled:opacity-45"
        >
          &gt;
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#d8dee6] bg-white p-4">
      <input
        ref={importInputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        className="hidden"
        onChange={handleImportProducts}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#0f172a]">Products</h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" icon={Upload} onClick={openImportPicker} loading={importing}>Import Products</Button>
          <Button variant="outline" icon={Download} onClick={exportCurrentView}>Export</Button>
          <Button icon={Plus} onClick={handleNew}>Add product</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Total products</p>
          <p className="mt-1 text-3xl font-bold text-[#0f172a]">{meta.total || 0}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Stock value</p>
          <p className="mt-1 text-3xl font-bold text-[#0f172a]">{formatCurrency(summary.stockValue)}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Low stock</p>
          <p className="mt-1 text-3xl font-bold text-[#a16207]">{summary.lowStock}</p>
        </div>
        <div className="rounded-xl border border-[#e2e8f0] bg-[#fafaf9] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">Out of stock</p>
          <p className="mt-1 text-3xl font-bold text-[#b91c1c]">{summary.outStock}</p>
        </div>
      </div>

      <div className="grid gap-2 md:grid-cols-[46px_1fr_1fr]">
        <button type="button" className="flex h-10 items-center justify-center rounded-xl border border-[#d7dde5] bg-white text-[#64748b]">
          <Search size={16} />
        </button>
        <select
          value={filters.category_id}
          onChange={(event) => { setFilters((prev) => ({ ...prev, category_id: event.target.value })); setPage(1); }}
          className="h-10 rounded-xl border border-[#d7dde5] bg-white px-3 text-sm text-[#0f172a] outline-none"
        >
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
        <select
          value={stockStatus}
          onChange={(event) => setStockStatus(event.target.value)}
          className="h-10 rounded-xl border border-[#d7dde5] bg-white px-3 text-sm text-[#0f172a] outline-none"
        >
          <option value="all">All status</option>
          <option value="normal">Normal</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </select>
      </div>

      <div className="relative">
        <input
          type="text"
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }}
          placeholder="Search by product name, SKU, barcode..."
          className="h-10 w-full rounded-xl border border-[#d7dde5] bg-white pl-10 pr-3 text-sm outline-none"
        />
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94a3b8]" />
      </div>

      <div className="overflow-hidden rounded-xl border border-[#dde3ea]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead className="bg-[#f8fafc]">
              <tr>
                {['Product', 'SKU', 'Category', 'Qty', 'Cost', 'Sell', 'Margin', 'Status', 'Actions'].map((head) => (
                  <th key={head} className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#64748b]">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f7] bg-white">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10"><LoadingSpinner size="md" /></td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-[#64748b]">No products found</td>
                </tr>
              ) : filteredProducts.map((product) => {
                const cost = toNumber(product.purchase_price);
                const sell = toNumber(product.selling_price);
                const marginValue = cost > 0 && sell > 0 ? ((sell - cost) / cost) * 100 : 0;
                const marginSafe = Math.max(0, marginValue);
                const stockState = getRowStatus(product);

                return (
                  <tr key={product.id} className="hover:bg-[#f8fafc]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0f172a]">{product.name}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#64748b]">{product.sku || '-'}</td>
                    <td className="px-4 py-3 font-medium text-[#0f172a]">{product.category?.name || '-'}</td>
                    <td className={`px-4 py-3 font-semibold ${stockState !== 'normal' ? 'text-[#b91c1c]' : 'text-[#0f172a]'}`}>{product.stock_qty}</td>
                    <td className="px-4 py-3 font-semibold text-[#0f172a]">{formatCurrency(cost)}</td>
                    <td className="px-4 py-3 font-semibold text-[#0f172a]">{sell > 0 ? formatCurrency(sell) : <span className="italic text-[#94a3b8]">Manual</span>}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#ecfdf5] px-2 py-1 text-xs font-bold text-[#166534]">
                        {marginSafe.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge color={statusBadge[stockState].color}>{statusBadge[stockState].label}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(product)}
                          className="rounded-md border border-[#d7dde5] p-1.5 text-[#0f766e] hover:bg-[#ecfeff]"
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(product.id)}
                          className="rounded-md border border-[#fecaca] p-1.5 text-[#e11d48] hover:bg-[#fff1f2]"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] bg-[#fcfdff] px-4 py-3">
          <p className="text-sm text-[#475569]">Showing {pageStart} to {pageEnd} of {meta.total} products</p>
          {renderPager()}
        </div>
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Edit Product' : 'Add Product'}
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="productForm">{editing ? 'Update' : 'Create'}</Button>
          </>
        )}
      >
        <form id="productForm" onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input label="Product Name *" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required className="md:col-span-2" />
          {!editing && (
            <Input label="SKU" value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))} placeholder="Auto-generated if empty" />
          )}
          {!editing && (
            <Input label="Barcode" value={form.barcode} onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))} placeholder="Auto-generated if empty" />
          )}
          <Select
            label="Category"
            value={form.category_id}
            onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
            options={[{ value: '', label: 'Select Category' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          />
          <Select
            label="Brand"
            value={form.brand_id}
            onChange={(e) => setForm((f) => ({ ...f, brand_id: e.target.value }))}
            options={[{ value: '', label: 'Select Brand' }, ...brands.map((b) => ({ value: b.id, label: b.name }))]}
          />
          <Select
            label="Taxable"
            value={form.is_taxable}
            onChange={(e) => setForm((f) => ({ ...f, is_taxable: e.target.value, tax_id: e.target.value === 'false' ? '' : f.tax_id }))}
            options={[
              { value: 'true', label: 'Yes' },
              { value: 'false', label: 'No' },
            ]}
          />
          <Select
            label="Tax Rule"
            value={form.tax_id}
            disabled={form.is_taxable === 'false'}
            onChange={(e) => setForm((f) => ({ ...f, tax_id: e.target.value }))}
            options={[
              { value: '', label: 'No tax rule' },
              ...taxes.map((tax) => ({ value: tax.id, label: `${tax.name} (${toNumber(tax.rate).toFixed(2)}%)` })),
            ]}
          />
          {!editing && (
            <Input label="Purchase Price *" type="number" step="0.01" value={form.purchase_price} onChange={(e) => setForm((f) => ({ ...f, purchase_price: e.target.value }))} required />
          )}
          <Input label="Selling Price (Manual Entry enabled)" type="number" step="0.01" value={form.selling_price} onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))} placeholder="Manual entry at POS if blank" />
          {!editing && (
            <Input label="Stock Qty" type="number" value={form.stock_qty} onChange={(e) => setForm((f) => ({ ...f, stock_qty: e.target.value }))} />
          )}
          <Input label="Reorder Level" type="number" value={form.reorder_level} onChange={(e) => setForm((f) => ({ ...f, reorder_level: e.target.value }))} />
          <Select
            label="Unit"
            value={form.unit}
            onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
            options={['pcs', 'bags', 'bottles', 'packs', 'boxes', 'cartons', 'cups', 'tubs', 'pairs', 'sets', 'reams', 'rolls', 'tubes', 'cans', 'kg', 'liters'].map((u) => ({ value: u, label: u }))}
          />
          {!editing && (
            <Input label="Expiry Date" type="date" value={form.expiry_date} onChange={(e) => setForm((f) => ({ ...f, expiry_date: e.target.value }))} />
          )}
        </form>
      </Modal>
    </div>
  );
}
