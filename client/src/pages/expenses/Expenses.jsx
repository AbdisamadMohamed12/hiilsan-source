import { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input, Select } from '../../components/ui';
import { formatCurrency, formatDate, getStatusColor } from '../../utils/helpers';
import { Edit, ListTree, Plus, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Expenses() {
  const [expenses, setExpenses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [categoryEditing, setCategoryEditing] = useState(null);
  const [categoryName, setCategoryName] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [form, setForm] = useState({
    expense_category_id: '',
    amount: '',
    description: '',
    date: new Date().toISOString().split('T')[0],
    bank_account_id: '',
    status: 'approved',
  });

  const fetchCategories = async () => {
    try {
      const response = await api.get('/expense-categories');
      setCategories(response.data.data || []);
    } catch (error) {
      toast.error('Failed to load categories');
    }
  };

  const fetchExpenses = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/expenses', { params: { page, limit: 15, search } });
      setExpenses(data.data || []);
      setMeta({
        total: data.total,
        pages: data.pages,
        page: data.page,
        totalAmount: data.totalAmount,
      });
    } catch (error) {
      toast.error('Failed to load expenses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
    api.get('/bank-accounts').then((res) => {
      const banks = res.data.data || res.data || [];
      setBankAccounts(banks);
    });
  }, []);

  useEffect(() => {
    fetchExpenses();
  }, [page, search]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    try {
      if (editing) {
        await api.put(`/expenses/${editing.id}`, form);
        toast.success('Expense updated');
      } else {
        await api.post('/expenses', form);
        toast.success('Expense created');
      }
      setShowModal(false);
      setEditing(null);
      fetchExpenses();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error');
    }
  };

  const handleEdit = (expense) => {
    setEditing(expense);
    setForm({
      expense_category_id: expense.expense_category_id,
      amount: expense.amount,
      description: expense.description || '',
      date: expense.date,
      bank_account_id: expense.bank_account_id || '',
      status: expense.status,
    });
    setShowModal(true);
  };

  const handleNew = () => {
    setEditing(null);
    setForm({
      expense_category_id: '',
      amount: '',
      description: '',
      date: new Date().toISOString().split('T')[0],
      bank_account_id: bankAccounts.length > 0 ? bankAccounts[0].id : '',
      status: 'approved',
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this expense?')) return;
    try {
      await api.delete(`/expenses/${id}`);
      toast.success('Deleted');
      fetchExpenses();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed');
    }
  };

  const handleCategorySave = async (event) => {
    event.preventDefault();
    if (!categoryName.trim()) {
      toast.error('Category name is required');
      return;
    }
    try {
      if (categoryEditing) {
        await api.put(`/expense-categories/${categoryEditing.id}`, { name: categoryName.trim() });
        toast.success('Category updated');
      } else {
        await api.post('/expense-categories', { name: categoryName.trim() });
        toast.success('Category created');
      }
      setCategoryEditing(null);
      setCategoryName('');
      fetchCategories();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save category');
    }
  };

  const handleCategoryDelete = async (id) => {
    if (!window.confirm('Delete this category?')) return;
    try {
      await api.delete(`/expense-categories/${id}`);
      toast.success('Category deleted');
      if (String(form.expense_category_id) === String(id)) {
        setForm((prev) => ({ ...prev, expense_category_id: '' }));
      }
      fetchCategories();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete category');
    }
  };

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.name?.toLowerCase().includes(categorySearch.toLowerCase().trim())),
    [categories, categorySearch],
  );

  const getBankName = (bankId) => {
    const bank = bankAccounts.find((b) => b.id === Number(bankId));
    return bank ? (bank.bank_name || bank.name) : 'Cash';
  };

  const columns = [
    { header: 'Date', render: (r) => formatDate(r.date) },
    { header: 'Category', render: (r) => r.category?.name || '-' },
    { header: 'Description', key: 'description' },
    { header: 'Amount', render: (r) => <span className="font-semibold text-rose-500">{formatCurrency(r.amount)}</span> },
    { header: 'Account', render: (r) => <span className="capitalize">{getBankName(r.bank_account_id)}</span> },
    { header: 'Status', render: (r) => <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(r.status)}`}>{r.status}</span> },
    {
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-1">
          <button onClick={() => handleEdit(r)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500">
            <Edit size={15} />
          </button>
          <button onClick={() => handleDelete(r.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500">
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-dark-900 dark:text-white">Expenses</h1>
          <p className="text-sm text-dark-500 dark:text-dark-400 mt-1">
            Total Expenses: <span className="font-semibold text-rose-500">{formatCurrency(meta.totalAmount)}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={ListTree}
            onClick={() => {
              setShowCategoryModal(true);
              setCategoryEditing(null);
              setCategoryName('');
            }}
          >
            Expense Categories
          </Button>
          <Button icon={Plus} onClick={handleNew}>Add Expense</Button>
        </div>
      </div>

      <Card>
        <div className="relative max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
          <input
            type="text"
            placeholder="Search expenses..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent focus:border-primary-500 outline-none dark:text-white"
          />
        </div>
      </Card>

      <Card noPad>
        <DataTable columns={columns} data={expenses} loading={loading} />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Edit Expense' : 'Add Expense'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="expForm">{editing ? 'Update' : 'Create'}</Button>
          </>
        )}
      >
        <form id="expForm" onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Select
            label="Category *"
            value={form.expense_category_id}
            onChange={(e) => setForm((f) => ({ ...f, expense_category_id: e.target.value }))}
            options={[{ value: '', label: 'Select Category' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
            className="md:col-span-2"
            required
          />
          <Input label="Amount *" type="number" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} required />
          <Input label="Date *" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} required />
          <Select
            label="Pay From Account *"
            value={form.bank_account_id}
            onChange={(e) => setForm((f) => ({ ...f, bank_account_id: e.target.value }))}
            options={bankAccounts.map((a) => ({ value: a.id, label: `${a.bank_name || a.name} ($${a.balance})` }))}
            required
          />
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
            options={[{ value: 'approved', label: 'Approved' }, { value: 'pending', label: 'Pending' }]}
          />
          <Input label="Description" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="md:col-span-2" />
        </form>
      </Modal>

      <Modal
        isOpen={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        title="Expense Categories"
        size="lg"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowCategoryModal(false)}>Close</Button>
            <Button type="submit" form="expenseCategoryForm">{categoryEditing ? 'Update Category' : 'Create Category'}</Button>
          </>
        )}
      >
        <div className="space-y-4">
          <form id="expenseCategoryForm" onSubmit={handleCategorySave} className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
            <Input label="Category Name *" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} required />
            {categoryEditing && (
              <Button type="button" variant="secondary" onClick={() => { setCategoryEditing(null); setCategoryName(''); }}>
                Cancel Edit
              </Button>
            )}
          </form>

          <div className="relative max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400" />
            <input
              type="text"
              placeholder="Search categories..."
              value={categorySearch}
              onChange={(e) => setCategorySearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent focus:border-primary-500 outline-none dark:text-white"
            />
          </div>

          <div className="max-h-[320px] overflow-y-auto rounded-xl border border-[#e2e8f0]">
            {filteredCategories.map((category) => (
              <div key={category.id} className="flex items-center justify-between border-b border-[#eef2f7] px-3 py-2 last:border-b-0">
                <p className="font-medium text-[#0f172a]">{category.name}</p>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => { setCategoryEditing(category); setCategoryName(category.name || ''); }} className="p-1.5 rounded-lg hover:bg-primary-50 text-primary-500">
                    <Edit size={15} />
                  </button>
                  <button type="button" onClick={() => handleCategoryDelete(category.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
            {filteredCategories.length === 0 && <p className="px-3 py-8 text-center text-sm text-[#64748b]">No categories found</p>}
          </div>
        </div>
      </Modal>
    </div>
  );
}
