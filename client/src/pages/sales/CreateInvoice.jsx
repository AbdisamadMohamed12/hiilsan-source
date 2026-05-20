import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Input, Select, Modal } from '../../components/ui';
import { formatCurrency } from '../../utils/helpers';
import { Plus, Trash2, Save, X, UserPlus, PackagePlus } from 'lucide-react';
import toast from 'react-hot-toast';

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export default function CreateInvoice() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [existingSale, setExistingSale] = useState(null);

  // Form State
  const [customerId, setCustomerId] = useState('');
  const [items, setItems] = useState([{ product_id: '', qty: 1, price: 0, total: 0, stock: 0, tax_rate: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('fixed');
  const [taxRate, setTaxRate] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [bankAccounts, setBankAccounts] = useState([]);
  const [selectedSource, setSelectedSource] = useState('cash');
  const [paymentType, setPaymentType] = useState('credit'); // 'credit' or 'partial'
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [quickCustomer, setQuickCustomer] = useState({ name: '', phone: '', email: '', address: '' });
  const [quickProduct, setQuickProduct] = useState({ name: '', purchase_price: '', selling_price: '', stock_qty: '', reorder_level: '10' });

  const refreshCustomers = async () => {
    const custRes = await api.get('/customers?limit=1000');
    const list = custRes.data.data || [];
    setCustomers(list);
    return list;
  };

  const refreshProducts = async () => {
    const prodRes = await api.get('/products?limit=1000');
    const list = prodRes.data.data || [];
    setProducts(list);
    return list;
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [custRes, prodRes, bankRes, setRes] = await Promise.all([
          api.get('/customers?limit=1000'),
          api.get('/products?limit=1000'),
          api.get('/bank-accounts'),
          api.get('/settings')
        ]);
        setCustomers(custRes.data.data || []);
        setProducts(prodRes.data.data || []);
        const banks = bankRes.data.data || [];
        setBankAccounts(banks);
        if (setRes.data?.tax_rate) setTaxRate(parseFloat(setRes.data.tax_rate));

        if (isEditMode) {
          const saleRes = await api.get(`/sales/${id}`);
          const sale = saleRes.data;
          setExistingSale(sale);
          setCustomerId(sale.customer_id ? String(sale.customer_id) : '');
          setDiscount(parseFloat(sale.discount || 0));
          setDiscountType(sale.discount_type || 'fixed');
          setTaxRate(parseFloat(sale.tax_rate || 0));
          setItems((sale.items || []).map(item => ({
            product_id: String(item.product_id),
            qty: parseInt(item.qty, 10) || 1,
            price: parseFloat(item.price || 0),
            total: (parseInt(item.qty, 10) || 1) * parseFloat(item.price || 0),
            stock: prodRes.data.data?.find(p => String(p.id) === String(item.product_id))?.stock_qty || 0,
            tax_rate: (() => {
              const prod = prodRes.data.data?.find(p => String(p.id) === String(item.product_id));
              return prod?.is_taxable === false ? 0 : toNumber(prod?.taxRule?.rate);
            })(),
          })));
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'Failed to load invoice data');
        if (isEditMode) navigate('/sales');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [id, isEditMode, navigate]);

  const addItem = () => setItems([...items, { product_id: '', qty: 1, price: 0, total: 0, stock: 0, tax_rate: 0 }]);
  const removeItem = (index) => setItems(items.filter((_, i) => i !== index));

  const updateItem = (index, field, value) => {
    const newItems = [...items];
    const item = { ...newItems[index], [field]: value };

    if (field === 'product_id') {
      const prod = products.find(p => p.id === parseInt(value));
      if (prod) {
        item.price = parseFloat(prod.selling_price);
        item.stock = prod.stock_qty;
        item.tax_rate = prod.is_taxable === false ? 0 : toNumber(prod.taxRule?.rate);
      } else {
        item.tax_rate = 0;
      }
    }

    item.total = (parseFloat(item.price) || 0) * (parseInt(item.qty) || 0);
    newItems[index] = item;
    setItems(newItems);
  };

  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const discAmountRaw = discountType === 'percentage' ? subtotal * (toNumber(discount) / 100) : toNumber(discount);
  const discAmount = Math.min(Math.max(0, discAmountRaw), subtotal);
  const taxableBase = Math.max(0, subtotal - discAmount);
  const hasProductTax = items.some((item) => toNumber(item.tax_rate) > 0);
  const lineTaxBeforeDiscount = items.reduce((sum, item) => (
    sum + (toNumber(item.total) * (toNumber(item.tax_rate) / 100))
  ), 0);
  const taxAmount = hasProductTax
    ? (subtotal > 0 ? lineTaxBeforeDiscount * (taxableBase / subtotal) : 0)
    : taxableBase * (toNumber(taxRate) / 100);
  const total = taxableBase + taxAmount;
  
  // Logic for Full Credit vs Partial
  const finalPaid = paymentType === 'credit' ? 0 : parseFloat(paidAmount || 0);
  const balanceDue = total - finalPaid;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!customerId) return toast.error('Please select a customer');
    if (items.some(i => !i.product_id)) return toast.error('Please select products for all items');
    
    setLoading(true);
    try {
      if (isEditMode) {
        const payload = {
          customer_id: customerId,
          items: items.map(i => ({ product_id: i.product_id, qty: i.qty, price: i.price })),
          discount,
          discount_type: discountType,
          tax_rate: taxRate,
        };
        await api.put(`/sales/${id}`, payload);
        toast.success('Invoice updated successfully');
      } else {
        const payload = {
          customer_id: customerId,
          items: items.map(i => ({ product_id: i.product_id, qty: i.qty, price: i.price })),
          discount,
          discount_type: discountType,
          tax_rate: taxRate,
          paid: finalPaid,
          payment_method: selectedSource.startsWith('bank_') ? 'bank' : 'cash',
          bank_account_id: selectedSource.startsWith('bank_') ? selectedSource.split('_')[1] : null,
          status: 'completed'
        };
        await api.post('/sales', payload);
        toast.success('Invoice created successfully');
      }
      navigate('/sales');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create invoice');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickCustomer = async (e) => {
    e.preventDefault();
    const name = quickCustomer.name.trim();
    if (!name) return toast.error('Customer name is required');
    setSavingCustomer(true);
    try {
      const res = await api.post('/customers', {
        name,
        phone: quickCustomer.phone.trim() || null,
        email: quickCustomer.email.trim() || null,
        address: quickCustomer.address.trim() || null,
        status: 'active',
      });
      const created = res.data?.customer;
      await refreshCustomers();
      if (created?.id) setCustomerId(String(created.id));
      setShowAddCustomer(false);
      setQuickCustomer({ name: '', phone: '', email: '', address: '' });
      toast.success('Customer added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add customer');
    } finally {
      setSavingCustomer(false);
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
      <PageHeader
        title={isEditMode ? `Edit Invoice ${existingSale?.invoice_no || ''}` : 'New Credit Invoice'}
        subtitle={isEditMode ? 'Correct invoice details, items, and customer' : 'Create a new document-based sale for AR tracking'}
      >
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate('/sales')} icon={X}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} loading={loading} icon={Save}>
            {isEditMode ? 'Update Invoice' : 'Save Invoice'}
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Form */}
        <div className="lg:col-span-2 space-y-6">
          <Card title="Invoice Items" headerRight={<Button size="sm" variant="outline" icon={PackagePlus} onClick={() => setShowAddProduct(true)}>Add Product</Button>}>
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
                        ...products.map(p => ({ value: p.id, label: `${p.name} (${p.stock_qty} available)` }))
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
                      label={index === 0 ? "Price" : ""}
                      type="number"
                      step="0.01"
                      value={item.price}
                      onChange={(e) => updateItem(index, 'price', e.target.value)}
                    />
                  </div>
                  <div className="w-32 pt-1">
                    {index === 0 && <span className="block text-xs font-medium text-dark-500 mb-2">Total</span>}
                    <div className="h-10 flex items-center justify-end font-semibold text-dark-700 dark:text-white">
                      {formatCurrency(item.total)}
                    </div>
                  </div>
                  <div className="pt-1">
                    {index === 0 && <span className="block text-xs font-medium text-transparent mb-2">.</span>}
                    <button 
                      onClick={() => removeItem(index)}
                      className="h-10 px-2 text-dark-400 hover:text-rose-500 transition-colors"
                      disabled={items.length === 1}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))}
              <Button variant="ghost" size="sm" icon={Plus} onClick={addItem}>Add Line Item</Button>
            </div>
          </Card>

          <Card title="Payment Terms">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                {isEditMode ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
                    Payment entries are kept as-is. If invoice total drops below paid amount, use sale return or delete and recreate.
                    <div className="mt-2 font-semibold">
                      Already paid: {formatCurrency(existingSale?.paid || 0)} | Current due: {formatCurrency(existingSale?.due || 0)}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <span className="block text-sm font-medium text-dark-700 dark:text-dark-300">Payment Method</span>
                      <div className="flex gap-4">
                        {['credit', 'partial'].map(type => (
                          <label key={type} className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border-2 cursor-pointer transition-all
                            ${paymentType === type ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-dark-100 dark:border-dark-700 text-dark-500 hover:border-dark-300'}`}>
                            <input type="radio" value={type} checked={paymentType === type} onChange={() => setPaymentType(type)} className="hidden" />
                            <span className="capitalize font-semibold">{type === 'credit' ? 'Full Credit' : 'Partial Payment'}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {paymentType === 'partial' && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                        <Input 
                          label="Amount Paid Now" 
                          type="number" 
                          step="0.01" 
                          value={paidAmount} 
                          onChange={(e) => setPaidAmount(e.target.value)} 
                        />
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
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="bg-dark-50 dark:bg-dark-900/50 p-6 rounded-2xl space-y-4">
                <div className="flex justify-between text-sm">
                  <span className="text-dark-500">Subtotal</span>
                  <span className="font-medium text-dark-700 dark:text-white">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-dark-500 text-sm">Discount</span>
                  <div className="flex-1 flex justify-end gap-2">
                    <input type="number" className="w-16 bg-white dark:bg-dark-700 border border-dark-200 dark:border-dark-600 rounded px-1 text-right text-sm" value={discount} onChange={e => setDiscount(e.target.value)} />
                    <select className="bg-transparent text-sm" value={discountType} onChange={e => setDiscountType(e.target.value)}>
                      <option value="fixed">$</option>
                      <option value="percentage">%</option>
                    </select>
                  </div>
                </div>
                {(taxRate > 0 || hasProductTax) && (
                  <div className="flex justify-between text-sm">
                    <span className="text-dark-500">{hasProductTax ? 'Tax (Product tax rules)' : `Tax (${taxRate}%)`}</span>
                    <span className="font-medium">{formatCurrency(taxAmount)}</span>
                  </div>
                )}
                <div className="pt-4 border-t border-dark-200 dark:border-dark-700 flex justify-between items-end">
                  <span className="text-lg font-bold">Total Due</span>
                  <span className="text-2xl font-black text-primary-600">{formatCurrency(total)}</span>
                </div>
                {!isEditMode && paymentType === 'partial' && (
                  <div className="flex justify-between text-sm text-amber-600 font-bold">
                    <span>Balance to AR</span>
                    <span>{formatCurrency(balanceDue)}</span>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Sidebar / Settings */}
        <div className="space-y-6">
          <Card title="Customer" headerRight={<Button size="sm" variant="outline" icon={UserPlus} onClick={() => setShowAddCustomer(true)}>Add Customer</Button>}>
            <Select
              label="Select Customer *"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              options={[
                { value: '', label: 'Select Customer' },
                ...customers.map(c => ({ value: c.id, label: `${c.name} (${formatCurrency(c.balance)} current bal)` }))
              ]}
            />
            {customerId && (
              <div className="mt-4 p-3 rounded-xl bg-primary-50 dark:bg-primary-900/20 text-xs text-primary-700 space-y-1">
                <div className="flex justify-between"><span>Credit Limit:</span><span>{formatCurrency(customers.find(c => c.id == customerId)?.credit_limit || 0)}</span></div>
                <div className="flex justify-between font-bold text-sm"><span>New Balance:</span><span>{formatCurrency((parseFloat(customers.find(c => c.id == customerId)?.balance || 0)) + balanceDue)}</span></div>
              </div>
            )}
          </Card>

          <Card title="Reference">
            <Input label="Invoice Number" placeholder="Auto-generated if blank" disabled />
            <Input label="Invoice Date" type="date" value={new Date().toISOString().split('T')[0]} disabled />
          </Card>
        </div>
      </div>

      <Modal
        isOpen={showAddCustomer}
        onClose={() => setShowAddCustomer(false)}
        title="Add Customer"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowAddCustomer(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleQuickCustomer} loading={savingCustomer}>Save Customer</Button>
          </>
        }
      >
        <form onSubmit={handleQuickCustomer} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Input label="Customer Name *" value={quickCustomer.name} onChange={(e) => setQuickCustomer((f) => ({ ...f, name: e.target.value }))} className="md:col-span-2" required />
          <Input label="Phone" value={quickCustomer.phone} onChange={(e) => setQuickCustomer((f) => ({ ...f, phone: e.target.value }))} />
          <Input label="Email" value={quickCustomer.email} onChange={(e) => setQuickCustomer((f) => ({ ...f, email: e.target.value }))} />
          <Input label="Address" value={quickCustomer.address} onChange={(e) => setQuickCustomer((f) => ({ ...f, address: e.target.value }))} className="md:col-span-2" />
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
