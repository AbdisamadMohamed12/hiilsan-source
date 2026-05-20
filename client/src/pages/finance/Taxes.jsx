import { useEffect, useState } from 'react';
import { Badge, Button, Card, DataTable, Input, LoadingSpinner, Modal, PageHeader, Select } from '../../components/ui';
import api from '../../services/api';
import { Edit, PlusCircle, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

const defaultForm = {
  name: '',
  rate: '',
  country: 'Somalia',
  region: '',
  status: 'active',
};

export default function Taxes() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [taxes, setTaxes] = useState([]);
  const [form, setForm] = useState(defaultForm);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/taxes');
      setTaxes(data.data || []);
    } catch (error) {
      toast.error('Failed to load tax rules');
      setTaxes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openNew = () => {
    setEditing(null);
    setForm(defaultForm);
    setShowModal(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      name: row.name || '',
      rate: row.rate ?? '',
      country: row.country || 'Somalia',
      region: row.region || '',
      status: row.status || 'active',
    });
    setShowModal(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        rate: Number(form.rate || 0),
      };
      if (editing) {
        await api.put(`/taxes/${editing.id}`, payload);
        toast.success('Tax rule updated');
      } else {
        await api.post('/taxes', payload);
        toast.success('Tax rule created');
      }
      setShowModal(false);
      await loadData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save tax rule');
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (id) => {
    if (!window.confirm('Deactivate this tax rule?')) return;
    try {
      await api.delete(`/taxes/${id}`);
      toast.success('Tax rule deactivated');
      await loadData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to deactivate tax rule');
    }
  };

  const columns = [
    { header: 'Name', render: (row) => <span className="font-semibold">{row.name}</span> },
    { header: 'Rate', render: (row) => `${Number(row.rate || 0).toFixed(2)}%` },
    { header: 'Country', render: (row) => row.country || '-' },
    { header: 'Region', render: (row) => row.region || '-' },
    {
      header: 'Status',
      render: (row) => <Badge color={row.status === 'active' ? 'success' : 'default'}>{row.status}</Badge>,
    },
    {
      header: 'Actions',
      render: (row) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openEdit(row)}
            className="rounded-md border border-[#d7dde5] p-1.5 text-[#0f766e] hover:bg-[#ecfeff]"
          >
            <Edit size={14} />
          </button>
          <button
            type="button"
            onClick={() => deactivate(row.id)}
            className="rounded-md border border-[#fecaca] p-1.5 text-[#e11d48] hover:bg-[#fff1f2]"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ),
    },
  ];

  if (loading) return <LoadingSpinner size="lg" />;

  return (
    <div className="space-y-6">
      <PageHeader title="Tax Setup" subtitle="Define VAT/Sales Tax rules used by products and invoices">
        <Button icon={PlusCircle} onClick={openNew}>Add Tax Rule</Button>
      </PageHeader>

      <Card title="Tax Rules" noPad>
        <DataTable columns={columns} data={taxes} loading={loading} emptyMessage="No tax rules found" />
      </Card>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Edit Tax Rule' : 'Add Tax Rule'}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" form="taxForm" loading={saving}>{editing ? 'Update' : 'Create'}</Button>
          </>
        )}
      >
        <form id="taxForm" onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            label="Tax Name *"
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            required
          />
          <Input
            label="Rate (%) *"
            type="number"
            step="0.01"
            min="0"
            value={form.rate}
            onChange={(e) => setForm((prev) => ({ ...prev, rate: e.target.value }))}
            required
          />
          <Input
            label="Country"
            value={form.country}
            onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
          />
          <Input
            label="Region"
            value={form.region}
            onChange={(e) => setForm((prev) => ({ ...prev, region: e.target.value }))}
          />
          <Select
            className="md:col-span-2"
            label="Status"
            value={form.status}
            onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
          />
        </form>
      </Modal>
    </div>
  );
}
