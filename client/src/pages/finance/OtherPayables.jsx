import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Input, Badge, StatCard, Select } from '../../components/ui';
import { Plus, Edit, Trash2, CreditCard } from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function OtherPayables() {
  const [payables, setPayables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ description: '', amount: '', category: 'Notes Payable', date: new Date().toISOString().split('T')[0], reference: '', notes: '' });

  const categories = [
    'Notes Payable',
    'Amanat Payable',
    'Loan Payable',
    'Vendor Advance',
    'Other Payable',
  ];

  const fetch = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/other-payables', { params: { page, limit: 20 } });
      setPayables(data.data);
      setMeta({ total: data.total, pages: data.pages, page: data.page });
    } catch (e) {
      toast.error('Failed to load payables');
    }
    setLoading(false);
  };

  useEffect(() => {
    fetch();
  }, [page]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/other-payables/${editing.id}`, form);
        toast.success('Payable updated');
      } else {
        await api.post('/other-payables', form);
        toast.success('Payable created');
      }
      setShowModal(false);
      setEditing(null);
      fetch();
    } catch (e) {
      toast.error('Failed to save payable');
    }
  };

  const handleEdit = (item) => {
    setEditing(item);
    setForm({
      description: item.description || '',
      amount: item.amount || '',
      category: item.category || 'Notes Payable',
      date: item.date || new Date().toISOString().split('T')[0],
      reference: item.reference || '',
      notes: item.notes || '',
    });
    setShowModal(true);
  };

  const handleNew = () => {
    setEditing(null);
    setForm({ description: '', amount: '', category: 'Notes Payable', date: new Date().toISOString().split('T')[0], reference: '', notes: '' });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this payable?')) return;
    try {
      await api.delete(`/other-payables/${id}`);
      toast.success('Payable deleted');
      fetch();
    } catch (e) {
      toast.error('Failed to delete payable');
    }
  };

  const total = payables.reduce((sum, item) => sum + parseFloat(item.amount || 0), 0);

  const columns = [
    { header: 'Date', render: (row) => formatDate(row.date) },
    { header: 'Description', render: (row) => <span className="font-medium dark:text-white">{row.description}</span> },
    { header: 'Type', render: (row) => <Badge color="warning">{row.category}</Badge> },
    { header: 'Amount', render: (row) => <span className="font-bold text-rose-500">{formatCurrency(row.amount)}</span> },
    { header: 'Reference', render: (row) => <span className="text-xs font-mono text-dark-400">{row.reference || '-'}</span> },
    { header: 'Notes', render: (row) => <span className="text-sm text-dark-500">{row.notes || '-'}</span> },
    {
      header: 'Actions', render: (row) => (
        <div className="flex gap-1">
          <button onClick={() => handleEdit(row)} className="p-1.5 rounded-lg hover:bg-primary-50 dark:hover:bg-primary-900/20 text-primary-500"><Edit size={15} /></button>
          <button onClick={() => handleDelete(row.id)} className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500"><Trash2 size={15} /></button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Other Payables" subtitle="Track notes payable, amanat payable and similar liabilities"><Button icon={Plus} onClick={handleNew}>Add Payable</Button></PageHeader>
      <StatCard title="Total Other Payables" value={formatCurrency(total)} icon={CreditCard} color="danger" />
      <Card noPad>
        <DataTable columns={columns} data={payables} loading={loading} />
        <Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} />
      </Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Payable' : 'Add Other Payable'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="payableForm">{editing ? 'Update' : 'Create'}</Button>
          </>
        )}
      >
        <form id="payableForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Description *" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} required />
          <Input label="Amount *" type="number" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} required />
          <Select label="Payable Type" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} options={categories.map((category) => ({ value: category, label: category }))} />
          <Input label="Date" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
          <Input label="Reference" value={form.reference} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} />
          <Input label="Notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </form>
      </Modal>
    </div>
  );
}
