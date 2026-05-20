import { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { Button, Card, DataTable, Input, Modal, Pagination, Select } from '../../components/ui';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { DollarSign, Edit, Search, Trash2, UserPlus, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';

const defaultEmployeeForm = {
  name: '',
  email: '',
  phone: '',
  position: '',
  monthly_salary: '',
  status: 'active',
};

const defaultPaymentForm = {
  employee_id: '',
  amount: '',
  payment_date: new Date().toISOString().split('T')[0],
  salary_month: new Date().toISOString().slice(0, 7),
  reference: '',
  notes: '',
};

export default function EmployeePayments() {
  const [employees, setEmployees] = useState([]);
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [payments, setPayments] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  const [loadingPayments, setLoadingPayments] = useState(true);
  const [employeePage, setEmployeePage] = useState(1);
  const [paymentPage, setPaymentPage] = useState(1);
  const [employeeMeta, setEmployeeMeta] = useState({});
  const [paymentMeta, setPaymentMeta] = useState({});
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [showEmployeeModal, setShowEmployeeModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [editingPayment, setEditingPayment] = useState(null);
  const [employeeForm, setEmployeeForm] = useState(defaultEmployeeForm);
  const [paymentForm, setPaymentForm] = useState(defaultPaymentForm);
  const [selectedSource, setSelectedSource] = useState('cash');
  const [processingPayment, setProcessingPayment] = useState(false);

  const fetchEmployees = async () => {
    setLoadingEmployees(true);
    try {
      const { data } = await api.get('/employees', { params: { page: employeePage, limit: 10, search: employeeSearch } });
      setEmployees(data.data || []);
      setEmployeeMeta({ total: data.total || 0, pages: data.pages || 1, page: data.page || 1 });
    } catch (error) {
      toast.error('Failed to load employees');
    } finally {
      setLoadingEmployees(false);
    }
  };

  const fetchEmployeeOptions = async () => {
    try {
      const { data } = await api.get('/employees', { params: { page: 1, limit: 500, status: 'active' } });
      setEmployeeOptions(data.data || []);
    } catch (error) {
      setEmployeeOptions([]);
    }
  };

  const fetchPayments = async () => {
    setLoadingPayments(true);
    try {
      const { data } = await api.get('/employee-payments', { params: { page: paymentPage, limit: 12, search: paymentSearch } });
      setPayments(data.data || []);
      setPaymentMeta({
        total: data.total || 0,
        pages: data.pages || 1,
        page: data.page || 1,
        totalPaid: data.totalPaid || 0,
      });
    } catch (error) {
      toast.error('Failed to load employee payments');
    } finally {
      setLoadingPayments(false);
    }
  };

  useEffect(() => {
    api.get('/bank-accounts').then((res) => setBankAccounts(res.data.data || res.data || []));
    fetchEmployeeOptions();
  }, []);

  useEffect(() => { fetchEmployees(); }, [employeePage, employeeSearch]);
  useEffect(() => { fetchPayments(); }, [paymentPage, paymentSearch]);

  const summary = useMemo(() => {
    const activeEmployees = employees.filter((e) => e.status === 'active').length;
    const monthKey = new Date().toISOString().slice(0, 7);
    const thisMonthPaid = payments
      .filter((p) => String(p.salary_month || '').startsWith(monthKey))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    return {
      totalEmployees: employeeMeta.total || employees.length,
      activeEmployees,
      totalPaid: paymentMeta.totalPaid || 0,
      thisMonthPaid,
    };
  }, [employees, payments, employeeMeta.total, paymentMeta.totalPaid]);

  const resetEmployeeModal = () => {
    setEditingEmployee(null);
    setEmployeeForm(defaultEmployeeForm);
    setShowEmployeeModal(false);
  };

  const handleSaveEmployee = async (event) => {
    event.preventDefault();
    try {
      if (editingEmployee) {
        await api.put(`/employees/${editingEmployee.id}`, employeeForm);
        toast.success('Employee updated');
      } else {
        await api.post('/employees', employeeForm);
        toast.success('Employee created');
      }
      resetEmployeeModal();
      fetchEmployees();
      fetchEmployeeOptions();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save employee');
    }
  };

  const handleEditEmployee = (employee) => {
    setEditingEmployee(employee);
    setEmployeeForm({
      name: employee.name || '',
      email: employee.email || '',
      phone: employee.phone || '',
      position: employee.position || '',
      monthly_salary: employee.monthly_salary || '',
      status: employee.status || 'active',
    });
    setShowEmployeeModal(true);
  };

  const handleDeleteEmployee = async (employeeId) => {
    if (!window.confirm('Delete this employee?')) return;
    try {
      await api.delete(`/employees/${employeeId}`);
      toast.success('Employee deleted');
      fetchEmployees();
      fetchEmployeeOptions();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete employee');
    }
  };

  const openPaymentModal = (employee = null) => {
    setEditingPayment(null);
    setPaymentForm({
      ...defaultPaymentForm,
      employee_id: employee?.id ? String(employee.id) : '',
    });
    setSelectedSource('cash');
    setShowPaymentModal(true);
  };

  const openEditPaymentModal = (payment) => {
    setEditingPayment(payment);
    setPaymentForm({
      employee_id: String(payment.employee_id || payment.employee?.id || ''),
      amount: payment.amount || '',
      payment_date: payment.payment_date || new Date().toISOString().split('T')[0],
      salary_month: payment.salary_month || new Date().toISOString().slice(0, 7),
      reference: payment.reference || '',
      notes: payment.notes || '',
    });
    setSelectedSource(payment.bank_account_id ? `bank_${payment.bank_account_id}` : 'cash');
    setShowPaymentModal(true);
  };

  const handleRecordPayment = async (event) => {
    event.preventDefault();
    setProcessingPayment(true);
    try {
      const isBank = selectedSource.startsWith('bank_');
      const bank_account_id = isBank ? selectedSource.split('_')[1] : null;
      const payload = {
        ...paymentForm,
        amount: Number(paymentForm.amount || 0),
        bank_account_id,
      };

      if (editingPayment) {
        await api.put(`/employee-payments/${editingPayment.id}`, payload);
        toast.success('Employee payment updated');
      } else {
        await api.post('/employee-payments', payload);
        toast.success('Employee payment recorded');
      }

      setShowPaymentModal(false);
      setEditingPayment(null);
      setPaymentForm(defaultPaymentForm);
      setSelectedSource('cash');
      fetchPayments();
      fetchEmployees();
      fetchEmployeeOptions();
      const banksRes = await api.get('/bank-accounts');
      setBankAccounts(banksRes.data.data || banksRes.data || []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to record payment');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleDeletePayment = async (paymentId) => {
    if (!window.confirm('Delete this payment?')) return;
    try {
      await api.delete(`/employee-payments/${paymentId}`);
      toast.success('Employee payment deleted');
      fetchPayments();
      fetchEmployees();
      fetchEmployeeOptions();
      const banksRes = await api.get('/bank-accounts');
      setBankAccounts(banksRes.data.data || banksRes.data || []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete payment');
    }
  };

  const employeeColumns = [
    {
      header: 'Employee',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#0f172a]">{row.name}</p>
          <p className="text-xs text-[#64748b]">{row.position || '-'}</p>
        </div>
      ),
    },
    { header: 'Phone', render: (row) => row.phone || '-' },
    { header: 'Salary', render: (row) => formatCurrency(row.monthly_salary || 0) },
    { header: 'Total Paid', render: (row) => <span className="font-semibold text-emerald-700">{formatCurrency(row.total_paid || 0)}</span> },
    {
      header: 'Status',
      render: (row) => (
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${row.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}>
          {row.status}
        </span>
      ),
    },
    {
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => openPaymentModal(row)} className="rounded-md border border-[#bbf7d0] p-1.5 text-[#047857] hover:bg-[#ecfdf5]">
            <DollarSign size={14} />
          </button>
          <button type="button" onClick={() => handleEditEmployee(row)} className="rounded-md border border-[#d7dde5] p-1.5 text-[#0f766e] hover:bg-[#ecfeff]">
            <Edit size={14} />
          </button>
          <button type="button" onClick={() => handleDeleteEmployee(row.id)} className="rounded-md border border-[#fecaca] p-1.5 text-[#e11d48] hover:bg-[#fff1f2]">
            <Trash2 size={14} />
          </button>
        </div>
      ),
    },
  ];

  const paymentColumns = [
    { header: 'Date', render: (row) => formatDate(row.payment_date) },
    { header: 'Employee', render: (row) => row.employee?.name || '-' },
    { header: 'Month', render: (row) => row.salary_month || '-' },
    { header: 'Method', render: (row) => (row.method === 'bank' ? `Bank - ${row.bankAccount?.bank_name || row.bankAccount?.name || '-'}` : 'Cash') },
    { header: 'Amount', render: (row) => <span className="font-semibold text-rose-600">{formatCurrency(row.amount || 0)}</span> },
    { header: 'Reference', render: (row) => row.reference || '-' },
    {
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => openEditPaymentModal(row)} className="rounded-md border border-[#d7dde5] p-1.5 text-[#0f766e] hover:bg-[#ecfeff]">
            <Edit size={14} />
          </button>
          <button type="button" onClick={() => handleDeletePayment(row.id)} className="rounded-md border border-[#fecaca] p-1.5 text-[#e11d48] hover:bg-[#fff1f2]">
            <Trash2 size={14} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f172a]">Employee Payments</h1>
          <p className="text-sm text-[#64748b]">Manage employees and record salary payments</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" icon={UserPlus} onClick={() => { setEditingEmployee(null); setEmployeeForm(defaultEmployeeForm); setShowEmployeeModal(true); }}>
            Add Employee
          </Button>
          <Button icon={Wallet} onClick={() => openPaymentModal()}>Record Payment</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-3"><p className="text-xs text-[#64748b]">Employees</p><p className="mt-1 text-3xl font-bold text-[#0f172a]">{summary.totalEmployees}</p></div>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-3"><p className="text-xs text-[#64748b]">Active</p><p className="mt-1 text-3xl font-bold text-[#0f172a]">{summary.activeEmployees}</p></div>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-3"><p className="text-xs text-[#64748b]">Total Paid</p><p className="mt-1 text-3xl font-bold text-[#0f172a]">{formatCurrency(summary.totalPaid)}</p></div>
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-3"><p className="text-xs text-[#64748b]">This Month</p><p className="mt-1 text-3xl font-bold text-[#0f172a]">{formatCurrency(summary.thisMonthPaid)}</p></div>
      </div>

      <Card title="Employees" headerRight={(
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94a3b8]" />
          <input type="text" value={employeeSearch} onChange={(e) => { setEmployeeSearch(e.target.value); setEmployeePage(1); }} placeholder="Search employees..." className="h-9 rounded-lg border border-[#d7dde5] bg-white pl-8 pr-3 text-sm outline-none" />
        </div>
      )}>
        <DataTable columns={employeeColumns} data={employees} loading={loadingEmployees} emptyMessage="No employees found" />
        <Pagination page={employeeMeta.page} pages={employeeMeta.pages} total={employeeMeta.total} onChange={setEmployeePage} />
      </Card>

      <Card title="Payment History" headerRight={(
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94a3b8]" />
          <input type="text" value={paymentSearch} onChange={(e) => { setPaymentSearch(e.target.value); setPaymentPage(1); }} placeholder="Search payment by employee..." className="h-9 rounded-lg border border-[#d7dde5] bg-white pl-8 pr-3 text-sm outline-none" />
        </div>
      )}>
        <DataTable columns={paymentColumns} data={payments} loading={loadingPayments} emptyMessage="No payment history" />
        <Pagination page={paymentMeta.page} pages={paymentMeta.pages} total={paymentMeta.total} onChange={setPaymentPage} />
      </Card>

      <Modal
        isOpen={showEmployeeModal}
        onClose={resetEmployeeModal}
        title={editingEmployee ? 'Edit Employee' : 'Add Employee'}
        footer={<><Button variant="secondary" onClick={resetEmployeeModal}>Cancel</Button><Button type="submit" form="employeeForm">{editingEmployee ? 'Update' : 'Create'}</Button></>}
      >
        <form id="employeeForm" onSubmit={handleSaveEmployee} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input label="Name *" value={employeeForm.name} onChange={(e) => setEmployeeForm((f) => ({ ...f, name: e.target.value }))} required />
          <Input label="Position" value={employeeForm.position} onChange={(e) => setEmployeeForm((f) => ({ ...f, position: e.target.value }))} />
          <Input label="Phone" value={employeeForm.phone} onChange={(e) => setEmployeeForm((f) => ({ ...f, phone: e.target.value }))} />
          <Input label="Email" type="email" value={employeeForm.email} onChange={(e) => setEmployeeForm((f) => ({ ...f, email: e.target.value }))} />
          <Input label="Monthly Salary" type="number" step="0.01" value={employeeForm.monthly_salary} onChange={(e) => setEmployeeForm((f) => ({ ...f, monthly_salary: e.target.value }))} />
          <Select label="Status" value={employeeForm.status} onChange={(e) => setEmployeeForm((f) => ({ ...f, status: e.target.value }))} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} />
        </form>
      </Modal>

      <Modal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        title={editingPayment ? 'Edit Employee Payment' : 'Record Employee Payment'}
        footer={<><Button variant="secondary" onClick={() => setShowPaymentModal(false)}>Cancel</Button><Button type="submit" form="paymentForm" loading={processingPayment}>{editingPayment ? 'Update Payment' : 'Record Payment'}</Button></>}
      >
        <form id="paymentForm" onSubmit={handleRecordPayment} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Select
            label="Employee *"
            value={paymentForm.employee_id}
            onChange={(e) => setPaymentForm((f) => ({ ...f, employee_id: e.target.value }))}
            options={[{ value: '', label: 'Select employee' }, ...employeeOptions.map((emp) => ({ value: emp.id, label: `${emp.name}${emp.position ? ` (${emp.position})` : ''}` }))]}
            required
            className="md:col-span-2"
          />
          <Input label="Amount *" type="number" step="0.01" value={paymentForm.amount} onChange={(e) => setPaymentForm((f) => ({ ...f, amount: e.target.value }))} required />
          <Input label="Payment Date *" type="date" value={paymentForm.payment_date} onChange={(e) => setPaymentForm((f) => ({ ...f, payment_date: e.target.value }))} required />
          <Input label="Salary Month (YYYY-MM)" value={paymentForm.salary_month} onChange={(e) => setPaymentForm((f) => ({ ...f, salary_month: e.target.value }))} />
          <Select
            label="Payment Source *"
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            options={[{ value: 'cash', label: 'Cash' }, ...bankAccounts.map((acc) => ({ value: `bank_${acc.id}`, label: `Bank - ${acc.bank_name || acc.name} (${formatCurrency(acc.balance)})` }))]}
            className="md:col-span-2"
            required
          />
          <Input label="Reference" value={paymentForm.reference} onChange={(e) => setPaymentForm((f) => ({ ...f, reference: e.target.value }))} />
          <Input label="Notes" value={paymentForm.notes} onChange={(e) => setPaymentForm((f) => ({ ...f, notes: e.target.value }))} className="md:col-span-2" />
        </form>
      </Modal>
    </div>
  );
}
