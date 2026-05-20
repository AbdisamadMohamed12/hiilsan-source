import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Input, Select, Modal } from '../../components/ui';
import { formatCurrency } from '../../utils/helpers';
import { Plus, Trash2, Save, X, PackagePlus, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';

export default function CreatePurchase() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isCreditMode = pathname.includes('purchase-credit');

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loading, setLoading] = useState(false);

  // Form State
  const [supplierId, setSupplierId] = useState('');
  const [items, setItems] = useState([{ product_id: '', qty: 1, price: 0, total: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [selectedSource, setSelectedSource] = useState('cash');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('received');
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [quickSupplier, setQuickSupplier] = useState({ name: '', phone: '', email: '', company: '', address: '' });
  const [quickProduct, setQuickProduct] = useState({ name: '', purchase_price: '', selling_price: '', stock_qty: '', reorder_level: '10' });

  const refreshSuppliers = async () => {
    const res = await api.get('/suppliers?limit=1000');
    const list = res.data.data || [];
    setSuppliers(list);
    return list;
  };

  const refreshProducts = async () => {
    const res = await api.get('/products?limit=1000');
    const list = res.data.data || [];
    setProducts(list);
    return list;
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/suppliers?limit=1000'),
      api.get('/products?limit=1000'),
      api.get('/bank-accounts')
    ]).then(([supRes, prodRes, bankRes]) => {
      setSuppliers(supRes.data.data || []);
      setProducts(prodRes.data.data || []);
      const banks = bankRes.data.data || bankRes.data || [];
      setBankAccounts(banks);
    }).finally(() => setLoading(false));
  }, []);

  const addItem = () => setItems([...items, { product_id: '', qty: 1, price: 0, total: 0 }]);
  const removeItem = (index) => setItems(items.filter((_, i) => i !== index));

  const updateItem = (index, field, value) => {
    const newItems = [...items];
    const item = { ...newItems[index], [field]: value };

    if (field === 'product_id') {
      const prod = products.find(p => p.id === parseInt(value));
      if (prod) {
        item.price = parseFloat(prod.purchase_price || 0);
      }
    }

    item.total = (parseFloat(item.price) || 0) * (parseInt(item.qty) || 0);
    newItems[index] = item;
    setItems(newItems);
  };

  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const total = subtotal - parseFloat(discount || 0) + parseFloat(tax || 0);
  
  // If in credit mode, default paid to 0. If in cash mode, default to total.
  useEffect(() => {
    if (!isCreditMode) setPaidAmount(total.toFixed(2));
    else setPaidAmount(0);
  }, [total, isCreditMode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supplierId) return toast.error('Please select a supplier');
    if (items.some(i => !i.product_id)) return toast.error('Please select products for all items');
    
    setLoading(true);
    try {
      const payload = {
        supplier_id: supplierId,
        items: items.map(i => ({ product_id: i.product_id, qty: i.qty, price: i.price })),
        discount: parseFloat(discount),
        tax: parseFloat(tax),
        paid: parseFloat(paidAmount),
        payment_method: selectedSource.startsWith('bank_') ? 'bank' : 'cash',
        bank_account_id: selectedSource.startsWith('bank_') ? selectedSource.split('_')[1] : null,
        notes,
        status
      };
      await api.post('/purchases', payload);
      toast.success('Purchase recorded successfully');
      navigate('/purchases');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record purchase');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSupplier = async (e) => {
    e.preventDefault();
    const name = quickSupplier.name.trim();
    if (!name) return toast.error('Supplier name is required');
    setSavingSupplier(true);
    try {
      const res = await api.post('/suppliers', {
        name,
        phone: quickSupplier.phone.trim() || null,
        email: quickSupplier.email.trim() || null,
        company: quickSupplier.company.trim() || null,
        address: quickSupplier.address.trim() || null,
        status: 'active',
      });
      const created = res.data?.supplier;
      await refreshSuppliers();
      if (created?.id) setSupplierId(String(created.id));
      setShowAddSupplier(false);
      setQuickSupplier({ name: '', phone: '', email: '', company: '', address: '' });
      toast.success('Supplier added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add supplier');
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleQuickProduct = async (e) => {
    e.preventDefault();
    const name = quickProduct.name.trim();
    if (!name) return toast.error('Product name is required');
    setSavingProduct(true);
    try {
      const res = await api.post('/products', {
        name,
        purchase_price: Number(quickProduct.purchase_price || 0),
        selling_price: Number(quickProduct.selling_price || 0),
        stock_qty: Number(quickProduct.stock_qty || 0),
        reorder_level: Number(quickProduct.reorder_level || 10),
        status: 'active',
      });
      const created = res.data?.product;
      const latestProducts = await refreshProducts();
      if (created?.id && items.length) {
        const firstEmpty = items.findIndex((it) => !it.product_id);
        const target = firstEmpty >= 0 ? firstEmpty : items.length - 1;
        const prod = latestProducts.find((p) => String(p.id) === String(created.id)) || created;
        updateItem(target, 'product_id', String(prod.id));
      }
      setShowAddProduct(false);
      setQuickProduct({ name: '', purchase_price: '', selling_price: '', stock_qty: '', reorder_level: '10' });
      toast.success('Product added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add product');
    } finally {
      setSavingProduct(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <PageHeader title={isCreditMode ? "New Credit Purchase (AP)" : "New Cash Purchase"} subtitle="Record incoming stock and update supplier accounts">
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate('/purchases')} icon={X}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} loading={loading} icon={Save}>Save Purchase</Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card title="Order Items" headerRight={<Button size="sm" variant="outline" icon={PackagePlus} onClick={() => setShowAddProduct(true)}>Add Product</Button>}>
            <div className="space-y-4">
              {items.map((item, index) => (
                <div key={index} className="flex flex-col sm:flex-row gap-4 items-start border-b border-dark-100 dark:border-dark-700 pb-4 last:border-0 last:pb-0">
                  <div className="flex-1 w-full">
                    <Select
                      label={index === 0 ? "Product" : ""}
                      value={item.product_id}
                      onChange={(e) => updateItem(index, 'product_id', e.target.value)}
                      options={[
                        { value: '', label: 'Select Product' },
                        ...products.map(p => ({ value: p.id, label: `${p.name} (${p.sku})` }))
                      ]}
                    />
                  </div>
                  <div className="w-24">
                    <Input
                      label={index === 0 ? "Qty" : ""}
                      type="number"
                      min="1"
                      value={item.qty}
                      onChange={(e) => updateItem(index, 'qty', e.target.value)}
                    />
                  </div>
                  <div className="w-32">
                    <Input
                      label={index === 0 ? "Cost Price" : ""}
                      type="number"
                      step="0.01"
                      value={item.price}
                      onChange={(e) => updateItem(index, 'price', e.target.value)}
                    />
                  </div>
                  <div className="w-32 pt-1">
                    {index === 0 && <span className="block text-xs font-medium text-dark-500 mb-2">Line Total</span>}
                    <div className="h-10 flex items-center justify-end font-semibold text-dark-700 dark:text-white">
                      {formatCurrency(item.total)}
                    </div>
                  </div>
                  <div className="pt-1">
                    {index === 0 && <span className="block text-xs font-medium text-transparent mb-2">.</span>}
                    <button onClick={() => removeItem(index)} className="h-10 px-2 text-dark-400 hover:text-rose-500 transition-colors" disabled={items.length === 1}><Trash2 size={18} /></button>
                  </div>
                </div>
              ))}
              <Button variant="ghost" size="sm" icon={Plus} onClick={addItem}>Add Line Item</Button>
            </div>
          </Card>

          <Card title="Financial Details">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <Select
                  label="Payment Source *"
                  value={selectedSource}
                  onChange={(e) => setSelectedSource(e.target.value)}
                  options={[
                    { value: 'cash', label: 'Cash on hand' },
                    ...bankAccounts.map(a => ({ value: `bank_${a.id}`, label: `Bank - ${a.bank_name || a.name} (${formatCurrency(a.balance)})` }))
                  ]}
                  required
                />
                <Input label="Amount Paid Now" type="number" step="0.01" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />

                <Select label="Order Status" value={status} onChange={(e) => setStatus(e.target.value)}
                  options={[{ value: 'received', label: 'Received (Updates Stock)' }, { value: 'pending', label: 'Pending (No Stock Update)' }]} />
              </div>

              <div className="bg-dark-50 dark:bg-dark-900/50 p-6 rounded-2xl space-y-4">
                <div className="flex justify-between text-sm">
                  <span className="text-dark-500">Subtotal</span>
                  <span className="font-medium">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-sm items-center">
                  <span className="text-dark-500">Discount</span>
                  <input type="number" className="w-24 bg-white dark:bg-dark-700 border border-dark-200 rounded px-2 py-1 text-right text-sm" value={discount} onChange={e => setDiscount(e.target.value)} />
                </div>
                <div className="flex justify-between text-sm items-center">
                  <span className="text-dark-500">Tax</span>
                  <input type="number" className="w-24 bg-white dark:bg-dark-700 border border-dark-200 rounded px-2 py-1 text-right text-sm" value={tax} onChange={e => setTax(e.target.value)} />
                </div>
                <div className="pt-4 border-t border-dark-200 flex justify-between items-end">
                  <span className="text-lg font-bold">Total Payable</span>
                  <span className="text-2xl font-black text-primary-600">{formatCurrency(total)}</span>
                </div>
                {total - paidAmount > 0 && (
                  <div className="flex justify-between text-sm text-amber-600 font-bold">
                    <span>Balance to AP</span>
                    <span>{formatCurrency(total - paidAmount)}</span>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Supplier" headerRight={<Button size="sm" variant="outline" icon={UserPlus} onClick={() => setShowAddSupplier(true)}>Add Supplier</Button>}>
            <Select
              label="Select Supplier *"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              options={[
                { value: '', label: 'Select Supplier' },
                ...suppliers.map(s => ({ value: s.id, label: `${s.name} (${formatCurrency(s.balance)} bal)` }))
              ]}
            />
          </Card>
          <Card title="Notes">
            <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Purchase notes or reference info..."
              className="w-full p-3 rounded-xl border border-dark-200 dark:border-dark-700 bg-transparent dark:text-white outline-none min-h-[100px] text-sm" />
          </Card>
        </div>
      </div>

      <Modal
        isOpen={showAddSupplier}
        onClose={() => setShowAddSupplier(false)}
        title="Add Supplier"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowAddSupplier(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleQuickSupplier} loading={savingSupplier}>Save Supplier</Button>
          </>
        }
      >
        <form onSubmit={handleQuickSupplier} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Input label="Supplier Name *" value={quickSupplier.name} onChange={(e) => setQuickSupplier((f) => ({ ...f, name: e.target.value }))} className="md:col-span-2" required />
          <Input label="Company" value={quickSupplier.company} onChange={(e) => setQuickSupplier((f) => ({ ...f, company: e.target.value }))} />
          <Input label="Phone" value={quickSupplier.phone} onChange={(e) => setQuickSupplier((f) => ({ ...f, phone: e.target.value }))} />
          <Input label="Email" value={quickSupplier.email} onChange={(e) => setQuickSupplier((f) => ({ ...f, email: e.target.value }))} />
          <Input label="Address" value={quickSupplier.address} onChange={(e) => setQuickSupplier((f) => ({ ...f, address: e.target.value }))} className="md:col-span-2" />
        </form>
      </Modal>

      <Modal
        isOpen={showAddProduct}
        onClose={() => setShowAddProduct(false)}
        title="Add Product"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowAddProduct(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleQuickProduct} loading={savingProduct}>Save Product</Button>
          </>
        }
      >
        <form onSubmit={handleQuickProduct} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Input label="Product Name *" value={quickProduct.name} onChange={(e) => setQuickProduct((f) => ({ ...f, name: e.target.value }))} className="md:col-span-2" required />
          <Input label="Purchase Price" type="number" step="0.01" min="0" value={quickProduct.purchase_price} onChange={(e) => setQuickProduct((f) => ({ ...f, purchase_price: e.target.value }))} />
          <Input label="Selling Price" type="number" step="0.01" min="0" value={quickProduct.selling_price} onChange={(e) => setQuickProduct((f) => ({ ...f, selling_price: e.target.value }))} />
          <Input label="Opening Qty" type="number" min="0" value={quickProduct.stock_qty} onChange={(e) => setQuickProduct((f) => ({ ...f, stock_qty: e.target.value }))} />
          <Input label="Reorder Level" type="number" min="0" value={quickProduct.reorder_level} onChange={(e) => setQuickProduct((f) => ({ ...f, reorder_level: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
