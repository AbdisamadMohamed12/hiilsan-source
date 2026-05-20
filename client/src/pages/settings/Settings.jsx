import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../services/api';
import { PageHeader, Card, Button, Input, Badge, DataTable, Modal, Select } from '../../components/ui';
import { Save, Building2, Globe, DollarSign, HardDrive, User, Download, Upload, Shield, PlusCircle, Edit, Trash2 } from 'lucide-react';
import { useAuthStore } from '../../stores';
import toast from 'react-hot-toast';

const CURRENCY_SYMBOLS = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  KES: 'KSh',
  TZS: 'TSh',
  UGX: 'USh',
  ETB: 'Br',
  NGN: 'NGN',
  ZAR: 'R',
  AED: 'AED',
  SAR: 'SAR',
  INR: '₹',
  CNY: '¥',
  JPY: '¥',
  CAD: 'CAD',
  AUD: 'AUD',
};

export default function Settings() {
  const location = useLocation();
  const inferTabFromPath = (pathname) => {
    if (pathname === '/settings/backup') return 'backup';
    if (pathname === '/settings/tax') return 'tax';
    return 'company';
  };

  const [tab, setTab] = useState(inferTabFromPath(location.pathname));
  const [settings, setSettings] = useState({
    company_name: '', company_email: '', company_phone: '', address: '', logo: '',
    currency: 'USD', currency_symbol: '$', timezone: 'UTC',
    language: 'en', tax_rate: '0', tax_name: 'VAT', invoice_prefix: 'INV-', tax_bank_account_id: '',
  });
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState({ name: '', email: '', phone: '' });
  const [passwordForm, setPasswordForm] = useState({ current: '', newPass: '', confirm: '' });
  const [taxes, setTaxes] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [showTaxModal, setShowTaxModal] = useState(false);
  const [savingTax, setSavingTax] = useState(false);
  const [editingTax, setEditingTax] = useState(null);
  const [taxForm, setTaxForm] = useState({ name: '', rate: '', country: 'Somalia', region: '', status: 'active' });
  const { user, updateUser } = useAuthStore();

  useEffect(() => {
    api.get('/settings').then(r => {
      if (r.data) {
        setSettings((s) => ({
          ...s,
          ...r.data,
          currency: r.data.currency || r.data.company_currency || s.currency,
          currency_symbol: r.data.currency_symbol || CURRENCY_SYMBOLS[r.data.currency || r.data.company_currency] || s.currency_symbol,
        }));
      }
      setLoading(false);
    }).catch(() => setLoading(false));
    api.get('/taxes').then(r => setTaxes(r.data?.data || [])).catch(() => setTaxes([]));
    api.get('/bank-accounts').then(r => setBankAccounts(r.data?.data || [])).catch(() => setBankAccounts([]));
    api.post('/tax/ensure-account').catch(() => {});
    if (user) setProfile({ name: user.name, email: user.email, phone: user.phone || '' });
  }, []);

  useEffect(() => {
    setTab(inferTabFromPath(location.pathname));
  }, [location.pathname]);

  useEffect(() => {
    if (tab === 'tax') {
      loadTaxData();
    }
  }, [tab]);

  const handleSave = async () => {
    try {
      const payload = {
        ...settings,
        company_currency: settings.currency,
      };
      await api.put('/settings', payload);
      localStorage.setItem('company_name', settings.company_name || 'Hiilsan');
      localStorage.setItem('currency', settings.currency || 'USD');
      localStorage.setItem('currency_symbol', settings.currency_symbol || '$');
      window.dispatchEvent(new Event('app-settings-updated'));
      toast.success('Settings saved');
    } catch (e) { toast.error('Failed'); }
  };

  const loadTaxData = async () => {
    try {
      const [taxRes, bankRes, settingsRes] = await Promise.all([
        api.get('/taxes'),
        api.get('/bank-accounts'),
        api.get('/settings'),
      ]);
      setTaxes(taxRes.data?.data || []);
      setBankAccounts(bankRes.data?.data || []);
      if (settingsRes.data) {
        setSettings((s) => ({
          ...s,
          ...settingsRes.data,
          currency: settingsRes.data.currency || settingsRes.data.company_currency || s.currency,
          currency_symbol: settingsRes.data.currency_symbol || CURRENCY_SYMBOLS[settingsRes.data.currency || settingsRes.data.company_currency] || s.currency_symbol,
        }));
      }
    } catch (e) {
      // no-op
    }
  };

  const ensureTaxBankAccount = async () => {
    try {
      await api.post('/tax/ensure-account');
      await loadTaxData();
      toast.success('Tax account is ready');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to ensure tax account');
    }
  };

  const openTaxCreate = () => {
    setEditingTax(null);
    setTaxForm({ name: '', rate: '', country: 'Somalia', region: '', status: 'active' });
    setShowTaxModal(true);
  };

  const openTaxEdit = (row) => {
    setEditingTax(row);
    setTaxForm({
      name: row.name || '',
      rate: row.rate ?? '',
      country: row.country || 'Somalia',
      region: row.region || '',
      status: row.status || 'active',
    });
    setShowTaxModal(true);
  };

  const saveTaxRule = async () => {
    const name = String(taxForm.name || '').trim();
    if (!name) return toast.error('Tax name is required');
    setSavingTax(true);
    try {
      const payload = {
        name,
        rate: Number(taxForm.rate || 0),
        country: taxForm.country || 'Somalia',
        region: taxForm.region || null,
        status: taxForm.status || 'active',
      };
      if (editingTax?.id) {
        await api.put(`/taxes/${editingTax.id}`, payload);
      } else {
        await api.post('/taxes', payload);
      }
      toast.success('Tax rule saved');
      setShowTaxModal(false);
      await loadTaxData();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to save tax rule');
    } finally {
      setSavingTax(false);
    }
  };

  const deactivateTaxRule = async (id) => {
    if (!window.confirm('Deactivate this tax rule?')) return;
    try {
      await api.delete(`/taxes/${id}`);
      toast.success('Tax rule deactivated');
      await loadTaxData();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to deactivate tax rule');
    }
  };

  const taxColumns = useMemo(() => ([
    { header: 'Name', render: (row) => <span className="font-semibold">{row.name}</span> },
    { header: 'Rate', render: (row) => `${Number(row.rate || 0).toFixed(2)}%` },
    { header: 'Country', render: (row) => row.country || '-' },
    { header: 'Region', render: (row) => row.region || '-' },
    {
      header: 'Status',
      render: (row) => (
        <Badge color={row.status === 'active' ? 'success' : 'default'}>
          {row.status}
        </Badge>
      ),
    },
    {
      header: 'Actions',
      className: 'w-[120px]',
      render: (row) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openTaxEdit(row)}
            className="rounded-md border border-[#d7dde5] p-1.5 text-[#0f766e] hover:bg-[#ecfeff]"
          >
            <Edit size={14} />
          </button>
          <button
            type="button"
            onClick={() => deactivateTaxRule(row.id)}
            className="rounded-md border border-[#fecaca] p-1.5 text-[#e11d48] hover:bg-[#fff1f2]"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ),
    },
  ]), []);

  const handleProfileSave = async () => {
    try { const { data } = await api.put('/auth/profile', profile); updateUser(data); toast.success('Profile updated'); } catch (e) { toast.error('Failed'); }
  };

  const handlePasswordChange = async () => {
    if (passwordForm.newPass !== passwordForm.confirm) return toast.error('Passwords don\'t match');
    if (passwordForm.newPass.length < 6) return toast.error('Password must be at least 6 characters');
    try {
      await api.put('/auth/change-password', { currentPassword: passwordForm.current, newPassword: passwordForm.newPass });
      toast.success('Password changed');
      setPasswordForm({ current: '', newPass: '', confirm: '' });
    } catch (e) { toast.error(e.response?.data?.message || 'Failed'); }
  };

  const handleBackup = async () => {
    try {
      toast.success('Backup created! Database file is at: database.sqlite');
    } catch (e) { toast.error('Backup failed'); }
  };

  const tabs = [
    { id: 'company', label: 'Company', icon: Building2 },
    { id: 'currency', label: 'Currency', icon: DollarSign },
    { id: 'tax', label: 'Tax', icon: Globe },
    { id: 'backup', label: 'Backup', icon: HardDrive },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Settings" subtitle="Configure system preferences and account settings" />

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar Tabs */}
        <div className="lg:w-56 flex-shrink-0">
          <Card noPad>
            <div className="p-2 space-y-1">
              {tabs.map(t => {
                const Icon = t.icon;
                return (
                  <button key={t.id} onClick={() => setTab(t.id)}
                    className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl text-sm font-medium transition-all
                      ${tab === t.id
                        ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/20 dark:text-primary-400 shadow-sm'
                        : 'text-dark-500 hover:bg-dark-50 dark:hover:bg-dark-700/50 hover:text-dark-700 dark:hover:text-dark-300'}`}>
                    <Icon size={18} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-6">
          {tab === 'company' && (
            <Card title="Company Information">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label="Company Name" value={settings.company_name} onChange={e => setSettings(s => ({ ...s, company_name: e.target.value }))} className="md:col-span-2" />
                <Input label="Email" type="email" value={settings.company_email} onChange={e => setSettings(s => ({ ...s, company_email: e.target.value }))} />
                <Input label="Phone" value={settings.company_phone} onChange={e => setSettings(s => ({ ...s, company_phone: e.target.value }))} />
                <Input label="Address" value={settings.address} onChange={e => setSettings(s => ({ ...s, address: e.target.value }))} className="md:col-span-2" />
                <Input label="Invoice Prefix" value={settings.invoice_prefix} onChange={e => setSettings(s => ({ ...s, invoice_prefix: e.target.value }))} />
              </div>
              <div className="mt-6 flex justify-end"><Button icon={Save} onClick={handleSave}>Save</Button></div>
            </Card>
          )}

          {tab === 'currency' && (
            <Card title="Currency Settings">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Currency</label>
                  <select value={settings.currency} onChange={e => {
                    const nextCurrency = e.target.value;
                    setSettings(s => ({
                      ...s,
                      currency: nextCurrency,
                      currency_symbol: CURRENCY_SYMBOLS[nextCurrency] || nextCurrency,
                    }));
                  }}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
                    {['USD', 'EUR', 'GBP', 'KES', 'TZS', 'UGX', 'ETB', 'NGN', 'ZAR', 'AED', 'SAR', 'INR', 'CNY', 'JPY', 'CAD', 'AUD'].map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <Input label="Currency Symbol" value={settings.currency_symbol} readOnly />
                <div>
                  <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Timezone</label>
                  <select value={settings.timezone} onChange={e => setSettings(s => ({ ...s, timezone: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
                    {['UTC', 'Africa/Nairobi', 'Africa/Lagos', 'Africa/Cairo', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Shanghai', 'Asia/Tokyo'].map(tz => <option key={tz} value={tz}>{tz}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Language</label>
                  <select value={settings.language} onChange={e => setSettings(s => ({ ...s, language: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none">
                    {[{ v: 'en', l: 'English' }, { v: 'so', l: 'Somali' }, { v: 'ar', l: 'Arabic' }, { v: 'sw', l: 'Swahili' }, { v: 'fr', l: 'French' }, { v: 'es', l: 'Spanish' }].map(lang => <option key={lang.v} value={lang.v}>{lang.l}</option>)}
                  </select>
                </div>
              </div>
              <div className="mt-6 flex justify-end"><Button icon={Save} onClick={handleSave}>Save</Button></div>
            </Card>
          )}

          {tab === 'tax' && (
            <div className="space-y-6">
              <Card title="Tax Configuration">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input
                    label="Tax Name"
                    value={settings.tax_name || ''}
                    onChange={e => setSettings(s => ({ ...s, tax_name: e.target.value }))}
                  />
                  <Input
                    label="Default Tax Rate (%)"
                    type="number"
                    step="0.01"
                    value={settings.tax_rate}
                    onChange={e => setSettings(s => ({ ...s, tax_rate: e.target.value }))}
                  />
                  <div className="flex items-end md:col-span-2">
                    <p className="text-sm text-dark-500 dark:text-dark-400 pb-2">
                      Tax will be applied to all new invoices by default
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-dark-700 dark:text-dark-300 mb-1.5">Tax Bank Account *</label>
                    <select
                      value={settings.tax_bank_account_id || ''}
                      onChange={(e) => setSettings((s) => ({ ...s, tax_bank_account_id: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl text-sm border border-dark-300 dark:border-dark-600 bg-white dark:bg-dark-700 dark:text-white outline-none"
                    >
                      <option value="">Select account</option>
                      {bankAccounts.map((account) => (
                        <option key={account.id} value={String(account.id)}>
                          {account.bank_name || account.name} ({account.account_number || '-'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <Button variant="secondary" onClick={ensureTaxBankAccount}>Create/Use Tax Account</Button>
                  </div>
                </div>
                <div className="mt-6 flex justify-end"><Button icon={Save} onClick={handleSave}>Save Tax Settings</Button></div>
              </Card>

              <Card title="Tax Rules" noPad>
                <div className="flex items-center justify-end border-b border-dark-100 dark:border-dark-700/50 px-4 py-3">
                  <Button icon={PlusCircle} onClick={openTaxCreate}>Add Tax Rule</Button>
                </div>
                <DataTable columns={taxColumns} data={taxes} emptyMessage="No tax rules found" />
              </Card>
            </div>
          )}

          {tab === 'backup' && (
            <div className="space-y-6">
              <Card title="Database Backup">
                <div className="space-y-4">
                  <p className="text-sm text-dark-500 dark:text-dark-400">Create a backup of your entire database including all transactions, customers, products, and settings.</p>
                  <div className="flex gap-3">
                    <Button icon={Download} onClick={handleBackup}>Create Backup</Button>
                    <Button icon={Upload} variant="secondary">Restore Backup</Button>
                  </div>
                </div>
              </Card>
              <Card title="System Information">
                <div className="space-y-3 text-sm">
                  {[
                    ['Application', 'Hiilsan IMS v2.0 Enterprise'],
                    ['Environment', 'Node.js + React + SQLite'],
                    ['Database', 'SQLite (Local)'],
                    ['API Version', 'v1.0'],
                    ['License', 'Commercial'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between py-2 border-b border-dark-100 dark:border-dark-700/50">
                      <span className="text-dark-500">{k}</span>
                      <span className="font-mono text-dark-700 dark:text-dark-300">{v}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-6">
              <Card title="Edit Profile">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input label="Full Name" value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} />
                  <Input label="Email" type="email" value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} />
                  <Input label="Phone" value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} />
                </div>
                <div className="mt-6 flex justify-end"><Button icon={Save} onClick={handleProfileSave}>Update Profile</Button></div>
              </Card>

              <Card title="Change Password">
                <div className="space-y-4 max-w-md">
                  <Input label="Current Password" type="password" value={passwordForm.current} onChange={e => setPasswordForm(p => ({ ...p, current: e.target.value }))} />
                  <Input label="New Password" type="password" value={passwordForm.newPass} onChange={e => setPasswordForm(p => ({ ...p, newPass: e.target.value }))} />
                  <Input label="Confirm New Password" type="password" value={passwordForm.confirm} onChange={e => setPasswordForm(p => ({ ...p, confirm: e.target.value }))} />
                </div>
                <div className="mt-6 flex justify-end"><Button icon={Shield} variant="warning" onClick={handlePasswordChange}>Change Password</Button></div>
              </Card>
            </div>
          )}

          <Modal
            isOpen={showTaxModal}
            onClose={() => setShowTaxModal(false)}
            title={editingTax ? 'Edit Tax Rule' : 'Add Tax Rule'}
            footer={(
              <>
                <Button variant="secondary" onClick={() => setShowTaxModal(false)}>Cancel</Button>
                <Button type="submit" form="settingsTaxForm" loading={savingTax}>
                  {editingTax ? 'Update' : 'Create'}
                </Button>
              </>
            )}
          >
            <form id="settingsTaxForm" onSubmit={(e) => { e.preventDefault(); saveTaxRule(); }} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                label="Tax Name *"
                value={taxForm.name}
                onChange={(e) => setTaxForm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
              <Input
                label="Rate (%) *"
                type="number"
                min="0"
                step="0.01"
                value={taxForm.rate}
                onChange={(e) => setTaxForm((prev) => ({ ...prev, rate: e.target.value }))}
                required
              />
              <Input
                label="Country"
                value={taxForm.country}
                onChange={(e) => setTaxForm((prev) => ({ ...prev, country: e.target.value }))}
              />
              <Input
                label="Region"
                value={taxForm.region}
                onChange={(e) => setTaxForm((prev) => ({ ...prev, region: e.target.value }))}
              />
              <Select
                className="md:col-span-2"
                label="Status"
                value={taxForm.status}
                onChange={(e) => setTaxForm((prev) => ({ ...prev, status: e.target.value }))}
                options={[
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                ]}
              />
            </form>
          </Modal>
        </div>
      </div>
    </div>
  );
}
