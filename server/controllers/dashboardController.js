const { Op } = require('sequelize');
const { Sale, SaleItem, Purchase, PurchaseItem, Product, Customer, Supplier, Expense, ExpenseCategory, CashTransaction, BankTransaction, StockMovement, Payment, sequelize } = require('../models');

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// ============ DASHBOARD ============
exports.getDashboard = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = yesterdayDate.toISOString().split('T')[0];
    const thisMonth = today.substring(0, 7);
    const startMonth = thisMonth + '-01';

    // KPIs
    const salesWhere = { status: { [Op.ne]: 'returned' } };
    const totalSalesGross = await Sale.sum('total', { where: salesWhere }) || 0;
    const totalSalesTax = await Sale.sum('tax', { where: salesWhere }) || 0;
    const totalSales = toNumber(totalSalesGross) - toNumber(totalSalesTax);
    const totalPurchases = await Purchase.sum('total', { where: { status: { [Op.ne]: 'returned' } } }) || 0;
    const totalExpenses = await Expense.sum('amount') || 0;
    const totalCOGSResult = await SaleItem.findAll({ attributes: [[sequelize.fn('SUM', sequelize.literal('cost_price * qty')), 'total']], raw: true });
    const totalCOGS = totalCOGSResult[0]?.total || 0;
    const grossProfit = totalSales - totalCOGS;
    const netProfit = grossProfit - totalExpenses;
    const cashIn = await CashTransaction.sum('amount', { where: { type: 'in' } }) || 0;
    const cashOut = await CashTransaction.sum('amount', { where: { type: 'out' } }) || 0;
    const cashInHand = cashIn - cashOut;
    const { BankAccount } = require('../models');
    const bankBalanceResult = await BankAccount.sum('balance') || 0;
    const accountsReceivable = await Customer.sum('balance') || 0;
    const accountsPayable = await Supplier.sum('balance') || 0;
    const totalProducts = await Product.count();
    const activeProducts = await Product.findAll({ attributes: ['stock_qty', 'reorder_level'] });
    const lowStockProducts = activeProducts.filter(product => {
      const stock = Number(product.stock_qty || 0);
      const reorder = Number(product.reorder_level || 0);
      return stock > 0 && stock <= reorder;
    }).length;
    const outOfStockProducts = await Product.count({ where: { stock_qty: 0 } });
    const pendingInvoices = await Sale.count({ where: { payment_status: { [Op.ne]: 'paid' } } });

    // Monthly Sales for charts (last 12 months)  
    const monthlySales = [];
    const monthlyExpenses = [];
    const monthlyPurchases = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const m = d.toISOString().substring(0, 7);
      const mStart = m + '-01';
      const mEnd = m + '-31';
      const monthlyWhere = { sale_date: { [Op.gte]: mStart, [Op.lte]: mEnd }, status: { [Op.ne]: 'returned' } };
      const salesGross = await Sale.sum('total', { where: monthlyWhere }) || 0;
      const salesTax = await Sale.sum('tax', { where: monthlyWhere }) || 0;
      const sales = toNumber(salesGross) - toNumber(salesTax);
      const exp = await Expense.sum('amount', { where: { date: { [Op.gte]: mStart, [Op.lte]: mEnd } } }) || 0;
      const purch = await Purchase.sum('total', { where: { purchase_date: { [Op.gte]: mStart, [Op.lte]: mEnd }, status: { [Op.ne]: 'returned' } } }) || 0;
      const label = d.toLocaleString('default', { month: 'short', year: 'numeric' });
      monthlySales.push({ month: label, amount: sales });
      monthlyExpenses.push({ month: label, amount: exp });
      monthlyPurchases.push({ month: label, amount: purch });
    }

    // Top selling products
    const topProducts = await SaleItem.findAll({
      attributes: ['product_id', 'product_name', [sequelize.fn('SUM', sequelize.col('qty')), 'total_qty'], [sequelize.fn('SUM', sequelize.col('SaleItem.total')), 'total_amount']],
      group: ['product_id'], order: [[sequelize.literal('total_qty'), 'DESC']], limit: 10,
    });

    // Sales by category
    const salesByCategory = await SaleItem.findAll({
      attributes: [[sequelize.fn('SUM', sequelize.col('SaleItem.total')), 'total_amount']],
      include: [{ model: Product, as: 'product', attributes: [], include: [{ model: require('../models').Category, as: 'category', attributes: ['name'] }] }],
      group: ['product.category.id'], raw: true, nest: true,
    });

    // Recent transactions
    const recentSales = await Sale.findAll({ limit: 5, order: [['created_at', 'DESC']], include: [{ model: Customer, as: 'customer', attributes: ['name'] }], attributes: ['id', 'invoice_no', 'total', 'payment_status', 'sale_date'] });
    const recentPurchases = await Purchase.findAll({ limit: 5, order: [['created_at', 'DESC']], include: [{ model: Supplier, as: 'supplier', attributes: ['name'] }], attributes: ['id', 'reference_no', 'total', 'payment_status', 'purchase_date'] });

    // Today's stats  
    const todaySalesGross = await Sale.sum('total', { where: { sale_date: today, status: { [Op.ne]: 'returned' } } }) || 0;
    const todaySalesTax = await Sale.sum('tax', { where: { sale_date: today, status: { [Op.ne]: 'returned' } } }) || 0;
    const todaySales = toNumber(todaySalesGross) - toNumber(todaySalesTax);
    const todayExpenses = await Expense.sum('amount', { where: { date: today } }) || 0;
    const todaySalesCount = await Sale.count({ where: { sale_date: today, status: { [Op.ne]: 'returned' } } });
    const yesterdaySalesGross = await Sale.sum('total', { where: { sale_date: yesterday, status: { [Op.ne]: 'returned' } } }) || 0;
    const yesterdaySalesTax = await Sale.sum('tax', { where: { sale_date: yesterday, status: { [Op.ne]: 'returned' } } }) || 0;
    const yesterdaySales = toNumber(yesterdaySalesGross) - toNumber(yesterdaySalesTax);
    const yesterdaySalesCount = await Sale.count({ where: { sale_date: yesterday, status: { [Op.ne]: 'returned' } } });

    res.json({
      kpis: {
        totalSales,
        totalPurchases,
        totalExpenses,
        grossProfit,
        netProfit,
        cashInHand,
        bankBalance: bankBalanceResult,
        accountsReceivable,
        accountsPayable,
        totalProducts,
        lowStockProducts,
        outOfStockProducts,
        pendingInvoices,
        todaySales,
        todayExpenses,
        todaySalesCount,
        yesterdaySales,
        yesterdaySalesCount,
      },
      charts: { monthlySales, monthlyExpenses, monthlyPurchases, topProducts, salesByCategory },
      recent: { sales: recentSales, purchases: recentPurchases },
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ REPORTS ============
exports.getSalesReport = async (req, res) => {
  try {
    const { from, to, customer_id, user_id, category_id, group_by = 'day' } = req.query;
    const where = { status: { [Op.ne]: 'returned' } };
    if (from || to) { where.sale_date = {}; if (from) where.sale_date[Op.gte] = from; if (to) where.sale_date[Op.lte] = to; }
    if (customer_id) where.customer_id = customer_id;
    if (user_id) where.user_id = user_id;

    const sales = await Sale.findAll({
      where, include: [
        { model: Customer, as: 'customer', attributes: ['id', 'name'] },
        { model: SaleItem, as: 'items', include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'category_id'] }] },
      ],
      order: [['sale_date', 'DESC']],
    });

    const totalRevenue = sales.reduce((s, sale) => s + (toNumber(sale.total) - toNumber(sale.tax)), 0);
    const totalDiscount = sales.reduce((s, sale) => s + parseFloat(sale.discount), 0);
    const totalTax = sales.reduce((s, sale) => s + parseFloat(sale.tax), 0);
    const totalCost = sales.reduce((s, sale) => s + sale.items.reduce((is, item) => is + parseFloat(item.cost_price) * item.qty, 0), 0);

    res.json({ sales, summary: { totalRevenue, totalDiscount, totalTax, totalCost, grossProfit: totalRevenue - totalCost, count: sales.length } });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getPurchaseReport = async (req, res) => {
  try {
    const { from, to, supplier_id } = req.query;
    const where = { status: { [Op.ne]: 'returned' } };
    if (from || to) { where.purchase_date = {}; if (from) where.purchase_date[Op.gte] = from; if (to) where.purchase_date[Op.lte] = to; }
    if (supplier_id) where.supplier_id = supplier_id;
    const purchases = await Purchase.findAll({
      where, include: [{ model: Supplier, as: 'supplier', attributes: ['id', 'name'] }, { model: PurchaseItem, as: 'items' }],
      order: [['purchase_date', 'DESC']],
    });
    const totalAmount = purchases.reduce((s, p) => s + parseFloat(p.total), 0);
    res.json({ purchases, summary: { totalAmount, count: purchases.length } });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getInventoryReport = async (req, res) => {
  try {
    const { type = 'current' } = req.query;
    let where = { status: 'active' };
    if (type === 'out_of_stock') where.stock_qty = 0;
    if (type === 'expiring') {
      const thirtyDays = new Date(); thirtyDays.setDate(thirtyDays.getDate() + 30);
      where.expiry_date = { [Op.lte]: thirtyDays.toISOString().split('T')[0], [Op.gte]: new Date().toISOString().split('T')[0] };
    }
    let products = await Product.findAll({
      where, include: [{ model: require('../models').Category, as: 'category', attributes: ['name'] }, { model: require('../models').Brand, as: 'brand', attributes: ['name'] }],
      order: [['name', 'ASC']],
    });
    if (type === 'low_stock') {
      products = products.filter(product => {
        const stock = Number(product.stock_qty || 0);
        const reorder = Number(product.reorder_level || 0);
        return stock > 0 && stock <= reorder;
      });
    }
    const totalValue = products.reduce((s, p) => s + (parseFloat(p.selling_price) * p.stock_qty), 0);
    const totalCost = products.reduce((s, p) => s + (parseFloat(p.purchase_price) * p.stock_qty), 0);
    res.json({ products, summary: { totalProducts: products.length, totalValue, totalCost, potentialProfit: totalValue - totalCost } });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getCustomerBalanceReport = async (req, res) => {
  try {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfLastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const endOfLastMonth = new Date(today.getFullYear(), today.getMonth(), 0);

    const customers = await Customer.findAll({
      include: [{
        model: Sale,
        attributes: ['total', 'paid', 'due', 'status']
      }],
      order: [['name', 'ASC']]
    });

    let totalCustomers = 0;
    let activeCustomers = 0;
    let inactiveCustomers = 0;
    let newThisMonth = 0;

    const report = customers.map(c => {
      totalCustomers++;
      if (c.status === 'active') activeCustomers++;
      if (c.status === 'inactive') inactiveCustomers++;
      if (new Date(c.createdAt || c.created_at || new Date()) >= startOfMonth) newThisMonth++;

      let totalInvoiced = 0;
      let totalPaid = 0;
      let lastPurchase = null;
      
      c.Sales?.forEach(s => {
        if (s.status !== 'returned' && s.status !== 'cancelled') {
          totalInvoiced += parseFloat(s.total || 0);
          totalPaid += parseFloat(s.paid || 0);
          if (s.sale_date && (!lastPurchase || String(s.sale_date) > String(lastPurchase))) {
            lastPurchase = s.sale_date;
          }
        }
      });

      return {
        id: c.id,
        name: c.name,
        phone: c.phone || '-',
        totalInvoiced,
        totalPaid,
        balanceDue: parseFloat(c.balance || 0),
        lastPurchase: lastPurchase || '-',
        status: c.status
      };
    });

    const salesThisMonth = await Sale.sum('total', {
      where: { 
        status: { [Op.ne]: 'returned' },
        sale_date: { [Op.gte]: startOfMonth.toISOString().split('T')[0] }
      }
    }) || 0;

    const salesLastMonth = await Sale.sum('total', {
      where: { 
        status: { [Op.ne]: 'returned' },
        sale_date: { 
          [Op.gte]: startOfLastMonth.toISOString().split('T')[0],
          [Op.lte]: endOfLastMonth.toISOString().split('T')[0]
        }
      }
    }) || 0;

    const totalSalesRevenue = await Sale.sum('total', {
      where: { status: { [Op.ne]: 'returned' } }
    }) || 0;

    const salesCount = await Sale.count({
      where: { status: { [Op.ne]: 'returned' } }
    }) || 1;

    const avgOrderValue = totalSalesRevenue / salesCount;
    
    let revenueGrowth = 0;
    if (salesLastMonth > 0) {
      revenueGrowth = ((salesThisMonth - salesLastMonth) / salesLastMonth) * 100;
    } else if (salesThisMonth > 0) {
      revenueGrowth = 100;
    }

    const outstandingAR = await Customer.sum('balance') || 0;
    const unpaidPercentage = totalSalesRevenue > 0 ? (outstandingAR / totalSalesRevenue) * 100 : 0;
    const activePercentage = totalCustomers > 0 ? (activeCustomers / totalCustomers) * 100 : 0;
    const inactivePercentage = totalCustomers > 0 ? (inactiveCustomers / totalCustomers) * 100 : 0;

    res.json({
      summary: {
        totalCustomers,
        newThisMonth,
        activeCustomers,
        activePercentage: activePercentage.toFixed(1),
        inactiveCustomers,
        inactivePercentage: inactivePercentage.toFixed(1),
        salesRevenue: totalSalesRevenue,
        revenueGrowth: revenueGrowth.toFixed(1),
        outstandingAR,
        unpaidPercentage: unpaidPercentage.toFixed(1),
        avgOrderValue
      },
      details: report
    });
  } catch (error) { 
    console.error(error);
    res.status(500).json({ message: 'Server error', error: error.message }); 
  }
};

exports.getExpenseReport = async (req, res) => {
  try {
    const { from, to, category_id } = req.query;
    const where = {};
    if (from || to) { where.date = {}; if (from) where.date[Op.gte] = from; if (to) where.date[Op.lte] = to; }
    if (category_id) where.expense_category_id = category_id;
    const expenses = await Expense.findAll({ where, include: [{ model: ExpenseCategory, as: 'category' }], order: [['date', 'DESC']] });
    const byCategory = await Expense.findAll({
      where, attributes: ['expense_category_id', [sequelize.fn('SUM', sequelize.col('amount')), 'total']],
      include: [{ model: ExpenseCategory, as: 'category', attributes: ['name'] }], group: ['expense_category_id'],
    });
    const totalAmount = expenses.reduce((s, e) => s + parseFloat(e.amount), 0);
    res.json({ expenses, byCategory, summary: { totalAmount, count: expenses.length } });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};
