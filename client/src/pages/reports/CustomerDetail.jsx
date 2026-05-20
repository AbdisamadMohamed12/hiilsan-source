import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { Card, LoadingSpinner, DataTable, Badge } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { ArrowLeft, User } from 'lucide-react';

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [statement, setStatement] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStatement = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/customers/${id}/statement`);
        setStatement(res.data);
      } catch (error) {
        console.error('Failed to fetch customer statement', error);
      } finally {
        setLoading(false);
      }
    };
    fetchStatement();
  }, [id]);

  if (loading) return <LoadingSpinner size="lg" />;
  if (!statement?.customer) return <div className="p-8 text-center text-dark-500">Customer not found.</div>;

  const { customer, sales = [], payments = [] } = statement;

  // Combine sales and payments into a single ledger array
  let ledger = [];
  
  sales.forEach(s => {
    // 1. Add the invoice charge for the full total
    ledger.push({
      date: s.sale_date || s.created_at,
      type: 'Invoice',
      reference: s.invoice_no,
      amount: parseFloat(s.total),
      description: `Invoice for ${s.items?.length || 0} items`,
      isCharge: true
    });

    // 2. Add the payment made at checkout (if any)
    const paidAtCheckout = parseFloat(s.paid || 0);
    if (paidAtCheckout > 0) {
      ledger.push({
        date: s.sale_date || s.created_at,
        type: 'Payment',
        reference: `${s.invoice_no}-PAY`,
        amount: paidAtCheckout,
        description: `Payment at checkout (${s.payment_method || 'cash'})`,
        isCharge: false
      });
    }
  });

  payments.forEach(p => {
    ledger.push({
      date: p.date || p.created_at,
      type: 'Payment',
      reference: p.reference || `PAY-${p.id}`,
      amount: parseFloat(p.amount),
      description: `Payment via ${p.method}`,
      isCharge: false
    });
  });

  // Sort by date initially to calculate opening balance
  ledger.sort((a, b) => new Date(a.date) - new Date(b.date));

  // Calculate Net Ledger Change
  let totalLedgerCharges = 0;
  let totalLedgerPayments = 0;
  ledger.forEach(entry => {
    if (entry.isCharge) totalLedgerCharges += entry.amount;
    else totalLedgerPayments += entry.amount;
  });

  const netLedgerChange = totalLedgerCharges - totalLedgerPayments;
  const openingBalance = parseFloat(customer.balance || 0) - netLedgerChange;

  // Inject Opening Balance if it exists
  if (Math.abs(openingBalance) > 0.01) {
    ledger.unshift({
      date: customer.created_at || 'Before first transaction',
      type: 'Adjustment',
      reference: 'OPENING-BAL',
      amount: Math.abs(openingBalance),
      description: 'Opening Balance / Manual Adjustments',
      isCharge: openingBalance > 0
    });
  }

  // Calculate running balance from the top down
  let runningBalance = 0;
  ledger = ledger.map(entry => {
    if (entry.isCharge) {
      runningBalance += entry.amount;
    } else {
      runningBalance -= entry.amount;
    }
    return { ...entry, runningBalance };
  });

  // Finally, sort descending for the table view
  ledger.sort((a, b) => {
    if (a.reference === 'OPENING-BAL') return 1; // Keep opening balance at bottom
    if (b.reference === 'OPENING-BAL') return -1;
    return new Date(b.date) - new Date(a.date);
  });

  const ledgerCols = [
    { header: 'Date', key: 'date', render: r => formatDate(r.date) },
    { header: 'Type', key: 'type', render: r => (
      <Badge color={r.isCharge ? 'warning' : 'success'}>
        {r.type}
      </Badge>
    )},
    { header: 'Reference', key: 'reference' },
    { header: 'Description', key: 'description' },
    { header: 'Amount', key: 'amount', render: r => (
      <span className={r.isCharge ? 'text-dark-800 font-bold' : 'text-emerald-600 font-bold'}>
        {r.isCharge ? '' : '-'} {formatCurrency(r.amount)}
      </span>
    )},
    { header: 'Running Balance', key: 'runningBalance', render: r => <span className="font-bold">{formatCurrency(r.runningBalance)}</span> }
  ];

  return (
    <div className="space-y-6 animate-fadeIn max-w-[1200px] mx-auto pb-10">
      <div className="flex items-center gap-4 mb-4">
        <button onClick={() => navigate('/reports/customer')} className="p-2 bg-white border border-dark-200 rounded-xl hover:bg-dark-50 text-dark-500 transition-colors">
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-dark-900">{customer.name}</h1>
          <p className="text-sm text-dark-500">{customer.phone} | {customer.email || 'No email'}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="md:col-span-1">
          <div className="flex flex-col items-center justify-center text-center p-4">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mb-4">
              <User size={32} />
            </div>
            <p className="text-sm text-dark-500 uppercase tracking-widest font-bold mb-1">Current Balance Due</p>
            <p className={`text-4xl font-black ${customer.balance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {formatCurrency(customer.balance)}
            </p>
          </div>
        </Card>
        
        <Card className="md:col-span-3">
          <h3 className="text-sm font-bold text-dark-800 uppercase tracking-wider border-b border-dark-100 pb-3 mb-4">Account Summary</h3>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="text-xs text-dark-500 font-bold mb-1">Total Invoiced</p>
              <p className="text-2xl font-bold text-dark-800">{formatCurrency(sales.reduce((s, x) => s + parseFloat(x.total), 0))}</p>
              <p className="text-xs text-dark-400 mt-1">{sales.length} Invoices</p>
            </div>
            <div>
              <p className="text-xs text-dark-500 font-bold mb-1">Total Payments Received</p>
              <p className="text-2xl font-bold text-emerald-600">
                {formatCurrency(
                  payments.reduce((s, x) => s + parseFloat(x.amount), 0) + 
                  sales.reduce((s, x) => s + parseFloat(x.paid || 0), 0)
                )}
              </p>
              <p className="text-xs text-dark-400 mt-1">{payments.length + sales.filter(s => parseFloat(s.paid) > 0).length} Payments</p>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Customer Ledger (Statement)" noPad>
        <DataTable columns={ledgerCols} data={ledger} emptyMessage="No transactions recorded for this customer." />
      </Card>
    </div>
  );
}
