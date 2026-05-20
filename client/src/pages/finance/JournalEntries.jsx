import { useState, useEffect } from 'react';
import api from '../../services/api';
import { PageHeader, Card, Button, Modal, DataTable, Pagination, Select, Input } from '../../components/ui';
import { formatDateTime, formatCurrency } from '../../utils/helpers';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function JournalEntries() {
  const [entries, setEntries] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({});
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ description: '', reference: '', items: [{ account_id: '', type: 'debit', amount: 0 }, { account_id: '', type: 'credit', amount: 0 }] });

  const fetchEntries = async () => {
    setLoading(true);
    try { const { data } = await api.get('/journal-entries', { params: { page, limit: 15 } }); setEntries(data.data); setMeta({ total: data.total, pages: data.pages, page: data.page }); } catch (e) {}
    setLoading(false);
  };

  useEffect(() => {
    fetchEntries();
    api.get('/accounts').then(r => setAccounts(r.data.data || r.data || []));
  }, [page]);

  const addItem = () => setForm(f => ({ ...f, items: [...f.items, { account_id: '', type: 'debit', amount: 0 }] }));
  const removeItem = (i) => setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }));
  const updateItem = (i, key, val) => setForm(f => {
    const items = [...f.items]; items[i] = { ...items[i], [key]: val }; return { ...f, items };
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/journal-entries', form); toast.success('Journal entry posted');
      setShowModal(false); setForm({ description: '', reference: '', items: [{ account_id: '', type: 'debit', amount: 0 }, { account_id: '', type: 'credit', amount: 0 }] }); fetchEntries();
    } catch (e) { toast.error(e.response?.data?.message || 'Error'); }
  };

  const columns = [
    { header: 'Entry #', render: r => <span className="font-mono font-medium text-dark-500">#{r.id}</span> },
    { header: 'Date', render: r => formatDateTime(r.createdAt) },
    { header: 'Description', key: 'description' },
    { header: 'Reference', key: 'reference_no' },
    { header: 'Total Debits', render: r => <span className="font-semibold text-primary-600">{formatCurrency(r.items?.filter(i => i.type==='debit').reduce((s, i)=>s+parseFloat(i.amount),0))}</span> },
    { header: 'Total Credits', render: r => <span className="font-semibold text-primary-600">{formatCurrency(r.items?.filter(i => i.type==='credit').reduce((s, i)=>s+parseFloat(i.amount),0))}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Journal Entries" subtitle="Manual accounting journal entries">
        <Button icon={Plus} onClick={() => setShowModal(true)}>New Entry</Button>
      </PageHeader>
      <Card noPad><DataTable columns={columns} data={entries} loading={loading} /><Pagination page={meta.page} pages={meta.pages} total={meta.total} onChange={setPage} /></Card>
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="New Journal Entry" size="lg" footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button type="submit" form="jeForm">Post Entry</Button></>}>
        <form id="jeForm" onSubmit={handleSubmit} className="space-y-4">
          <Input label="Description *" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} required />
          <Input label="Reference" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} />
          <div>
            <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-2">Lines</label>
            {form.items.map((item, i) => (
              <div key={i} className="flex items-center gap-2 mb-2">
                <select value={item.account_id} onChange={e => updateItem(i, 'account_id', e.target.value)} required className="flex-1 px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent dark:text-white outline-none">
                  <option value="">Select Account</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.code} - {a.name}</option>)}
                </select>
                <select value={item.type} onChange={e => updateItem(i, 'type', e.target.value)} className="w-24 px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent dark:text-white outline-none">
                  <option value="debit">Debit</option><option value="credit">Credit</option>
                </select>
                <input type="number" step="0.01" value={item.amount} onChange={e => updateItem(i, 'amount', e.target.value)} required min="0.01" className="w-32 px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-transparent dark:text-white outline-none" placeholder="Amount" />
                {form.items.length > 2 && <button type="button" onClick={() => removeItem(i)} className="p-1 text-rose-500"><Trash2 size={16} /></button>}
              </div>
            ))}
            <Button variant="ghost" size="sm" icon={Plus} onClick={addItem} type="button">Add Line</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
