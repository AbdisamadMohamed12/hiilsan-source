const express = require('express');
const router = express.Router();
const { authenticate, authorize, checkPermission } = require('../middleware/auth');
const auth = require('../controllers/authController');
const product = require('../controllers/productController');
const catalog = require('../controllers/catalogController');
const sale = require('../controllers/saleController');
const returns = require('../controllers/returnController');
const purchase = require('../controllers/purchaseController');
const customer = require('../controllers/customerController');
const supplier = require('../controllers/supplierController');
const expense = require('../controllers/expenseController');
const finance = require('../controllers/financeController');
const dashboard = require('../controllers/dashboardController');
const system = require('../controllers/systemController');
const inventory = require('../controllers/inventoryController');
const shareholder = require('../controllers/shareholderController');
const asset = require('../controllers/assetController');
const employee = require('../controllers/employeeController');
const tax = require('../controllers/taxController');
const receipt = require('../controllers/receiptController');

const setup = require('../routes/setup');

// ============ SETUP / ONBOARDING ============
router.use('/setup', setup);

// ============ AUTH ============
router.post('/auth/login', auth.login);
router.post('/auth/register', authenticate, authorize('super_admin', 'admin'), auth.register);
router.get('/auth/profile', authenticate, auth.getProfile);
router.put('/auth/profile', authenticate, auth.updateProfile);
router.put('/auth/change-password', authenticate, auth.changePassword);
router.get('/auth/users', authenticate, authorize('super_admin', 'admin'), auth.getUsers);
router.put('/auth/users/:id', authenticate, authorize('super_admin', 'admin'), auth.updateUser);
router.delete('/auth/users/:id', authenticate, authorize('super_admin'), auth.deleteUser);
router.get('/auth/roles', authenticate, auth.getRoles);
router.post('/auth/roles', authenticate, authorize('super_admin', 'admin'), auth.createRole);
router.put('/auth/roles/:id', authenticate, authorize('super_admin', 'admin'), auth.updateRole);
router.delete('/auth/roles/:id', authenticate, authorize('super_admin', 'admin'), auth.deleteRole);
router.put('/auth/roles/:id/permissions', authenticate, authorize('super_admin', 'admin'), auth.updateRolePermissions);

// ============ DASHBOARD ============
router.get('/dashboard', authenticate, checkPermission('dashboard', 'view'), dashboard.getDashboard);

// ============ PRODUCTS ============
router.get('/products', authenticate, product.getAll);
router.post('/products/import', authenticate, product.importBulk);
router.get('/products/:id', authenticate, product.getOne);
router.post('/products', authenticate, product.create);
router.put('/products/:id', authenticate, product.update);
router.delete('/products/:id', authenticate, product.remove);
router.post('/products/:id/adjust-stock', authenticate, product.adjustStock);

// ============ CATEGORIES ============
router.get('/categories', authenticate, catalog.getCategories);
router.post('/categories', authenticate, catalog.createCategory);
router.put('/categories/:id', authenticate, catalog.updateCategory);
router.delete('/categories/:id', authenticate, catalog.deleteCategory);

// ============ BRANDS ============
router.get('/brands', authenticate, catalog.getBrands);
router.post('/brands', authenticate, catalog.createBrand);
router.put('/brands/:id', authenticate, catalog.updateBrand);
router.delete('/brands/:id', authenticate, catalog.deleteBrand);

// ============ UNITS ============
router.get('/units', authenticate, inventory.getUnits);
router.post('/units', authenticate, inventory.createUnit);
router.put('/units/:id', authenticate, inventory.updateUnit);
router.delete('/units/:id', authenticate, inventory.deleteUnit);

// ============ UNIT CONVERSIONS ============
router.get('/unit-conversions', authenticate, inventory.getConversions);
router.post('/unit-conversions', authenticate, inventory.createConversion);
router.delete('/unit-conversions/:id', authenticate, inventory.deleteConversion);

// ============ STOCK MOVEMENTS ============
router.get('/stock-movements', authenticate, inventory.getMovements);
router.post('/stock-movements', authenticate, inventory.createStockMovement);

// ============ LOW STOCK ============
router.get('/inventory/low-stock', authenticate, inventory.getLowStock);

// ============ STOCK COUNTS ============
router.get('/stock-counts', authenticate, inventory.getStockCounts);
router.post('/stock-counts', authenticate, inventory.createStockCount);
router.post('/stock-counts/:id/complete', authenticate, inventory.completeStockCount);

// ============ TRANSFERS ============
router.get('/transfers', authenticate, inventory.getTransfers);
router.post('/transfers', authenticate, inventory.createTransfer);
router.post('/transfers/:id/receive', authenticate, inventory.receiveTransfer);

// ============ BRANCHES ============
router.get('/branches', authenticate, inventory.getBranches);
router.post('/branches', authenticate, inventory.createBranch);
router.put('/branches/:id', authenticate, inventory.updateBranch);

// ============ SALES ============
router.get('/sales', authenticate, sale.getAll);
router.get('/sales/:id', authenticate, sale.getOne);
router.post('/sales', authenticate, sale.create);
router.put('/sales/:id', authenticate, sale.update);
router.delete('/sales/:id', authenticate, sale.remove);
router.post('/sales/:id/return', authenticate, sale.returnSale);
router.post('/sales/:id/payment', authenticate, sale.addPayment);
// Receipts
router.get('/receipts/:id/preview', authenticate, receipt.preview);
router.post('/receipts/print', authenticate, receipt.print);
router.get('/receipts/history/:id', authenticate, receipt.history);
// Returns
router.get('/returns', authenticate, returns.getAll);
router.get('/returns/:id', authenticate, returns.getOne);
router.get('/sales/:id/returns', authenticate, returns.getHistoryForSale);

// ============ PURCHASES ============
router.get('/purchases', authenticate, purchase.getAll);
router.get('/purchases/:id', authenticate, purchase.getOne);
router.post('/purchases', authenticate, purchase.create);
router.post('/purchases/:id/receive', authenticate, purchase.receive);
router.post('/purchases/:id/cancel', authenticate, purchase.cancel);
router.post('/purchases/:id/return', authenticate, purchase.returnPurchase);
router.post('/purchases/:id/payment', authenticate, purchase.addPayment);

// ============ CUSTOMERS ============
router.get('/customers', authenticate, customer.getAll);
router.post('/customers/import', authenticate, customer.importBulk);
router.get('/customers/:id', authenticate, customer.getOne);
router.post('/customers', authenticate, customer.create);
router.put('/customers/:id', authenticate, customer.update);
router.delete('/customers/:id', authenticate, customer.remove);
router.get('/customers/:id/statement', authenticate, customer.getStatement);
router.post('/customers/:id/payment', authenticate, customer.receivePayment);

// ============ SUPPLIERS ============
router.get('/suppliers', authenticate, supplier.getAll);
router.post('/suppliers/import', authenticate, supplier.importBulk);
router.get('/suppliers/:id', authenticate, supplier.getOne);
router.post('/suppliers', authenticate, supplier.create);
router.put('/suppliers/:id', authenticate, supplier.update);
router.delete('/suppliers/:id', authenticate, supplier.remove);
router.get('/suppliers/:id/statement', authenticate, supplier.getStatement);
router.post('/suppliers/:id/payment', authenticate, supplier.makePayment);

// ============ EXPENSES ============
router.get('/expense-categories', authenticate, expense.getCategories);
router.post('/expense-categories', authenticate, expense.createCategory);
router.put('/expense-categories/:id', authenticate, expense.updateCategory);
router.delete('/expense-categories/:id', authenticate, expense.deleteCategory);
router.get('/expenses', authenticate, expense.getAll);
router.post('/expenses', authenticate, expense.create);
router.put('/expenses/:id', authenticate, expense.update);
router.delete('/expenses/:id', authenticate, expense.remove);

// ============ EMPLOYEES ============
router.get('/employees', authenticate, employee.getEmployees);
router.post('/employees', authenticate, employee.createEmployee);
router.put('/employees/:id', authenticate, employee.updateEmployee);
router.delete('/employees/:id', authenticate, employee.deleteEmployee);
router.get('/employee-payments', authenticate, employee.getEmployeePayments);
router.post('/employee-payments', authenticate, employee.createEmployeePayment);
router.put('/employee-payments/:id', authenticate, employee.updateEmployeePayment);
router.delete('/employee-payments/:id', authenticate, employee.deleteEmployeePayment);

// ============ SHAREHOLDERS ============
router.get('/shareholders', authenticate, shareholder.getAll);
router.get('/shareholders/:id', authenticate, shareholder.getOne);
router.post('/shareholders', authenticate, shareholder.create);
router.put('/shareholders/:id', authenticate, shareholder.update);
router.delete('/shareholders/:id', authenticate, shareholder.remove);
router.post('/shareholders/invest', authenticate, shareholder.addInvestment);
router.post('/shareholders/withdraw', authenticate, shareholder.addWithdrawal);
router.get('/shareholder-transactions', authenticate, shareholder.getTransactions);
router.delete('/shareholder-transactions/:id', authenticate, shareholder.deleteTransaction);

// ============ FIXED ASSETS ============
router.get('/asset-categories', authenticate, asset.getCategories);
router.post('/asset-categories', authenticate, asset.createCategory);
router.put('/asset-categories/:id', authenticate, asset.updateCategory);
router.delete('/asset-categories/:id', authenticate, asset.deleteCategory);
router.get('/assets', authenticate, asset.getAssets);
router.get('/assets/:id', authenticate, asset.getAsset);
router.post('/assets', authenticate, asset.createAsset);
router.put('/assets/:id', authenticate, asset.updateAsset);
router.delete('/assets/:id', authenticate, asset.deleteAsset);
router.post('/assets/:id/dispose', authenticate, asset.disposeAsset);
router.post('/assets/depreciation', authenticate, asset.calculateDepreciation);

// ============ OTHER INCOME ============
router.get('/other-income', authenticate, asset.getOtherIncome);
router.post('/other-income', authenticate, asset.createOtherIncome);
router.put('/other-income/:id', authenticate, asset.updateOtherIncome);
router.delete('/other-income/:id', authenticate, asset.deleteOtherIncome);

// ============ OTHER PAYABLES ============
router.get('/other-payables', authenticate, checkPermission('finance', 'view'), asset.getOtherPayables);
router.post('/other-payables', authenticate, checkPermission('finance', 'create'), asset.createOtherPayable);
router.put('/other-payables/:id', authenticate, checkPermission('finance', 'edit'), asset.updateOtherPayable);
router.delete('/other-payables/:id', authenticate, checkPermission('finance', 'delete'), asset.deleteOtherPayable);

// ============ FINANCE ============
router.get('/bank-accounts', authenticate, checkPermission('finance', 'view'), finance.getBankAccounts);
router.post('/bank-accounts', authenticate, checkPermission('finance', 'create'), finance.createBankAccount);
router.put('/bank-accounts/:id', authenticate, checkPermission('finance', 'edit'), finance.updateBankAccount);
router.get('/bank-transactions', authenticate, checkPermission('finance', 'view'), finance.getBankTransactions);
router.post('/bank-transactions', authenticate, checkPermission('finance', 'create'), finance.createBankTransaction);
router.get('/cash-transactions', authenticate, checkPermission('finance', 'view'), finance.getCashTransactions);
router.post('/cash-transactions', authenticate, checkPermission('finance', 'create'), finance.createCashTransaction);
router.get('/accounts', authenticate, checkPermission('finance', 'view'), finance.getAccounts);
router.get('/accounts/summary', authenticate, checkPermission('finance', 'view'), finance.getAccountsSummary);
router.post('/accounts', authenticate, checkPermission('finance', 'create'), finance.createAccount);
router.put('/accounts/:id', authenticate, checkPermission('finance', 'edit'), finance.updateAccount);
router.get('/journal-entries', authenticate, checkPermission('finance', 'view'), finance.getJournalEntries);
router.post('/journal-entries', authenticate, checkPermission('finance', 'create'), finance.createJournalEntry);
router.get('/financial/profit-loss', authenticate, checkPermission('finance', 'view'), finance.getProfitLoss);
router.get('/financial/balance-sheet', authenticate, checkPermission('finance', 'view'), finance.getBalanceSheet);
router.get('/financial/trial-balance', authenticate, checkPermission('finance', 'view'), finance.getTrialBalance);
router.get('/financial/cash-flow', authenticate, checkPermission('finance', 'view'), finance.getCashFlow);

// ============ TAX ============
router.get('/taxes', authenticate, checkPermission('settings', 'view'), tax.getTaxes);
router.post('/taxes', authenticate, checkPermission('settings', 'edit'), tax.createTax);
router.put('/taxes/:id', authenticate, checkPermission('settings', 'edit'), tax.updateTax);
router.delete('/taxes/:id', authenticate, checkPermission('settings', 'edit'), tax.deleteTax);
router.get('/tax/report', authenticate, checkPermission('finance', 'view'), tax.getTaxReport);
router.post('/tax/payments', authenticate, checkPermission('finance', 'create'), tax.recordTaxPayment);
router.post('/tax/ensure-account', authenticate, checkPermission('settings', 'edit'), tax.ensureTaxAccount);

// ============ REPORTS ============
router.get('/reports/sales', authenticate, checkPermission('reports', 'view'), dashboard.getSalesReport);
router.get('/reports/purchases', authenticate, checkPermission('reports', 'view'), dashboard.getPurchaseReport);
router.get('/reports/inventory', authenticate, checkPermission('reports', 'view'), dashboard.getInventoryReport);
router.get('/reports/expenses', authenticate, checkPermission('reports', 'view'), dashboard.getExpenseReport);
router.get('/reports/customers', authenticate, checkPermission('reports', 'view'), dashboard.getCustomerBalanceReport);

// ============ SYSTEM ============
router.get('/notifications', authenticate, system.getNotifications);
router.put('/notifications/:id/read', authenticate, system.markRead);
router.put('/notifications/read-all', authenticate, system.markAllRead);
router.post('/notifications/generate-alerts', authenticate, system.generateAlerts);
router.get('/settings', authenticate, system.getSettings);
router.put('/settings', authenticate, authorize('super_admin', 'admin'), system.updateSettings);
router.get('/audit-logs', authenticate, authorize('super_admin', 'admin'), system.getAuditLogs);

module.exports = router;
