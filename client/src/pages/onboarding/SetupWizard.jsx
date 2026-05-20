import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { Building, MapPin, DollarSign, BookOpen, Scale, Users, Truck, Package, Calculator, CheckCircle2, ChevronRight, ChevronLeft } from 'lucide-react';

const STEPS = [
  { id: 1, name: 'Company', icon: Building, desc: 'Business details' },
  { id: 2, name: 'Branch', icon: MapPin, desc: 'Main location' },
  { id: 3, name: 'Finance', icon: DollarSign, desc: 'Currency & Year' },
  { id: 4, name: 'Accounts', icon: BookOpen, desc: 'Chart of Accounts' },
  { id: 5, name: 'Balances', icon: Scale, desc: 'Opening balances' },
  { id: 6, name: 'Customers', icon: Users, desc: 'Initial customers' },
  { id: 7, name: 'Suppliers', icon: Truck, desc: 'Initial suppliers' },
  { id: 8, name: 'Products', icon: Package, desc: 'Opening stock' },
  { id: 9, name: 'Taxes', icon: Calculator, desc: 'Rules & Rates' },
  { id: 10, name: 'Review', icon: CheckCircle2, desc: 'Finalize setup' }
];

export default function SetupWizard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  
  // States array to store all form bodies
  const [data, setData] = useState({
    company: { name: '', type: 'Shop', owner: '', email: '', phone: '', address: '', timezone: 'UTC' },
    branch: { name: 'Main Branch', code: 'HQ', phone: '', address: '' },
    finance: { currency: 'USD', symbol: '$', yearStart: '2026-01-01', yearEnd: '2026-12-31', precision: '2' },
    accounts: [
      { tempId: 1, code: '1000', name: 'Cash in Hand', type: 'asset', is_system: true },
      { tempId: 2, code: '1010', name: 'Bank Account', type: 'asset', is_system: true },
      { tempId: 3, code: '1200', name: 'Accounts Receivable', type: 'asset', is_system: true },
      { tempId: 4, code: '1300', name: 'Inventory Asset', type: 'asset', is_system: true },
      { tempId: 5, code: '2000', name: 'Accounts Payable', type: 'liability', is_system: true },
      { tempId: 6, code: '2100', name: 'Loans Payable', type: 'liability', is_system: true },
      { tempId: 7, code: '3000', name: 'Owner Capital', type: 'equity', is_system: true },
      { tempId: 8, code: '4000', name: 'Sales Revenue', type: 'income', is_system: false },
      { tempId: 9, code: '5000', name: 'General Expense', type: 'expense', is_system: false },
      { tempId: 10, code: '5010', name: 'Salary Expense', type: 'expense', is_system: false },
      { tempId: 11, code: '5020', name: 'Rent Expense', type: 'expense', is_system: false },
    ],
    openingBalances: { cash: '0', bank: '0', ar: '0', ap: '0', loans: '0' },
    customers: [],
    suppliers: [],
    products: [],
    taxes: { defaultTaxRate: '0', taxInclusive: 'false' },
  });

  const updateData = (section, key, val) => {
    setData(prev => ({ ...prev, [section]: { ...prev[section], [key]: val } }));
  };

  const next = () => setCurrentStep(prev => Math.min(prev + 1, 10));
  const prev = () => setCurrentStep(prev => Math.max(prev - 1, 1));

  const submitWizard = async () => {
    setLoading(true);
    try {
      await api.post('/setup/initialize', data);
      localStorage.setItem('onboarding_completed', 'true');
      toast.success('Setup completed successfully!');
      window.location.href = '/'; 
    } catch (e) {
      console.error(e);
      toast.error(e.response?.data?.message || e.response?.data?.error || e.message || 'Setup failed. Please check the network log.');
    }
    setLoading(false);
  };

  const StepGuard = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold">Company Profile</h2>
            <p className="text-sm text-dark-500 mb-4">Enter your business foundational details.</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Company Name</label>
                <input value={data.company.name} onChange={e => updateData('company', 'name', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" placeholder="e.g. My SuperShop" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Business Type</label>
                <select value={data.company.type} onChange={e => updateData('company', 'type', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700">
                  <option>Shop</option><option>Supermarket</option><option>Pharmacy</option><option>Electronics</option><option>Wholesale</option>
                </select>
              </div>
              <div>
                 <label className="block text-sm font-medium mb-1">Owner Name</label>
                 <input value={data.company.owner} onChange={e => updateData('company', 'owner', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
              </div>
              <div>
                 <label className="block text-sm font-medium mb-1">Phone Number</label>
                 <input value={data.company.phone} onChange={e => updateData('company', 'phone', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
              </div>
              <div className="col-span-2">
                 <label className="block text-sm font-medium mb-1">Address</label>
                 <input value={data.company.address} onChange={e => updateData('company', 'address', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
              </div>
            </div>
          </div>
        );
      case 2:
        return (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold">Branch / Location</h2>
            <p className="text-sm text-dark-500 mb-4">Set up your main operating location.</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Branch Name</label>
                <input value={data.branch.name} onChange={e => updateData('branch', 'name', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
              </div>
              <div>
                 <label className="block text-sm font-medium mb-1">Branch Code (Optional)</label>
                 <input value={data.branch.code} onChange={e => updateData('branch', 'code', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
              </div>
              <div className="col-span-2">
                 <label className="block text-sm font-medium mb-1">Branch Address</label>
                 <input value={data.branch.address} onChange={e => updateData('branch', 'address', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
              </div>
            </div>
          </div>
        );
      case 3:
        return (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold">Financial Settings</h2>
            <div className="grid grid-cols-2 gap-4">
               <div>
                 <label className="block text-sm font-medium mb-1">Base Currency Code</label>
                 <input value={data.finance.currency} onChange={e => updateData('finance', 'currency', e.target.value)} placeholder="e.g. USD, KES, SOS" className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
               </div>
               <div>
                 <label className="block text-sm font-medium mb-1">Currency Symbol</label>
                 <input value={data.finance.symbol} onChange={e => updateData('finance', 'symbol', e.target.value)} placeholder="e.g. $, Ksh, -sh" className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
               </div>
               <div>
                 <label className="block text-sm font-medium mb-1">Financial Year Start</label>
                 <input type="date" value={data.finance.yearStart} onChange={e => updateData('finance', 'yearStart', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
               </div>
               <div>
                 <label className="block text-sm font-medium mb-1">Financial Year End</label>
                 <input type="date" value={data.finance.yearEnd} onChange={e => updateData('finance', 'yearEnd', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
               </div>
            </div>
          </div>
        );
      case 4:
        return (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold">Chart of Accounts</h2>
            <p className="text-sm text-dark-500 mb-4">We've generated these essential accounts for you representing your default ledger.</p>
            <div className="max-h-80 overflow-y-auto border border-dark-200 dark:border-dark-700 rounded-xl">
              <table className="w-full text-left text-sm text-dark-600 dark:text-dark-300">
                 <thead className="bg-dark-50 dark:bg-dark-800 sticky top-0">
                    <tr><th className="p-3">Code</th><th className="p-3">Name</th><th className="p-3">Type</th></tr>
                 </thead>
                 <tbody>
                    {data.accounts.map(acc => (
                      <tr key={acc.tempId} className="border-t border-dark-100 dark:border-dark-700">
                         <td className="p-3">{acc.code}</td>
                         <td className="p-3 font-medium">{acc.name}{acc.is_system && <span className="ml-2 text-[10px] bg-primary-100 text-primary-700 px-1 rounded">System</span>}</td>
                         <td className="p-3 capitalize">{acc.type}</td>
                      </tr>
                    ))}
                 </tbody>
              </table>
            </div>
          </div>
        );
      case 5:
        return (
          <div className="space-y-4 animate-fadeIn">
            <div className="bg-primary-50 dark:bg-primary-900/10 p-4 rounded-xl mb-4">
               <h2 className="text-xl font-bold text-primary-600 dark:text-primary-400">Opening Balances</h2>
               <p className="text-sm mt-1">Enter your exact starting balances so your financials are 100% accurate from Day 1.</p>
            </div>
            <div className="grid grid-cols-2 gap-8">
               <div className="space-y-4">
                  <h3 className="font-semibold border-b pb-2 dark:border-dark-700">Assets (What you own)</h3>
                  <div>
                    <label className="block text-sm mb-1 text-dark-600 dark:text-dark-300">Cash in Hand</label>
                    <input type="number" value={data.openingBalances.cash} onChange={e => updateData('openingBalances', 'cash', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
                  </div>
                  <div>
                    <label className="block text-sm mb-1 text-dark-600 dark:text-dark-300">Bank Balance</label>
                    <input type="number" value={data.openingBalances.bank} onChange={e => updateData('openingBalances', 'bank', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
                  </div>
                  <div>
                    <label className="block text-sm mb-1 text-dark-600 dark:text-dark-300">Accounts Receivable (Due to you)</label>
                    <input type="number" value={data.openingBalances.ar} onChange={e => updateData('openingBalances', 'ar', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
                  </div>
                  <div className="bg-dark-50 dark:bg-dark-800 p-3 rounded-lg border border-dark-200 dark:border-dark-700">
                     <p className="text-xs text-dark-500">Inventory Value (Auto-calculated from Step 8 products)</p>
                  </div>
               </div>
               <div className="space-y-4">
                  <h3 className="font-semibold border-b pb-2 dark:border-dark-700">Liabilities (What you owe)</h3>
                  <div>
                    <label className="block text-sm mb-1 text-dark-600 dark:text-dark-300">Accounts Payable (Owed to suppliers)</label>
                    <input type="number" value={data.openingBalances.ap} onChange={e => updateData('openingBalances', 'ap', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
                  </div>
                  <div>
                    <label className="block text-sm mb-1 text-dark-600 dark:text-dark-300">Loans Payable</label>
                    <input type="number" value={data.openingBalances.loans} onChange={e => updateData('openingBalances', 'loans', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
                  </div>
                  <div className="bg-emerald-50 dark:bg-emerald-900/10 p-3 rounded-lg mt-4 border border-emerald-200 dark:border-emerald-800">
                     <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Equity (Owner Capital)</p>
                     <p className="text-xs mt-1">This will be automatically plugged to balance your assets and liabilities perfectly ensuring your Trial Balance rests at zero!</p>
                  </div>
               </div>
            </div>
          </div>
        );
      case 6:
      case 7:
        const isCust = currentStep === 6;
        const target = isCust ? 'customers' : 'suppliers';
        const addEntity = () => setData(s => ({ ...s, [target]: [...s[target], { tempId: Date.now(), name: '', phone: '', openingBalance: 0 }] }));
        const editEntity = (id, f, v) => setData(s => ({ ...s, [target]: s[target].map(e => e.tempId === id ? { ...e, [f]: v } : e) }));
        const dropEntity = (id) => setData(s => ({ ...s, [target]: s[target].filter(e => e.tempId !== id) }));
        return (
          <div className="space-y-4 animate-fadeIn">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">{isCust ? 'Customers' : 'Suppliers'} Setup</h2>
              <button onClick={addEntity} className="bg-primary-500 text-white px-4 py-2 rounded-xl text-sm font-medium">+ Add Row</button>
            </div>
            <p className="text-sm text-dark-500">Add any existing active {target} you want to initialize.</p>
            {data[target].length === 0 ? <p className="p-8 text-center border-dashed border-2 rounded-xl">No {target} added yet.</p> : (
            <div className="max-h-80 overflow-y-auto border border-dark-200 dark:border-dark-700 rounded-xl">
               <table className="w-full text-left text-sm">
                  <thead className="bg-dark-50 dark:bg-dark-800 text-dark-600 dark:text-dark-300">
                     <tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3 text-right">Opening Balance</th><th className="p-3 w-16"></th></tr>
                  </thead>
                  <tbody>
                     {data[target].map(e => (
                       <tr key={e.tempId} className="border-t border-dark-100 dark:border-dark-700">
                          <td className="p-2"><input value={e.name} onChange={(ev)=>editEntity(e.tempId, 'name', ev.target.value)} className="w-full p-2 border rounded-lg bg-transparent" placeholder="Name" /></td>
                          <td className="p-2"><input value={e.phone} onChange={(ev)=>editEntity(e.tempId, 'phone', ev.target.value)} className="w-full p-2 border rounded-lg bg-transparent" placeholder="Phone" /></td>
                          <td className="p-2"><input type="number" value={e.openingBalance} onChange={(ev)=>editEntity(e.tempId, 'openingBalance', ev.target.value)} className="w-full p-2 border rounded-lg bg-transparent text-right" /></td>
                          <td className="p-2 text-center"><button onClick={()=>dropEntity(e.tempId)} className="text-danger hover:underline text-xs">Remove</button></td>
                       </tr>
                     ))}
                  </tbody>
               </table>
            </div>)}
          </div>
        );
      case 8:
        const addP = () => setData(s => ({ ...s, products: [...s.products, { tempId: Date.now(), name: '', costPrice: 0, sellingPrice: 0, openingStock: 0 }] }));
        const editP = (id, f, v) => setData(s => ({ ...s, products: s.products.map(e => e.tempId === id ? { ...e, [f]: v } : e) }));
        const dropP = (id) => setData(s => ({ ...s, products: s.products.filter(e => e.tempId !== id) }));
        const calculatedInv = data.products.reduce((acc, p) => acc + ((parseFloat(p.costPrice)||0)*(parseFloat(p.openingStock)||0)), 0);
        return (
          <div className="space-y-4 animate-fadeIn">
            <div className="flex justify-between items-center">
              <div>
                 <h2 className="text-xl font-bold">Products & Opening Stock</h2>
                 <p className="text-sm text-dark-500 mt-1">Total Expected Inventory Value: <strong className="text-primary-500">{data.finance.symbol}{calculatedInv.toLocaleString()}</strong></p>
              </div>
              <button onClick={addP} className="bg-primary-500 text-white px-4 py-2 rounded-xl text-sm font-medium">+ Add Product</button>
            </div>
            {data.products.length === 0 ? <p className="p-8 text-center border-dashed border-2 rounded-xl">No products added yet.</p> : (
            <div className="max-h-[400px] overflow-y-auto border border-dark-200 dark:border-dark-700 rounded-xl">
               <table className="w-full text-left text-sm">
                  <thead className="bg-dark-50 dark:bg-dark-800 text-dark-600 dark:text-dark-300">
                     <tr><th className="p-3">Product Name</th><th className="p-3 w-32">Cost Price</th><th className="p-3 w-32">Selling Price</th><th className="p-3 w-32">Opening Qty</th><th className="p-3 w-16"></th></tr>
                  </thead>
                  <tbody>
                     {data.products.map(p => (
                       <tr key={p.tempId} className="border-t border-dark-100 dark:border-dark-700">
                          <td className="p-2"><input value={p.name} onChange={(ev)=>editP(p.tempId, 'name', ev.target.value)} className="w-full p-2 border rounded-lg bg-transparent" placeholder="Name" /></td>
                          <td className="p-2"><input type="number" value={p.costPrice} onChange={(ev)=>editP(p.tempId, 'costPrice', ev.target.value)} className="w-full p-2 border rounded-lg bg-transparent text-right" /></td>
                          <td className="p-2"><input type="number" value={p.sellingPrice} onChange={(ev)=>editP(p.tempId, 'sellingPrice', ev.target.value)} className="w-full p-2 border rounded-lg bg-transparent text-right" /></td>
                          <td className="p-2"><input type="number" value={p.openingStock} onChange={(ev)=>editP(p.tempId, 'openingStock', ev.target.value)} className="w-full p-2 border rounded-lg bg-transparent text-right" /></td>
                          <td className="p-2 text-center"><button onClick={()=>dropP(p.tempId)} className="text-danger hover:underline text-xs">Remove</button></td>
                       </tr>
                     ))}
                  </tbody>
               </table>
            </div>)}
          </div>
        );
      case 9:
        return (
          <div className="space-y-4 animate-fadeIn">
            <h2 className="text-xl font-bold">Taxes & Pricing Rules</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Default Sales Tax (%)</label>
                <input type="number" value={data.taxes.defaultTaxRate} onChange={e => updateData('taxes', 'defaultTaxRate', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Is Tax Inclusive?</label>
                <select value={data.taxes.taxInclusive} onChange={e => updateData('taxes', 'taxInclusive', e.target.value)} className="w-full p-2 border rounded-xl dark:bg-dark-800 dark:border-dark-700">
                  <option value="true">Yes, Prices Include Tax</option>
                  <option value="false">No, Add Tax To Total</option>
                </select>
              </div>
            </div>
          </div>
        );
      case 10:
        const finalInv = data.products.reduce((acc, p) => acc + ((parseFloat(p.costPrice)||0)*(parseFloat(p.openingStock)||0)), 0);
        return (
          <div className="space-y-6 animate-fadeIn text-center py-8">
            <div className="w-20 h-20 bg-primary-100 text-primary-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 size={40} />
            </div>
            <h2 className="text-2xl font-bold">Ready to Launch!</h2>
            <p className="text-dark-500 max-w-md mx-auto">We're about to provision your brand new inventory ledger based on everything you provided.</p>
            
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 text-left max-w-3xl mx-auto">
              <div className="p-4 bg-dark-50 dark:bg-dark-800 rounded-xl">
                 <p className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1">Company</p>
                 <p className="font-bold">{data.company.name}</p>
                 <p className="text-xs text-dark-500">{data.branch.name}</p>
              </div>
              <div className="p-4 bg-dark-50 dark:bg-dark-800 rounded-xl">
                 <p className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1">Entities</p>
                 <p className="font-bold">{data.customers.length} Customers</p>
                 <p className="text-xs font-bold">{data.suppliers.length} Suppliers</p>
              </div>
              <div className="p-4 bg-dark-50 dark:bg-dark-800 rounded-xl">
                 <p className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1">Stock</p>
                 <p className="font-bold">{data.products.length} Products</p>
                 <p className="text-xs font-bold text-emerald-600">{data.finance.symbol}{finalInv.toLocaleString()} Inv. Asset</p>
              </div>
              <div className="p-4 bg-dark-50 dark:bg-dark-800 rounded-xl">
                 <p className="text-xs font-semibold text-dark-400 uppercase tracking-wider mb-1">Cash & Bank</p>
                 <p className="font-bold">{data.finance.symbol}{(parseFloat(data.openingBalances.cash) + parseFloat(data.openingBalances.bank)).toLocaleString()}</p>
                 <p className="text-xs text-dark-500">Starting Liquidity</p>
              </div>
            </div>
          </div>
        );
      default: return null;
    }
  };

  return (
    <div className="min-h-screen bg-dark-50 dark:bg-dark-900 flex flex-col font-sans text-dark-900 dark:text-white">
       <header className="h-16 flex items-center justify-between px-8 bg-white border-b border-dark-200 dark:bg-dark-900/80 dark:border-white/10 sticky top-0 z-10 glass">
         <div className="flex items-center gap-3">
           <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-500 to-indigo-600 flex items-center justify-center font-bold text-white shadow-lg">H</div>
           <span className="font-bold text-lg">Hiilsan Setup</span>
         </div>
         <div className="text-sm font-medium bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 px-3 py-1.5 rounded-full">
           Step {currentStep} of 10
         </div>
       </header>

       <div className="flex-1 flex overflow-hidden">
         {/* Sidebar Steps */}
         <aside className="w-64 border-r border-dark-200 dark:border-dark-700 bg-white/50 dark:bg-dark-800/20 p-6 hidden lg:block overflow-y-auto">
            <h3 className="text-xs font-bold uppercase tracking-widest text-dark-400 mb-6">Setup Outline</h3>
            <div className="space-y-1">
              {STEPS.map((step) => {
                const Icon = step.icon;
                const isPast = step.id < currentStep;
                const isCurr = step.id === currentStep;
                return (
                  <div key={step.id} className={`flex items-start gap-3 p-3 rounded-xl transition-all ${isCurr ? 'bg-primary-500 text-white shadow-lg shadow-primary-500/30' : isPast ? 'text-primary-500 cursor-pointer hover:bg-dark-100 dark:hover:bg-dark-800' : 'text-dark-400 cursor-not-allowed'}`} onClick={() => isPast && setCurrentStep(step.id)}>
                    <Icon size={18} className="mt-0.5 opacity-90" />
                    <div>
                      <p className={`text-sm font-semibold ${!isCurr && isPast ? 'text-dark-900 dark:text-white' : ''}`}>{step.name}</p>
                      <p className={`text-[11px] ${isCurr ? 'text-white/80' : 'text-dark-400'}`}>{step.desc}</p>
                    </div>
                  </div>
                )
              })}
            </div>
         </aside>

         {/* Wizard Content */}
         <main className="flex-1 overflow-y-auto p-6 lg:p-10 hide-scrollbar shadow-inner bg-white dark:bg-dark-950">
            <div className="max-w-4xl mx-auto h-full flex flex-col">
              <div className="flex-1">
                 {StepGuard()}
              </div>

              <div className="mt-12 pt-6 border-t border-dark-200 dark:border-dark-700 flex items-center justify-between">
                <button onClick={prev} disabled={currentStep === 1 || loading} className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium transition-colors ${currentStep === 1 ? 'opacity-0' : 'hover:bg-dark-100 dark:hover:bg-dark-800'}`}>
                   <ChevronLeft size={16} /> Back
                </button>
                {currentStep < 10 ? (
                  <button onClick={next} className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-8 py-2.5 rounded-xl text-sm font-medium transition-all shadow-lg hover:-translate-y-0.5">
                    Continue <ChevronRight size={16} />
                  </button>
                ) : (
                  <button onClick={submitWizard} disabled={loading} className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-8 py-2.5 rounded-xl text-sm font-medium shadow-lg shadow-emerald-600/30 w-full md:w-auto justify-center disabled:opacity-50 transition-all hover:scale-105">
                     {loading ? 'Initializing...' : 'Initialize System'} <CheckCircle2 size={16} />
                  </button>
                )}
              </div>
            </div>
         </main>
       </div>
    </div>
  );
}
