import { useEffect, useState } from 'react';
import api from '../../services/api';
import { formatCurrency } from '../../utils/helpers';
import { AlertTriangle, ChevronDown, Package, Plus, Search, ShoppingCart, Trash2, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import SaleSuccessModal from '../../components/pos/SaleSuccessModal';

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const productBadge = (product) => {
  const stock = toNumber(product.stock_qty);
  const reorder = toNumber(product.reorder_level, 5);
  if (stock <= 0) return { label: 'Out of stock', tone: 'danger' };
  if (stock <= reorder) return { label: 'Low stock', tone: 'warning' };
  return { label: '', tone: 'normal' };
};

export default function POS() {
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);

  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('fixed');
  const [taxRate, setTaxRate] = useState(0);
  const [selectedSource, setSelectedSource] = useState('cash');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [saleSuccess, setSaleSuccess] = useState(null);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [customerForm, setCustomerForm] = useState({ name: '', phone: '', email: '', address: '' });
  const [productForm, setProductForm] = useState({ name: '', purchase_price: '', selling_price: '', stock_qty: '', reorder_level: '10' });

  const loadPosData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [prodRes, custRes, catRes, bankRes, settingsRes] = await Promise.allSettled([
        api.get('/products?limit=500'),
        api.get('/customers?limit=100'),
        api.get('/categories?limit=100'),
        api.get('/bank-accounts'),
        api.get('/settings'),
      ]);

      if (prodRes.status !== 'fulfilled') throw new Error('Unable to load products');

      setProducts(prodRes.value.data.data || []);
      setCustomers(custRes.status === 'fulfilled' ? (custRes.value.data.data || []) : []);
      setCategories(catRes.status === 'fulfilled' ? (catRes.value.data.data || []) : []);
      setBankAccounts(bankRes.status === 'fulfilled' ? (bankRes.value.data.data || bankRes.value.data || []) : []);

      if (settingsRes.status === 'fulfilled' && settingsRes.value.data?.tax_rate) {
        setTaxRate(parseFloat(settingsRes.value.data.tax_rate));
      }
    } catch (error) {
      setLoadError('Unable to load POS data. Check the server connection and try again.');
      toast.error('Failed to load POS data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosData();
  }, []);

  const filteredProducts = products.filter((product) => {
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      product.name?.toLowerCase().includes(query) ||
      product.sku?.toLowerCase().includes(query) ||
      product.barcode?.includes(search.trim());
    const matchesCategory = selectedCategory === 'all' || String(product.category_id) === String(selectedCategory);
    return matchesSearch && matchesCategory;
  });

  const addToCart = (product) => {
    const stock = toNumber(product.stock_qty);
    if (stock <= 0) return toast.error('Out of stock');

    const existing = cart.find((item) => item.product_id === product.id);
    if (existing) {
      if (existing.qty >= stock) return toast.error('Insufficient stock');
      setCart((prev) => prev.map((item) => (
        item.product_id === product.id
          ? { ...item, qty: item.qty + 1, total: (item.qty + 1) * item.price }
          : item
      )));
      return;
    }

    const price = toNumber(product.selling_price);
    setCart((prev) => [...prev, {
      product_id: product.id,
      name: product.name,
      price,
      qty: 1,
      total: price,
      stock,
      unit: product.unit || 'pcs',
      tax_rate: product.is_taxable === false ? 0 : toNumber(product.taxRule?.rate),
    }]);
  };

  const updateQty = (productId, delta) => {
    setCart((prev) => prev.map((item) => {
      if (item.product_id !== productId) return item;
      const nextQty = item.qty + delta;
      if (nextQty <= 0) return null;
      if (nextQty > item.stock) {
        toast.error('Insufficient stock');
        return item;
      }
      return { ...item, qty: nextQty, total: nextQty * item.price };
    }).filter(Boolean));
  };

  const updateItemPrice = (productId, nextPriceValue) => {
    const parsed = Number(nextPriceValue);
    const nextPrice = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;

    setCart((prev) => prev.map((item) => (
      item.product_id === productId
        ? { ...item, price: nextPrice, total: nextPrice * item.qty }
        : item
    )));
  };

  const removeFromCart = (productId) => setCart((prev) => prev.filter((item) => item.product_id !== productId));
  const clearCart = () => setCart([]);

  const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
  const rawDiscountAmount = discountType === 'percentage' ? subtotal * (toNumber(discount) / 100) : toNumber(discount);
  const discountAmount = Math.min(Math.max(0, rawDiscountAmount), subtotal);
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const hasProductTax = cart.some((item) => toNumber(item.tax_rate) > 0);
  const lineTaxBeforeDiscount = cart.reduce((sum, item) => (
    sum + (item.total * (toNumber(item.tax_rate) / 100))
  ), 0);
  const taxAmount = hasProductTax
    ? (subtotal > 0 ? lineTaxBeforeDiscount * (taxableBase / subtotal) : 0)
    : taxableBase * (toNumber(taxRate) / 100);
  const total = taxableBase + taxAmount;

  const handleCheckout = async () => {
    if (!cart.length) return toast.error('Cart is empty');
    if (!customerId) return toast.error('Please select a customer before completing sale');
    setProcessing(true);
    const bank_account_id = selectedSource.startsWith('bank_') ? selectedSource.split('_')[1] : null;
    const payment_method = bank_account_id ? 'bank' : 'cash';

      try {
      const payload = {
        customer_id: customerId,
        items: cart.map((item) => ({ product_id: item.product_id, qty: item.qty, price: item.price })),
        discount,
        discount_type: discountType,
        tax_rate: taxRate,
        paid: total,
        payment_method,
        bank_account_id,
      };
      const res = await api.post('/sales', payload);
      toast.success('Sale completed');
      const created = res.data?.sale;
      setSaleSuccess(created || null);
      setCart([]);
      setCustomerId('');
      setSelectedSource('cash');
      const productRes = await api.get('/products?limit=500');
      setProducts(productRes.data.data || []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Sale failed');
    } finally {
      setProcessing(false);
    }
  };

  const closeSuccess = () => setSaleSuccess(null);
  const newSaleFromSuccess = () => { setSaleSuccess(null); clearCart(); setCustomerId(''); };

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    const name = customerForm.name.trim();
    if (!name) {
      toast.error('Customer name is required');
      return;
    }
    setSavingCustomer(true);
    try {
      const payload = {
        name,
        phone: customerForm.phone.trim() || null,
        email: customerForm.email.trim() || null,
        address: customerForm.address.trim() || null,
        status: 'active',
      };
      const res = await api.post('/customers', payload);
      const newCustomer = res.data?.customer;
      const customerRes = await api.get('/customers?limit=1000');
      const list = customerRes.data?.data || [];
      setCustomers(list);
      if (newCustomer?.id) setCustomerId(String(newCustomer.id));
      setShowAddCustomer(false);
      setCustomerForm({ name: '', phone: '', email: '', address: '' });
      toast.success('Customer added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add customer');
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    const name = productForm.name.trim();
    if (!name) {
      toast.error('Product name is required');
      return;
    }
    setSavingProduct(true);
    try {
      const payload = {
        name,
        purchase_price: Number(productForm.purchase_price || 0),
        selling_price: Number(productForm.selling_price || 0),
        stock_qty: Number(productForm.stock_qty || 0),
        reorder_level: Number(productForm.reorder_level || 10),
        status: 'active',
      };
      const res = await api.post('/products', payload);
      const newProduct = res.data?.product;
      const productRes = await api.get('/products?limit=500');
      const list = productRes.data?.data || [];
      setProducts(list);
      if (newProduct) addToCart(newProduct);
      setShowAddProduct(false);
      setProductForm({ name: '', purchase_price: '', selling_price: '', stock_qty: '', reorder_level: '10' });
      toast.success('Product added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add product');
    } finally {
      setSavingProduct(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1220px] rounded-2xl border border-[#d6d6d6] bg-[#f8f8f8]">
      <div className="flex items-center justify-between border-b border-[#d6d6d6] px-4 py-3">
        <h1 className="text-lg font-semibold text-[#111827]">Point of sale</h1>
      </div>

      {loadError && (
        <div className="mx-4 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <p className="font-semibold">POS data could not load</p>
          <p>{loadError}</p>
          <button type="button" className="mt-2 font-semibold underline" onClick={loadPosData}>Try again</button>
        </div>
      )}

      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_350px]">
        <section className="space-y-4">
          <div className="grid gap-2 md:grid-cols-[1fr_220px]">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6b7280]" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search product..."
                className="h-12 w-full rounded-xl border border-[#d1d5db] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#3b82f6]"
              />
            </div>
            <div className="relative">
              <select
                value={selectedCategory}
                onChange={(event) => setSelectedCategory(event.target.value)}
                className="h-12 w-full appearance-none rounded-xl border border-[#d1d5db] bg-white px-3 pr-9 text-sm outline-none focus:border-[#3b82f6]"
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            </div>
          </div>
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setShowAddProduct(true)}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#d1d5db] bg-white px-3 text-xs font-semibold text-[#1f2937] hover:bg-[#f9fafb]"
            >
              <Plus size={14} /> Add product
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="h-48 animate-pulse rounded-xl border border-[#d1d5db] bg-white" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {filteredProducts.map((product) => {
                const badge = productBadge(product);
                const isLow = badge.tone === 'warning';
                const isOut = badge.tone === 'danger';
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addToCart(product)}
                    className={`rounded-xl border p-3 text-left transition ${isOut ? 'border-[#fecaca] bg-[#fff7f7]' : 'border-[#d1d5db] bg-white hover:border-[#60a5fa]'}`}
                  >
                    <div className="mb-3 flex h-14 items-center justify-center rounded-lg bg-[#f4f4f2] text-[#374151]">
                      {isLow ? <AlertTriangle size={22} className="text-amber-600" /> : <Package size={20} />}
                    </div>
                    <p className="line-clamp-2 text-base font-semibold leading-5 text-[#111827]">{product.name}</p>
                    {isLow && (
                      <span className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                        Low stock
                      </span>
                    )}
                    <p className="mt-2 text-sm text-[#374151]">In stock: {product.stock_qty}</p>
                    <p className="mt-1 text-lg font-bold text-[#1d4ed8]">{formatCurrency(product.selling_price)}</p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="rounded-xl border border-[#d1d5db] bg-white">
          <div className="border-b border-[#d1d5db] px-4 py-3">
            <h2 className="text-lg font-semibold text-[#111827]">Current order</h2>
            <div className="mt-2 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowAddCustomer(true)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#d1d5db] bg-white px-2.5 text-xs font-semibold text-[#1f2937] hover:bg-[#f9fafb]"
              >
                <UserPlus size={13} /> Add customer
              </button>
            </div>
            <div className="relative mt-2">
              <select
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                className="h-11 w-full appearance-none rounded-lg border border-[#d1d5db] bg-white px-3 pr-9 text-sm outline-none"
              >
                <option value="">Select customer *</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>{customer.name}</option>
                ))}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            </div>
          </div>

          <div className="min-h-[260px] space-y-3 px-4 py-3">
            {cart.length === 0 ? (
              <div className="flex h-36 flex-col items-center justify-center rounded-lg border border-dashed border-[#d1d5db] text-sm text-[#6b7280]">
                <ShoppingCart size={18} />
                <p className="mt-2">No items in order</p>
              </div>
            ) : (
              cart.map((item) => (
                <div key={item.product_id} className="border-b border-[#e5e7eb] pb-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-base font-semibold text-[#111827]">{item.name}</p>
                      <p className="text-sm text-[#4b5563]">{formatCurrency(item.price)} x {item.qty}</p>
                    </div>
                    <p className="text-base font-bold text-[#111827]">{formatCurrency(item.total)}</p>
                  </div>
                  <div className="mt-2">
                    <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-[#6b7280]">
                      Unit price
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.price}
                      onChange={(event) => updateItemPrice(item.product_id, event.target.value)}
                      className="h-9 w-full rounded-md border border-[#d1d5db] px-2 text-sm outline-none focus:border-[#3b82f6]"
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-end gap-1">
                    <button type="button" onClick={() => updateQty(item.product_id, -1)} className="h-7 w-7 rounded border border-[#d1d5db] text-[#374151]">-</button>
                    <span className="min-w-5 text-center text-sm">{item.qty}</span>
                    <button type="button" onClick={() => updateQty(item.product_id, 1)} className="h-7 w-7 rounded border border-[#d1d5db] text-[#374151]">+</button>
                    <button type="button" onClick={() => removeFromCart(item.product_id)} className="ml-1 h-7 w-7 rounded border border-[#fecaca] text-rose-600">
                      <Trash2 size={13} className="mx-auto" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2 border-t border-[#d1d5db] px-4 py-3 text-sm text-[#374151]">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
            <div className="rounded-lg border border-[#d1d5db] bg-[#f9fafb] p-2">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6b7280]">Discount (all items)</p>
              <div className="grid grid-cols-[1fr_110px] gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(event) => setDiscount(Math.max(0, Number(event.target.value) || 0))}
                  placeholder="0.00"
                  className="h-9 w-full rounded-md border border-[#d1d5db] bg-white px-2 text-sm outline-none focus:border-[#3b82f6]"
                />
                <select
                  value={discountType}
                  onChange={(event) => setDiscountType(event.target.value)}
                  className="h-9 w-full rounded-md border border-[#d1d5db] bg-white px-2 text-sm outline-none focus:border-[#3b82f6]"
                >
                  <option value="fixed">$ Amount</option>
                  <option value="percentage">% Percent</option>
                </select>
              </div>
            </div>
            <div className="flex justify-between"><span>Discount</span><span>{formatCurrency(discountAmount)}</span></div>
            <div className="flex justify-between">
              <span>{hasProductTax ? 'Tax (Product tax rules)' : `Tax (${toNumber(taxRate)}%)`}</span>
              <span>{formatCurrency(taxAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-[#d1d5db] pt-2 text-xl font-bold text-[#111827]">
              <span>Total</span>
              <span>{formatCurrency(total)}</span>
            </div>

            <div className="relative pt-1">
              <select
                value={selectedSource}
                onChange={(event) => setSelectedSource(event.target.value)}
                className="h-11 w-full appearance-none rounded-lg border border-[#d1d5db] bg-white px-3 pr-9 text-sm outline-none"
              >
                <option value="cash">Cash</option>
                {bankAccounts.map((account) => (
                  <option key={account.id} value={`bank_${account.id}`}>
                    {account.bank_name || account.name} ({formatCurrency(account.balance)})
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7280]" />
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              disabled={processing || cart.length === 0}
              className="mt-1 h-12 w-full rounded-lg bg-[#1d4ed8] text-base font-semibold text-white transition hover:bg-[#1e40af] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {processing ? 'Processing...' : `Complete sale - ${formatCurrency(total)}`}
            </button>
            <button
              type="button"
              onClick={clearCart}
              className="h-11 w-full rounded-lg border border-[#d1d5db] bg-white text-sm font-medium text-[#374151] transition hover:bg-[#f9fafb]"
            >
              Clear cart
            </button>
          </div>
        </aside>
      </div>

      {showAddCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleCreateCustomer} className="w-full max-w-md rounded-xl border border-[#d1d5db] bg-white p-4 shadow-xl">
            <h3 className="text-lg font-semibold text-[#111827]">Add Customer</h3>
            <div className="mt-3 space-y-3">
              <input value={customerForm.name} onChange={(e) => setCustomerForm((f) => ({ ...f, name: e.target.value }))} placeholder="Customer name *" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6]" required />
              <input value={customerForm.phone} onChange={(e) => setCustomerForm((f) => ({ ...f, phone: e.target.value }))} placeholder="Phone" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6]" />
              <input value={customerForm.email} onChange={(e) => setCustomerForm((f) => ({ ...f, email: e.target.value }))} placeholder="Email" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6]" />
              <input value={customerForm.address} onChange={(e) => setCustomerForm((f) => ({ ...f, address: e.target.value }))} placeholder="Address" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6]" />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddCustomer(false)} className="h-10 rounded-lg border border-[#d1d5db] px-3 text-sm font-medium text-[#374151]">Cancel</button>
              <button type="submit" disabled={savingCustomer} className="h-10 rounded-lg bg-[#059669] px-3 text-sm font-semibold text-white disabled:opacity-60">
                {savingCustomer ? 'Saving...' : 'Save Customer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showAddProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleCreateProduct} className="w-full max-w-md rounded-xl border border-[#d1d5db] bg-white p-4 shadow-xl">
            <h3 className="text-lg font-semibold text-[#111827]">Add Product</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input value={productForm.name} onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))} placeholder="Product name *" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6] sm:col-span-2" required />
              <input type="number" step="0.01" min="0" value={productForm.purchase_price} onChange={(e) => setProductForm((f) => ({ ...f, purchase_price: e.target.value }))} placeholder="Purchase price" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6]" />
              <input type="number" step="0.01" min="0" value={productForm.selling_price} onChange={(e) => setProductForm((f) => ({ ...f, selling_price: e.target.value }))} placeholder="Selling price" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6]" />
              <input type="number" min="0" value={productForm.stock_qty} onChange={(e) => setProductForm((f) => ({ ...f, stock_qty: e.target.value }))} placeholder="Opening qty" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6]" />
              <input type="number" min="0" value={productForm.reorder_level} onChange={(e) => setProductForm((f) => ({ ...f, reorder_level: e.target.value }))} placeholder="Reorder level" className="h-10 w-full rounded-lg border border-[#d1d5db] px-3 text-sm outline-none focus:border-[#3b82f6]" />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddProduct(false)} className="h-10 rounded-lg border border-[#d1d5db] px-3 text-sm font-medium text-[#374151]">Cancel</button>
              <button type="submit" disabled={savingProduct} className="h-10 rounded-lg bg-[#059669] px-3 text-sm font-semibold text-white disabled:opacity-60">
                {savingProduct ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}
      {saleSuccess && (
        <SaleSuccessModal sale={saleSuccess} onClose={closeSuccess} onNewSale={newSaleFromSuccess} />
      )}
    </div>
  );
}
