const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// ============ ROLE & PERMISSIONS ============
const Role = sequelize.define('Role', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false, unique: true },
  slug: { type: DataTypes.STRING, allowNull: false, unique: true },
  description: { type: DataTypes.STRING },
});

const Permission = sequelize.define('Permission', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  role_id: { type: DataTypes.INTEGER, allowNull: false },
  module: { type: DataTypes.STRING, allowNull: false },
  can_view: { type: DataTypes.BOOLEAN, defaultValue: false },
  can_create: { type: DataTypes.BOOLEAN, defaultValue: false },
  can_edit: { type: DataTypes.BOOLEAN, defaultValue: false },
  can_delete: { type: DataTypes.BOOLEAN, defaultValue: false },
});

// ============ BRANCH ============
const Branch = sequelize.define('Branch', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  address: { type: DataTypes.TEXT },
  phone: { type: DataTypes.STRING },
  email: { type: DataTypes.STRING },
  manager: { type: DataTypes.STRING },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
});

// ============ USER ============
const User = sequelize.define('User', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  password: { type: DataTypes.STRING, allowNull: false },
  role_id: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 6 },
  branch_id: { type: DataTypes.INTEGER },
  avatar: { type: DataTypes.STRING },
  phone: { type: DataTypes.STRING },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
  last_login: { type: DataTypes.DATE },
});

// ============ CATEGORY ============
const Category = sequelize.define('Category', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT },
  parent_id: { type: DataTypes.INTEGER },
  status: { type: DataTypes.BOOLEAN, defaultValue: true },
});

// ============ BRAND ============
const Brand = sequelize.define('Brand', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT },
  status: { type: DataTypes.BOOLEAN, defaultValue: true },
});

// ============ UNIT ============
const Unit = sequelize.define('Unit', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  short_name: { type: DataTypes.STRING, allowNull: false },
  status: { type: DataTypes.BOOLEAN, defaultValue: true },
});

// ============ UNIT CONVERSION ============
const UnitConversion = sequelize.define('UnitConversion', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  from_unit_id: { type: DataTypes.INTEGER, allowNull: false },
  to_unit_id: { type: DataTypes.INTEGER, allowNull: false },
  factor: { type: DataTypes.DECIMAL(12, 4), allowNull: false },
});

// ============ TAX RULE ============
const Tax = sequelize.define('Tax', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false, unique: true },
  rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
  country: { type: DataTypes.STRING, defaultValue: 'Somalia' },
  region: { type: DataTypes.STRING },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
});

// ============ PRODUCT ============
const Product = sequelize.define('Product', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  sku: { type: DataTypes.STRING, unique: true },
  barcode: { type: DataTypes.STRING, unique: true },
  category_id: { type: DataTypes.INTEGER },
  brand_id: { type: DataTypes.INTEGER },
  unit_id: { type: DataTypes.INTEGER },
  supplier_id: { type: DataTypes.INTEGER },
  tax_id: { type: DataTypes.INTEGER },
  is_taxable: { type: DataTypes.BOOLEAN, defaultValue: true },
  purchase_price: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  selling_price: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  stock_qty: { type: DataTypes.INTEGER, defaultValue: 0 },
  reorder_level: { type: DataTypes.INTEGER, defaultValue: 10 },
  unit: { type: DataTypes.STRING, defaultValue: 'pcs' },
  expiry_date: { type: DataTypes.DATEONLY },
  image: { type: DataTypes.STRING },
  description: { type: DataTypes.TEXT },
  batch_number: { type: DataTypes.STRING },
  serial_number: { type: DataTypes.STRING },
  branch_id: { type: DataTypes.INTEGER },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
});

// ============ CUSTOMER ============
const Customer = sequelize.define('Customer', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING },
  phone: { type: DataTypes.STRING },
  address: { type: DataTypes.TEXT },
  city: { type: DataTypes.STRING },
  credit_limit: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  balance: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
});

// ============ SUPPLIER ============
const Supplier = sequelize.define('Supplier', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING },
  phone: { type: DataTypes.STRING },
  address: { type: DataTypes.TEXT },
  city: { type: DataTypes.STRING },
  company: { type: DataTypes.STRING },
  balance: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
});

// ============ SALE ============
const Sale = sequelize.define('Sale', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  invoice_no: { type: DataTypes.STRING, unique: true, allowNull: false },
  customer_id: { type: DataTypes.INTEGER },
  user_id: { type: DataTypes.INTEGER, allowNull: false },
  branch_id: { type: DataTypes.INTEGER },
  subtotal: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  discount: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  discount_type: { type: DataTypes.ENUM('fixed', 'percentage'), defaultValue: 'fixed' },
  tax: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  tax_rate: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
  tax_allocated: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  total: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  paid: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  due: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  payment_method: { type: DataTypes.ENUM('cash', 'card', 'bank', 'mobile_money', 'split'), defaultValue: 'cash' },
  bank_account_id: { type: DataTypes.INTEGER },
  payment_status: { type: DataTypes.ENUM('paid', 'partial', 'unpaid'), defaultValue: 'unpaid' },
  status: { type: DataTypes.ENUM('completed', 'pending', 'returned', 'cancelled'), defaultValue: 'completed' },
  notes: { type: DataTypes.TEXT },
  sale_date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
});

// ============ SALE ITEM ============
const SaleItem = sequelize.define('SaleItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  sale_id: { type: DataTypes.INTEGER, allowNull: false },
  product_id: { type: DataTypes.INTEGER, allowNull: false },
  product_name: { type: DataTypes.STRING },
  qty: { type: DataTypes.INTEGER, allowNull: false },
  price: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  cost_price: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  discount: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  tax: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  total: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
});

// ============ RETURN ============
const Return = sequelize.define('Return', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  return_no: { type: DataTypes.STRING, unique: true },
  sale_id: { type: DataTypes.INTEGER },
  customer_id: { type: DataTypes.INTEGER },
  user_id: { type: DataTypes.INTEGER },
  warehouse_id: { type: DataTypes.INTEGER },
  subtotal: { type: DataTypes.DECIMAL(12,2), defaultValue: 0 },
  discount: { type: DataTypes.DECIMAL(12,2), defaultValue: 0 },
  tax: { type: DataTypes.DECIMAL(12,2), defaultValue: 0 },
  total: { type: DataTypes.DECIMAL(12,2), defaultValue: 0 },
  return_date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  resolution: { type: DataTypes.ENUM('refund','credit','apply'), defaultValue: 'refund' },
  status: { type: DataTypes.ENUM('draft','pending','approved','refunded','credited','applied','cancelled'), defaultValue: 'approved' },
  reason: { type: DataTypes.STRING },
  notes: { type: DataTypes.TEXT },
});

// ============ RETURN ITEM ============
const ReturnItem = sequelize.define('ReturnItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  return_id: { type: DataTypes.INTEGER, allowNull: false },
  sale_item_id: { type: DataTypes.INTEGER },
  product_id: { type: DataTypes.INTEGER, allowNull: false },
  product_name: { type: DataTypes.STRING },
  qty: { type: DataTypes.INTEGER, defaultValue: 0 },
  price: { type: DataTypes.DECIMAL(12,2), defaultValue: 0 },
  discount: { type: DataTypes.DECIMAL(12,2), defaultValue: 0 },
  tax: { type: DataTypes.DECIMAL(12,2), defaultValue: 0 },
  total: { type: DataTypes.DECIMAL(12,2), defaultValue: 0 },
});

// ============ PURCHASE ============
const Purchase = sequelize.define('Purchase', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  reference_no: { type: DataTypes.STRING, unique: true, allowNull: false },
  supplier_id: { type: DataTypes.INTEGER },
  user_id: { type: DataTypes.INTEGER, allowNull: false },
  branch_id: { type: DataTypes.INTEGER },
  subtotal: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  discount: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  tax: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  total: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  paid: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  due: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  status: { type: DataTypes.ENUM('received', 'pending', 'partial', 'returned', 'cancelled'), defaultValue: 'received' },
  payment_status: { type: DataTypes.ENUM('paid', 'partial', 'unpaid'), defaultValue: 'unpaid' },
  bank_account_id: { type: DataTypes.INTEGER },
  notes: { type: DataTypes.TEXT },
  purchase_date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
});

// ============ PURCHASE ITEM ============
const PurchaseItem = sequelize.define('PurchaseItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  purchase_id: { type: DataTypes.INTEGER, allowNull: false },
  product_id: { type: DataTypes.INTEGER, allowNull: false },
  product_name: { type: DataTypes.STRING },
  qty: { type: DataTypes.INTEGER, allowNull: false },
  price: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  discount: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  tax: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  total: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
});

// ============ EXPENSE CATEGORY ============
const ExpenseCategory = sequelize.define('ExpenseCategory', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT },
  status: { type: DataTypes.BOOLEAN, defaultValue: true },
});

// ============ EXPENSE ============
const Expense = sequelize.define('Expense', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  expense_category_id: { type: DataTypes.INTEGER, allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  description: { type: DataTypes.TEXT },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  user_id: { type: DataTypes.INTEGER },
  receipt: { type: DataTypes.STRING },
  is_recurring: { type: DataTypes.BOOLEAN, defaultValue: false },
  frequency: { type: DataTypes.ENUM('daily', 'weekly', 'monthly', 'yearly') },
  payment_method: { type: DataTypes.ENUM('cash', 'bank', 'card'), defaultValue: 'cash' },
  bank_account_id: { type: DataTypes.INTEGER },
  status: { type: DataTypes.ENUM('approved', 'pending', 'rejected'), defaultValue: 'approved' },
});

// ============ EMPLOYEE ============
const Employee = sequelize.define('Employee', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING },
  phone: { type: DataTypes.STRING },
  position: { type: DataTypes.STRING },
  monthly_salary: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  total_paid: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
});

// ============ EMPLOYEE PAYMENT ============
const EmployeePayment = sequelize.define('EmployeePayment', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  employee_id: { type: DataTypes.INTEGER, allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  payment_date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  salary_month: { type: DataTypes.STRING }, // e.g. "2026-05"
  method: { type: DataTypes.ENUM('cash', 'bank'), defaultValue: 'cash' },
  bank_account_id: { type: DataTypes.INTEGER },
  reference: { type: DataTypes.STRING },
  notes: { type: DataTypes.TEXT },
  expense_id: { type: DataTypes.INTEGER },
  user_id: { type: DataTypes.INTEGER },
});

// ============ PAYMENT ============
const Payment = sequelize.define('Payment', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  payable_type: { type: DataTypes.STRING, allowNull: false }, // 'sale', 'purchase', 'customer', 'supplier'
  payable_id: { type: DataTypes.INTEGER, allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  method: { type: DataTypes.ENUM('cash', 'card', 'bank', 'mobile_money'), defaultValue: 'cash' },
  bank_account_id: { type: DataTypes.INTEGER },
  reference: { type: DataTypes.STRING },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  notes: { type: DataTypes.TEXT },
  user_id: { type: DataTypes.INTEGER },
});

// ============ BANK ACCOUNT ============
const BankAccount = sequelize.define('BankAccount', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  bank_name: { type: DataTypes.STRING },
  account_number: { type: DataTypes.STRING },
  balance: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
});

// ============ BANK TRANSACTION ============
const BankTransaction = sequelize.define('BankTransaction', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  bank_account_id: { type: DataTypes.INTEGER, allowNull: false },
  user_id: { type: DataTypes.INTEGER },
  type: { type: DataTypes.ENUM('deposit', 'withdrawal', 'transfer'), allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  balance_after: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  description: { type: DataTypes.TEXT },
  reference: { type: DataTypes.STRING },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  to_bank_account_id: { type: DataTypes.INTEGER },
});

// ============ CASH TRANSACTION ============
const CashTransaction = sequelize.define('CashTransaction', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  type: { type: DataTypes.ENUM('in', 'out', 'adjustment'), allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  description: { type: DataTypes.TEXT },
  reference: { type: DataTypes.STRING },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  category: { type: DataTypes.STRING },
});

// ============ ACCOUNT (Chart of Accounts) ============
const Account = sequelize.define('Account', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  code: { type: DataTypes.STRING, unique: true, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  type: { type: DataTypes.ENUM('asset', 'liability', 'equity', 'income', 'expense'), allowNull: false },
  parent_id: { type: DataTypes.INTEGER },
  balance: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  description: { type: DataTypes.TEXT },
  is_system: { type: DataTypes.BOOLEAN, defaultValue: false },
  status: { type: DataTypes.BOOLEAN, defaultValue: true },
});

// ============ JOURNAL ENTRY ============
const JournalEntry = sequelize.define('JournalEntry', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  date: { type: DataTypes.DATEONLY, allowNull: false, defaultValue: DataTypes.NOW },
  reference: { type: DataTypes.STRING },
  description: { type: DataTypes.TEXT },
  user_id: { type: DataTypes.INTEGER },
  status: { type: DataTypes.ENUM('posted', 'draft'), defaultValue: 'posted' },
});

// ============ JOURNAL ITEM ============
const JournalItem = sequelize.define('JournalItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  journal_entry_id: { type: DataTypes.INTEGER, allowNull: false },
  account_id: { type: DataTypes.INTEGER, allowNull: false },
  debit: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  credit: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  description: { type: DataTypes.TEXT },
});

// ============ STOCK MOVEMENT ============
const StockMovement = sequelize.define('StockMovement', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  product_id: { type: DataTypes.INTEGER, allowNull: false },
  type: { type: DataTypes.ENUM('purchase', 'sale', 'sale_return', 'purchase_return', 'transfer_in', 'transfer_out', 'damaged', 'adjustment', 'opening', 'internal_use', 'free_sample', 'theft'), allowNull: false },
  qty_in: { type: DataTypes.INTEGER, defaultValue: 0 },
  qty_out: { type: DataTypes.INTEGER, defaultValue: 0 },
  balance: { type: DataTypes.INTEGER, defaultValue: 0 },
  reference: { type: DataTypes.STRING },
  user_id: { type: DataTypes.INTEGER },
  notes: { type: DataTypes.TEXT },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
});

// ============ STOCK COUNT ============
const StockCount = sequelize.define('StockCount', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  reference_no: { type: DataTypes.STRING, unique: true },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  status: { type: DataTypes.ENUM('draft', 'completed', 'cancelled'), defaultValue: 'draft' },
  notes: { type: DataTypes.TEXT },
  user_id: { type: DataTypes.INTEGER },
  branch_id: { type: DataTypes.INTEGER },
});

// ============ STOCK COUNT ITEM ============
const StockCountItem = sequelize.define('StockCountItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  stock_count_id: { type: DataTypes.INTEGER, allowNull: false },
  product_id: { type: DataTypes.INTEGER, allowNull: false },
  system_qty: { type: DataTypes.INTEGER, defaultValue: 0 },
  physical_qty: { type: DataTypes.INTEGER, defaultValue: 0 },
  difference: { type: DataTypes.INTEGER, defaultValue: 0 },
  notes: { type: DataTypes.TEXT },
});

// ============ TRANSFER ============
const Transfer = sequelize.define('Transfer', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  reference_no: { type: DataTypes.STRING, unique: true },
  from_branch_id: { type: DataTypes.INTEGER },
  to_branch_id: { type: DataTypes.INTEGER },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  status: { type: DataTypes.ENUM('pending', 'in_transit', 'received', 'cancelled'), defaultValue: 'pending' },
  notes: { type: DataTypes.TEXT },
  user_id: { type: DataTypes.INTEGER },
});

// ============ TRANSFER ITEM ============
const TransferItem = sequelize.define('TransferItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  transfer_id: { type: DataTypes.INTEGER, allowNull: false },
  product_id: { type: DataTypes.INTEGER, allowNull: false },
  qty: { type: DataTypes.INTEGER, allowNull: false },
});

// ============ SHAREHOLDER ============
const Shareholder = sequelize.define('Shareholder', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  phone: { type: DataTypes.STRING },
  email: { type: DataTypes.STRING },
  address: { type: DataTypes.TEXT },
  share_percentage: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
  total_invested: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  total_withdrawn: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
});

// ============ SHAREHOLDER TRANSACTION ============
const ShareholderTransaction = sequelize.define('ShareholderTransaction', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  shareholder_id: { type: DataTypes.INTEGER, allowNull: false },
  type: { type: DataTypes.ENUM('investment', 'withdrawal'), allowNull: false },
  amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
  method: { type: DataTypes.ENUM('cash', 'bank'), defaultValue: 'cash' },
  description: { type: DataTypes.TEXT },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  user_id: { type: DataTypes.INTEGER },
  reference: { type: DataTypes.STRING },
});

// ============ ASSET CATEGORY ============
const AssetCategory = sequelize.define('AssetCategory', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT },
  depreciation_rate: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
});

// ============ FIXED ASSET ============
const FixedAsset = sequelize.define('FixedAsset', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING, allowNull: false },
  asset_category_id: { type: DataTypes.INTEGER },
  purchase_date: { type: DataTypes.DATEONLY },
  purchase_cost: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
  useful_life_years: { type: DataTypes.INTEGER, defaultValue: 5 },
  salvage_value: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  accumulated_depreciation: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  current_value: { type: DataTypes.DECIMAL(14, 2), defaultValue: 0 },
  location: { type: DataTypes.STRING },
  serial_number: { type: DataTypes.STRING },
  description: { type: DataTypes.TEXT },
  status: { type: DataTypes.ENUM('active', 'disposed', 'under_repair'), defaultValue: 'active' },
  disposal_date: { type: DataTypes.DATEONLY },
  disposal_amount: { type: DataTypes.DECIMAL(14, 2) },
});

// ============ OTHER INCOME ============
const OtherIncome = sequelize.define('OtherIncome', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  description: { type: DataTypes.TEXT, allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  category: { type: DataTypes.STRING, defaultValue: 'Service Income' },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  payment_method: { type: DataTypes.ENUM('cash', 'bank'), defaultValue: 'cash' },
  bank_account_id: { type: DataTypes.INTEGER },
  reference: { type: DataTypes.STRING },
  user_id: { type: DataTypes.INTEGER },
});

// ============ CREDIT NOTE ============
const CreditNote = sequelize.define('CreditNote', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  customer_id: { type: DataTypes.INTEGER, allowNull: false },
  reference: { type: DataTypes.STRING, unique: true },
  amount: { type: DataTypes.DECIMAL(12,2), allowNull: false },
  balance: { type: DataTypes.DECIMAL(12,2), allowNull: false },
  status: { type: DataTypes.ENUM('open','used','partially_used','closed'), defaultValue: 'open' },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  notes: { type: DataTypes.TEXT },
  user_id: { type: DataTypes.INTEGER },
});

// ============ OTHER PAYABLE ============
const OtherPayable = sequelize.define('OtherPayable', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  description: { type: DataTypes.TEXT, allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  category: { type: DataTypes.STRING, defaultValue: 'Notes Payable' },
  date: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  reference: { type: DataTypes.STRING },
  notes: { type: DataTypes.TEXT },
  user_id: { type: DataTypes.INTEGER },
});

// ============ NOTIFICATION ============
const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  user_id: { type: DataTypes.INTEGER },
  type: { type: DataTypes.STRING, allowNull: false },
  title: { type: DataTypes.STRING, allowNull: false },
  message: { type: DataTypes.TEXT },
  is_read: { type: DataTypes.BOOLEAN, defaultValue: false },
  data: { type: DataTypes.TEXT },
});

// ============ RECEIPT PRINT LOG ==========
const ReceiptPrint = sequelize.define('ReceiptPrint', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  sale_id: { type: DataTypes.INTEGER, allowNull: false },
  user_id: { type: DataTypes.INTEGER },
  copies: { type: DataTypes.INTEGER, defaultValue: 1 },
  printer_size: { type: DataTypes.ENUM('58mm','80mm'), defaultValue: '58mm' },
  is_original: { type: DataTypes.BOOLEAN, defaultValue: true },
  notes: { type: DataTypes.TEXT },
  printed_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
});

// ============ SETTINGS ============
const Setting = sequelize.define('Setting', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  key: { type: DataTypes.STRING, unique: true, allowNull: false },
  value: { type: DataTypes.TEXT },
  group: { type: DataTypes.STRING, defaultValue: 'general' },
});

// ============ AUDIT LOG ============
const AuditLog = sequelize.define('AuditLog', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  user_id: { type: DataTypes.INTEGER },
  action: { type: DataTypes.STRING, allowNull: false },
  model: { type: DataTypes.STRING },
  record_id: { type: DataTypes.INTEGER },
  old_values: { type: DataTypes.TEXT },
  new_values: { type: DataTypes.TEXT },
  ip_address: { type: DataTypes.STRING },
  user_agent: { type: DataTypes.STRING },
});

// =============================================
// ASSOCIATIONS
// =============================================

// User
User.belongsTo(Role, { foreignKey: 'role_id', as: 'role' });
Role.hasMany(User, { foreignKey: 'role_id' });
User.belongsTo(Branch, { foreignKey: 'branch_id', as: 'branch' });
Branch.hasMany(User, { foreignKey: 'branch_id' });

// Permission
Permission.belongsTo(Role, { foreignKey: 'role_id' });
Role.hasMany(Permission, { foreignKey: 'role_id', as: 'permissions' });

// Product
Product.belongsTo(Category, { foreignKey: 'category_id', as: 'category' });
Product.belongsTo(Brand, { foreignKey: 'brand_id', as: 'brand' });
Product.belongsTo(Supplier, { foreignKey: 'supplier_id', as: 'supplier' });
Product.belongsTo(Unit, { foreignKey: 'unit_id', as: 'productUnit' });
Product.belongsTo(Tax, { foreignKey: 'tax_id', as: 'taxRule' });
Category.hasMany(Product, { foreignKey: 'category_id' });
Brand.hasMany(Product, { foreignKey: 'brand_id' });
Tax.hasMany(Product, { foreignKey: 'tax_id' });

// Category self-reference
Category.belongsTo(Category, { foreignKey: 'parent_id', as: 'parent' });
Category.hasMany(Category, { foreignKey: 'parent_id', as: 'children' });

// Unit Conversion
UnitConversion.belongsTo(Unit, { foreignKey: 'from_unit_id', as: 'fromUnit' });
UnitConversion.belongsTo(Unit, { foreignKey: 'to_unit_id', as: 'toUnit' });

// Sale
Sale.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
Sale.belongsTo(BankAccount, { foreignKey: 'bank_account_id', as: 'bankAccount' });
Sale.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Sale.hasMany(SaleItem, { foreignKey: 'sale_id', as: 'items' });
SaleItem.belongsTo(Sale, { foreignKey: 'sale_id' });
SaleItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
Customer.hasMany(Sale, { foreignKey: 'customer_id' });

// Purchase
Purchase.belongsTo(Supplier, { foreignKey: 'supplier_id', as: 'supplier' });
Purchase.belongsTo(BankAccount, { foreignKey: 'bank_account_id', as: 'bankAccount' });
Purchase.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Purchase.hasMany(PurchaseItem, { foreignKey: 'purchase_id', as: 'items' });
PurchaseItem.belongsTo(Purchase, { foreignKey: 'purchase_id' });
PurchaseItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
Supplier.hasMany(Purchase, { foreignKey: 'supplier_id' });

// Expense
Expense.belongsTo(ExpenseCategory, { foreignKey: 'expense_category_id', as: 'category' });
Expense.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
ExpenseCategory.hasMany(Expense, { foreignKey: 'expense_category_id' });

// Employee
EmployeePayment.belongsTo(Employee, { foreignKey: 'employee_id', as: 'employee' });
Employee.hasMany(EmployeePayment, { foreignKey: 'employee_id', as: 'payments' });
EmployeePayment.belongsTo(BankAccount, { foreignKey: 'bank_account_id', as: 'bankAccount' });
EmployeePayment.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
EmployeePayment.belongsTo(Expense, { foreignKey: 'expense_id', as: 'expense' });

// Bank
BankTransaction.belongsTo(BankAccount, { foreignKey: 'bank_account_id', as: 'bankAccount' });
BankAccount.hasMany(BankTransaction, { foreignKey: 'bank_account_id' });
BankTransaction.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
User.hasMany(BankTransaction, { foreignKey: 'user_id' });

// Journal
JournalEntry.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
JournalEntry.hasMany(JournalItem, { foreignKey: 'journal_entry_id', as: 'items' });
JournalItem.belongsTo(JournalEntry, { foreignKey: 'journal_entry_id' });
JournalItem.belongsTo(Account, { foreignKey: 'account_id', as: 'account' });

// Stock Movement
StockMovement.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
StockMovement.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// Return associations
Return.belongsTo(Sale, { foreignKey: 'sale_id', as: 'sale' });
Return.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
Return.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Return.hasMany(ReturnItem, { foreignKey: 'return_id', as: 'items' });
ReturnItem.belongsTo(Return, { foreignKey: 'return_id' });
ReturnItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
// Receipt associations
ReceiptPrint.belongsTo(Sale, { foreignKey: 'sale_id', as: 'sale' });
ReceiptPrint.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// Credit note associations
CreditNote.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
CreditNote.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// Stock Count
StockCount.hasMany(StockCountItem, { foreignKey: 'stock_count_id', as: 'items' });
StockCountItem.belongsTo(StockCount, { foreignKey: 'stock_count_id' });
StockCountItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// Transfer
Transfer.hasMany(TransferItem, { foreignKey: 'transfer_id', as: 'items' });
TransferItem.belongsTo(Transfer, { foreignKey: 'transfer_id' });
TransferItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
Transfer.belongsTo(Branch, { foreignKey: 'from_branch_id', as: 'fromBranch' });
Transfer.belongsTo(Branch, { foreignKey: 'to_branch_id', as: 'toBranch' });

// Shareholder
ShareholderTransaction.belongsTo(Shareholder, { foreignKey: 'shareholder_id', as: 'shareholder' });
Shareholder.hasMany(ShareholderTransaction, { foreignKey: 'shareholder_id', as: 'transactions' });

// Fixed Assets
FixedAsset.belongsTo(AssetCategory, { foreignKey: 'asset_category_id', as: 'category' });
AssetCategory.hasMany(FixedAsset, { foreignKey: 'asset_category_id' });

// Account self-reference
Account.belongsTo(Account, { foreignKey: 'parent_id', as: 'parent' });
Account.hasMany(Account, { foreignKey: 'parent_id', as: 'children' });

// Notification
Notification.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// Audit Log
AuditLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// Payment
Payment.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Payment.belongsTo(BankAccount, { foreignKey: 'bank_account_id', as: 'bankAccount' });
BankAccount.hasMany(Payment, { foreignKey: 'bank_account_id' });

// Other Income
OtherIncome.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
OtherPayable.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

module.exports = {
  sequelize,
  Role,
  Permission,
  Branch,
  User,
  Category,
  Brand,
  Unit,
  UnitConversion,
  Tax,
  Product,
  Customer,
  Supplier,
  Sale,
  SaleItem,
  Purchase,
  PurchaseItem,
  ExpenseCategory,
  Expense,
  Employee,
  EmployeePayment,
  Payment,
  BankAccount,
  BankTransaction,
  CashTransaction,
  Account,
  JournalEntry,
  JournalItem,
  StockMovement,
  StockCount,
  StockCountItem,
  Transfer,
  TransferItem,
  Shareholder,
  ShareholderTransaction,
  AssetCategory,
  FixedAsset,
  OtherIncome,
  OtherPayable,
  Return,
  ReturnItem,
  CreditNote,
  ReceiptPrint,
  Notification,
  Setting,
  AuditLog,
};
