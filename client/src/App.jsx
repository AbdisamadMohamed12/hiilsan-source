import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './stores';
import { getFirstAllowedPath, hasPermission } from './utils/permissions';
import Layout from './components/layout/Layout';
import Login from './pages/Login';

// Dashboard
import Dashboard from './pages/dashboard/Dashboard';

// User Management
import UserManagement from './pages/users/UserManagement';
import Roles from './pages/users/Roles';
import Permissions from './pages/users/Permissions';

// Sales Module
import Sales from './pages/sales/Sales';
import CreateInvoice from './pages/sales/CreateInvoice';
import SalesReturnForm from './pages/sales/SalesReturnForm';
import Returns from './pages/sales/Returns';

// Customer Module
import Customers from './pages/customers/Customers';
import AddCustomerPayment from './pages/customers/AddCustomerPayment';
import POS from './pages/pos/POS';

// Vendor Module
import Suppliers from './pages/suppliers/Suppliers';
import AddVendorPayment from './pages/suppliers/AddVendorPayment';
import Purchases from './pages/purchases/Purchases';
import CreatePurchase from './pages/purchases/CreatePurchase';
import PurchaseReturnForm from './pages/purchases/PurchaseReturnForm';

// Inventory Module
import Products from './pages/products/Products';
import Categories from './pages/inventory/Categories';
import Brands from './pages/inventory/Brands';
import Units from './pages/inventory/Units';
import StockIn from './pages/inventory/StockIn';
import StockOut from './pages/inventory/StockOut';
import Adjustments from './pages/inventory/Adjustments';
import Transfers from './pages/inventory/Transfers';
import StockCount from './pages/inventory/StockCount';
import LowStock from './pages/inventory/LowStock';
import MovementHistory from './pages/inventory/MovementHistory';

// Share Module
import Shareholders from './pages/shareholders/Shareholders';
import ShareTransactions from './pages/shareholders/ShareTransactions';

// Financial Module
import BankAccounts from './pages/finance/BankAccounts';
import BankTransfer from './pages/finance/BankTransfer';
import BankDeposit from './pages/finance/BankDeposit';
import OtherIncome from './pages/finance/OtherIncome';
import OtherPayables from './pages/finance/OtherPayables';
import TaxPayments from './pages/finance/TaxPayments';
import Expenses from './pages/expenses/Expenses';
import FixedAssets from './pages/finance/FixedAssets';
import ChartOfAccounts from './pages/finance/ChartOfAccounts';
import JournalEntries from './pages/finance/JournalEntries';
import CashBook from './pages/finance/CashBook';
import FinancialStatements from './pages/finance/FinancialStatements';
import EmployeePayments from './pages/finance/EmployeePayments';

// Reports Module
import { SalesReport, PurchaseReport, LowStockReport, VendorReport, ShareReport, AssetReport, ExpenseReport, BankReport, ProfitabilityReport, BalanceSheetReport, CashFlowReport, TrialBalanceReport } from './pages/reports/Reports';
import InventoryReport from './pages/reports/InventoryReport';
import InventoryDetail from './pages/reports/InventoryDetail';
import CustomerReport from './pages/reports/CustomerReport';
import CustomerDetail from './pages/reports/CustomerDetail';
import ProfitLossReport from './pages/reports/ProfitLossReport';

// Settings
import Settings from './pages/settings/Settings';
import Notifications from './pages/notifications/Notifications';

const ProtectedRoute = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

const SetupGuard = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  // Skip setup page - navigate directly to dashboard
  return children;
};

const ModuleRoute = ({ module, action = 'view', children }) => {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (hasPermission(user, module, action)) return children;

  const redirectPath = getFirstAllowedPath(user);
  if (redirectPath === location.pathname) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
        You do not have permission to access this page.
      </div>
    );
  }
  return <Navigate to={redirectPath} replace />;
};

function App() {
  return (
    <Router>
      <Toaster position="top-right" toastOptions={{
        duration: 3000,
        style: { background: '#1e293b', color: '#fff', borderRadius: '12px', fontSize: '14px' },
      }} />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/setup" element={<Navigate to="/" replace />} />
        <Route path="/" element={<ProtectedRoute><SetupGuard><Layout /></SetupGuard></ProtectedRoute>}>
          {/* Dashboard */}
          <Route index element={<ModuleRoute module="dashboard"><Dashboard /></ModuleRoute>} />

          {/* User Management */}
          <Route path="users" element={<ModuleRoute module="users"><UserManagement /></ModuleRoute>} />
          <Route path="roles" element={<ModuleRoute module="users"><Roles /></ModuleRoute>} />
          <Route path="permissions" element={<ModuleRoute module="users"><Permissions /></ModuleRoute>} />

          {/* Customer Module */}
          <Route path="customers" element={<ModuleRoute module="customers"><Customers /></ModuleRoute>} />
          <Route path="pos" element={<ModuleRoute module="sales"><POS /></ModuleRoute>} />
          <Route path="sales" element={<ModuleRoute module="sales"><Sales /></ModuleRoute>} />
          <Route path="sales/new" element={<ModuleRoute module="sales" action="create"><CreateInvoice /></ModuleRoute>} />
          <Route path="sales/:id/edit" element={<ModuleRoute module="sales" action="edit"><CreateInvoice /></ModuleRoute>} />
          <Route path="customer-payments" element={<ModuleRoute module="customers"><Customers /></ModuleRoute>} />
          <Route path="customer-payments/new" element={<ModuleRoute module="customers" action="create"><AddCustomerPayment /></ModuleRoute>} />
          <Route path="receipts" element={<ModuleRoute module="sales"><Sales /></ModuleRoute>} />
          <Route path="sales-return" element={<ModuleRoute module="sales"><Returns /></ModuleRoute>} />
          <Route path="sales-return/new" element={<ModuleRoute module="sales" action="create"><SalesReturnForm /></ModuleRoute>} />

          {/* Vendor Module */}
          <Route path="suppliers" element={<ModuleRoute module="suppliers"><Suppliers /></ModuleRoute>} />
          <Route path="suppliers/new" element={<Navigate to="/suppliers" replace />} />
          <Route path="purchases" element={<ModuleRoute module="purchases"><Purchases /></ModuleRoute>} />
          <Route path="purchases/new" element={<ModuleRoute module="purchases" action="create"><CreatePurchase /></ModuleRoute>} />
          <Route path="purchase-credit" element={<ModuleRoute module="purchases"><Purchases /></ModuleRoute>} />
          <Route path="purchase-credit/new" element={<ModuleRoute module="purchases" action="create"><CreatePurchase /></ModuleRoute>} />
          <Route path="vendor-payments" element={<ModuleRoute module="suppliers"><Suppliers /></ModuleRoute>} />
          <Route path="vendor-payments/new" element={<ModuleRoute module="suppliers" action="create"><AddVendorPayment /></ModuleRoute>} />
          <Route path="purchase-return" element={<ModuleRoute module="purchases"><Purchases /></ModuleRoute>} />
          <Route path="purchase-return/new" element={<ModuleRoute module="purchases" action="create"><PurchaseReturnForm /></ModuleRoute>} />

          {/* Inventory Module */}
          <Route path="products" element={<ModuleRoute module="products"><Products /></ModuleRoute>} />
          <Route path="categories" element={<ModuleRoute module="products"><Categories /></ModuleRoute>} />
          <Route path="brands" element={<ModuleRoute module="products"><Brands /></ModuleRoute>} />
          <Route path="units" element={<ModuleRoute module="products"><Units /></ModuleRoute>} />
          <Route path="stock-in" element={<ModuleRoute module="products"><StockIn /></ModuleRoute>} />
          <Route path="stock-out" element={<ModuleRoute module="products"><StockOut /></ModuleRoute>} />
          <Route path="adjustments" element={<ModuleRoute module="products"><Adjustments /></ModuleRoute>} />
          <Route path="transfers" element={<ModuleRoute module="products"><Transfers /></ModuleRoute>} />
          <Route path="stock-count" element={<ModuleRoute module="products"><StockCount /></ModuleRoute>} />
          <Route path="low-stock" element={<ModuleRoute module="products"><LowStock /></ModuleRoute>} />
          <Route path="movements" element={<ModuleRoute module="products"><MovementHistory /></ModuleRoute>} />

          {/* Share Module */}
          <Route path="shareholders" element={<ModuleRoute module="shareholders"><Shareholders /></ModuleRoute>} />
          <Route path="investments" element={<ModuleRoute module="shareholders"><ShareTransactions type="investment" /></ModuleRoute>} />
          <Route path="withdrawals" element={<ModuleRoute module="shareholders"><ShareTransactions type="withdrawal" /></ModuleRoute>} />

          {/* Financial Module */}
          <Route path="finance/bank" element={<ModuleRoute module="finance"><BankAccounts /></ModuleRoute>} />
          <Route path="finance/bank-deposit" element={<ModuleRoute module="finance"><BankDeposit /></ModuleRoute>} />
          <Route path="finance/bank-transfer" element={<ModuleRoute module="finance"><BankTransfer /></ModuleRoute>} />
          <Route path="finance/tax-payments" element={<ModuleRoute module="finance"><TaxPayments /></ModuleRoute>} />
          <Route path="finance/other-income" element={<ModuleRoute module="finance"><OtherIncome /></ModuleRoute>} />
          <Route path="finance/other-payables" element={<ModuleRoute module="finance"><OtherPayables /></ModuleRoute>} />
          <Route path="expenses" element={<ModuleRoute module="expenses"><Expenses /></ModuleRoute>} />
          <Route path="finance/assets" element={<ModuleRoute module="finance"><FixedAssets /></ModuleRoute>} />
          <Route path="finance/accounts" element={<ModuleRoute module="finance"><ChartOfAccounts /></ModuleRoute>} />
          <Route path="finance/journal" element={<ModuleRoute module="finance"><JournalEntries /></ModuleRoute>} />
          <Route path="finance/employee-payments" element={<ModuleRoute module="expenses"><EmployeePayments /></ModuleRoute>} />
          <Route path="finance/cash" element={<ModuleRoute module="finance"><CashBook /></ModuleRoute>} />
          <Route path="finance/statements" element={<ModuleRoute module="finance"><FinancialStatements /></ModuleRoute>} />

          {/* Reports Module */}
          <Route path="reports/sales" element={<ModuleRoute module="reports"><SalesReport /></ModuleRoute>} />
          <Route path="reports/purchases" element={<ModuleRoute module="reports"><PurchaseReport /></ModuleRoute>} />
          <Route path="reports/low-stock" element={<ModuleRoute module="reports"><LowStockReport /></ModuleRoute>} />
          <Route path="reports/customer" element={<ModuleRoute module="reports"><CustomerReport /></ModuleRoute>} />
          <Route path="reports/customer/:id" element={<ModuleRoute module="reports"><CustomerDetail /></ModuleRoute>} />
          <Route path="reports/inventory" element={<ModuleRoute module="reports"><InventoryReport /></ModuleRoute>} />
          <Route path="reports/inventory/:id" element={<ModuleRoute module="reports"><InventoryDetail /></ModuleRoute>} />
          <Route path="reports/vendor" element={<ModuleRoute module="reports"><VendorReport /></ModuleRoute>} />
          <Route path="reports/share" element={<ModuleRoute module="reports"><ShareReport /></ModuleRoute>} />
          <Route path="reports/asset" element={<ModuleRoute module="reports"><AssetReport /></ModuleRoute>} />
          <Route path="reports/expenses" element={<ModuleRoute module="reports"><ExpenseReport /></ModuleRoute>} />
          <Route path="reports/bank" element={<ModuleRoute module="reports"><BankReport /></ModuleRoute>} />
          <Route path="reports/profitability" element={<ModuleRoute module="reports"><ProfitabilityReport /></ModuleRoute>} />
          <Route path="reports/profit-loss" element={<ModuleRoute module="reports"><ProfitLossReport /></ModuleRoute>} />
          <Route path="reports/balance-sheet" element={<ModuleRoute module="reports"><BalanceSheetReport /></ModuleRoute>} />
          <Route path="reports/cash-flow" element={<ModuleRoute module="reports"><CashFlowReport /></ModuleRoute>} />
          <Route path="reports/trial-balance" element={<ModuleRoute module="reports"><TrialBalanceReport /></ModuleRoute>} />

          {/* System */}
          <Route path="settings" element={<ModuleRoute module="settings"><Settings /></ModuleRoute>} />
          <Route path="settings/tax" element={<ModuleRoute module="settings"><Settings /></ModuleRoute>} />
          <Route path="settings/backup" element={<ModuleRoute module="settings"><Settings /></ModuleRoute>} />
          <Route path="notifications" element={<ModuleRoute module="notifications"><Notifications /></ModuleRoute>} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
