const bcrypt = require('bcryptjs');
const { sequelize, Role, Permission, Branch, User, Setting, Unit, Account } = require('../models');

const seed = async () => {
  try {
    await sequelize.sync({ force: true });
    console.log('🗑️  Database cleared & synced');

    const roles = await Role.bulkCreate([
      { name: 'Super Admin', slug: 'super_admin', description: 'Full system access' },
      { name: 'Admin', slug: 'admin', description: 'Administrative access' },
      { name: 'Accountant', slug: 'accountant', description: 'Financial management' },
      { name: 'Manager', slug: 'manager', description: 'Operations management' },
      { name: 'Cashier', slug: 'cashier', description: 'POS and sales' },
      { name: 'Staff', slug: 'staff', description: 'Basic access' },
    ]);
    console.log('✅ Roles seeded');

    const modules = ['dashboard', 'products', 'sales', 'purchases', 'customers', 'suppliers', 'expenses', 'finance', 'reports', 'settings', 'users', 'audit_logs'];
    const permData = [];
    for (const role of roles) {
      for (const mod of modules) {
        const isSA = role.slug === 'super_admin';
        const isAdmin = role.slug === 'admin';
        const isAcct = role.slug === 'accountant';
        const isMgr = role.slug === 'manager';
        const isCashier = role.slug === 'cashier';
        permData.push({
          role_id: role.id,
          module: mod,
          can_view: true,
          can_create: isSA || isAdmin || (isAcct && ['expenses', 'finance'].includes(mod)) || (isMgr && !['settings', 'users', 'audit_logs'].includes(mod)) || (isCashier && ['sales'].includes(mod)),
          can_edit: isSA || isAdmin || (isAcct && ['expenses', 'finance'].includes(mod)) || (isMgr && !['settings', 'users', 'audit_logs'].includes(mod)),
          can_delete: isSA || isAdmin,
        });
      }
    }
    await Permission.bulkCreate(permData);
    console.log('✅ Permissions seeded');

    const password = await bcrypt.hash('password123', 12);
    await User.create({
      name: 'Super Admin',
      email: 'admin@hiilsan.com',
      password,
      role_id: roles.find((r) => r.slug === 'super_admin').id,
      phone: '0611000001',
      status: 'active',
    });
    console.log('✅ Admin user seeded');

    await Branch.create({
      name: 'Main Branch',
      address: 'Main Branch',
      phone: '0611000001',
      email: 'main@hiilsan.com',
      manager: 'Super Admin',
      status: 'active',
    });
    console.log('✅ Branch seeded');

    await Unit.bulkCreate([
      { name: 'Piece', short_name: 'pcs' },
      { name: 'Kilogram', short_name: 'kg' },
      { name: 'Box', short_name: 'box' },
    ]);
    console.log('✅ Units seeded');

    await Account.bulkCreate([
      { code: '1000', name: 'Cash', type: 'asset', balance: 0, is_system: true },
      { code: '1010', name: 'Bank', type: 'asset', balance: 0, is_system: true },
      { code: '2000', name: 'Accounts Payable', type: 'liability', balance: 0, is_system: true },
      { code: '3000', name: 'Owner Equity', type: 'equity', balance: 0, is_system: true },
      { code: '4000', name: 'Sales Revenue', type: 'income', balance: 0, is_system: true },
      { code: '5000', name: 'Cost of Goods Sold', type: 'expense', balance: 0, is_system: true },
    ]);
    console.log('✅ Chart of accounts seeded');

    await Setting.bulkCreate([
      { key: 'company_name', value: 'Hiilsan Inventory', group: 'company' },
      { key: 'company_address', value: 'Head Office', group: 'company' },
      { key: 'company_phone', value: '0611000001', group: 'company' },
      { key: 'company_email', value: 'info@hiilsan.com', group: 'company' },
      { key: 'currency', value: 'USD', group: 'general' },
      { key: 'currency_symbol', value: '$', group: 'general' },
      { key: 'timezone', value: 'Africa/Mogadishu', group: 'general' },
      { key: 'invoice_prefix', value: 'INV-', group: 'invoice' },
      { key: 'purchase_prefix', value: 'PO-', group: 'invoice' },
      { key: 'low_stock_threshold', value: '10', group: 'inventory' },
    ]);
    console.log('✅ Settings seeded');

    console.log('\n🎉 Minimal seed complete. No sample business transactions were created.');
    console.log('📧 Login: admin@hiilsan.com / password123');
    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding error:', error);
    process.exit(1);
  }
};

seed();
