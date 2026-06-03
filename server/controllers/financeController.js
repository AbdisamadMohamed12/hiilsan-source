const { Op } = require('sequelize');
const { BankAccount, BankTransaction, CashTransaction, Account, JournalEntry, JournalItem, Customer, Supplier, Sale, SaleItem, Purchase, Expense, OtherIncome, OtherPayable, Shareholder, Product, FixedAsset, User, sequelize } = require('../models');
const { logAction } = require('../utils/audit');

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// ============ BANK ACCOUNTS ============
exports.getBankAccounts = async (req, res) => {
  try {
    const accounts = await BankAccount.findAll();
    accounts.sort((a, b) => {
      const an = String(a.bank_name || a.name || '').toLowerCase();
      const bn = String(b.bank_name || b.name || '').toLowerCase();
      return an.localeCompare(bn);
    });
    res.json({ data: accounts });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.createBankAccount = async (req, res) => {
  try {
    const account = await BankAccount.create(req.body);
    res.status(201).json({ message: 'Bank account created', account });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.updateBankAccount = async (req, res) => {
  try {
    const account = await BankAccount.findByPk(req.params.id);
    if (!account) return res.status(404).json({ message: 'Account not found' });
    await account.update(req.body);
    res.json({ message: 'Account updated', account });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ BANK TRANSACTIONS ============
exports.getBankTransactions = async (req, res) => {
  try {
    const { bank_account_id, type, from, to, page = 1, limit = 20 } = req.query;
    const where = {};
    if (bank_account_id) where.bank_account_id = bank_account_id;
    if (type) where.type = type;
    if (from || to) { where.date = {}; if (from) where.date[Op.gte] = from; if (to) where.date[Op.lte] = to; }
    const { count, rows } = await BankTransaction.findAndCountAll({
      where, include: [
        { model: BankAccount, as: 'bankAccount', attributes: ['id', 'name', 'bank_name'] },
        { model: User, as: 'user', attributes: ['id', 'name'], required: false },
      ],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['date', 'DESC'], ['created_at', 'DESC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.createBankTransaction = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { bank_account_id, type, amount, description, reference, to_bank_account_id } = req.body;
    const account = await BankAccount.findByPk(bank_account_id, { transaction: t });
    if (!account) { await t.rollback(); return res.status(404).json({ message: 'Source account not found' }); }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) { await t.rollback(); return res.status(400).json({ message: 'Invalid amount' }); }

    if (type === 'deposit') {
      account.balance = parseFloat(account.balance) + numAmount;
    } else if (type === 'withdrawal') {
      if (parseFloat(account.balance) < numAmount) { await t.rollback(); return res.status(400).json({ message: 'Insufficient bank balance' }); }
      account.balance = parseFloat(account.balance) - numAmount;
    } else if (type === 'transfer') {
      if (!to_bank_account_id) { await t.rollback(); return res.status(400).json({ message: 'Target account required for transfer' }); }
      const toAccount = await BankAccount.findByPk(to_bank_account_id, { transaction: t });
      if (!toAccount) { await t.rollback(); return res.status(404).json({ message: 'Target account not found' }); }
      if (Number(to_bank_account_id) === Number(bank_account_id)) { await t.rollback(); return res.status(400).json({ message: 'Source and target accounts must be different' }); }
      if (parseFloat(account.balance) < numAmount) { await t.rollback(); return res.status(400).json({ message: 'Insufficient bank balance' }); }
      
      account.balance = parseFloat(account.balance) - numAmount;
      toAccount.balance = parseFloat(toAccount.balance) + numAmount;
      await toAccount.save({ transaction: t });
    }
    
    await account.save({ transaction: t });
    const txn = await BankTransaction.create({
      bank_account_id, 
      user_id: req.user.id,
      type, 
      amount: numAmount, 
      balance_after: parseFloat(account.balance || 0),
      description, 
      reference, 
      date: req.body.date || new Date().toISOString().split('T')[0], 
      to_bank_account_id
    }, { transaction: t });
    
    await t.commit();
    res.status(201).json({ message: 'Transaction recorded', transaction: txn });
  } catch (error) { await t.rollback(); res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ CASH TRANSACTIONS ============
exports.getCashTransactions = async (req, res) => {
  try {
    const { type, from, to, page = 1, limit = 20 } = req.query;
    const where = {};
    if (type) where.type = type;
    if (from || to) { where.date = {}; if (from) where.date[Op.gte] = from; if (to) where.date[Op.lte] = to; }
    const { count, rows } = await CashTransaction.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['date', 'DESC'], ['created_at', 'DESC']],
    });
    const totalIn = await CashTransaction.sum('amount', { where: { ...where, type: 'in' } }) || 0;
    const totalOut = await CashTransaction.sum('amount', { where: { ...where, type: 'out' } }) || 0;
    res.json({ data: rows, total: count, totalIn, totalOut, cashInHand: totalIn - totalOut, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.createCashTransaction = async (req, res) => {
  try {
    const txn = await CashTransaction.create(req.body);
    res.status(201).json({ message: 'Cash transaction recorded', transaction: txn });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ CHART OF ACCOUNTS ============
exports.getAccounts = async (req, res) => {
  try {
    const { type } = req.query;
    const where = {};
    if (type) where.type = type;
    const accounts = await Account.findAll({ where, order: [['code', 'ASC']] });
    res.json({ data: accounts });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getAccountsSummary = async (req, res) => {
  try {
    // ===== ASSETS: Real bank accounts + receivables =====
    // Keep SQLite-safe ordering: some schemas use `bank_name` (not `name`).
    // Fetch first, then sort in JS to avoid SQL column errors.
    const bankAccounts = await BankAccount.findAll();
    bankAccounts.sort((a, b) => {
      const an = String(a.bank_name || a.name || '').toLowerCase();
      const bn = String(b.bank_name || b.name || '').toLowerCase();
      return an.localeCompare(bn);
    });
    const assetAccounts = bankAccounts.map(b => ({
      id: `bank_${b.id}`,
      code: `BA-${String(b.id).padStart(3, '0')}`,
      name: b.bank_name || b.name,
      balance: parseFloat(b.balance || 0),
      type: 'asset',
      subtype: 'bank'
    }));

    // Accounts Receivable from customers with balance > 0
    const customersWithBalance = await Customer.findAll({ where: { balance: { [Op.gt]: 0 } }, order: [['name', 'ASC']] });
    const totalReceivable = customersWithBalance.reduce((s, c) => s + parseFloat(c.balance || 0), 0);
    if (totalReceivable > 0) {
      assetAccounts.push({
        id: 'ar_total',
        code: '1020',
        name: 'Accounts Receivable',
        balance: totalReceivable,
        type: 'asset',
        subtype: 'receivable',
        details: customersWithBalance.map(c => ({ name: c.name, balance: parseFloat(c.balance) }))
      });
    }

    const totalAssets = assetAccounts.reduce((s, a) => s + a.balance, 0);

    // ===== LIABILITIES: Supplier payables =====
    const suppliersWithBalance = await Supplier.findAll({ where: { balance: { [Op.gt]: 0 } }, order: [['name', 'ASC']] });
    const totalPayable = suppliersWithBalance.reduce((s, s2) => s + parseFloat(s2.balance || 0), 0);
    const liabilityAccounts = [];
    if (totalPayable > 0) {
      liabilityAccounts.push({
        id: 'ap_total',
        code: '2000',
        name: 'Accounts Payable',
        balance: totalPayable,
        type: 'liability',
        subtype: 'payable',
        details: suppliersWithBalance.map(s => ({ name: s.name, balance: parseFloat(s.balance) }))
      });
    }
    const totalLiabilities = liabilityAccounts.reduce((s, a) => s + a.balance, 0);

    // ===== EQUITY =====
    // Owner Capital should reflect real shareholder net investment,
    // not a balancing shortcut.
    const shareholders = await Shareholder.findAll({
      attributes: ['total_invested', 'total_withdrawn']
    });
    const ownerCapitalFromShareholders = shareholders.reduce((sum, sh) => {
      return sum + (parseFloat(sh.total_invested || 0) - parseFloat(sh.total_withdrawn || 0));
    }, 0);

    const balancingEquity = (totalAssets - totalLiabilities) - ownerCapitalFromShareholders;
    const equityAccounts = [{
      id: 'equity_owner',
      code: '3000',
      name: 'Owner Capital',
      balance: ownerCapitalFromShareholders,
      type: 'equity'
    }];
    if (Math.abs(balancingEquity) > 0.0001) {
      equityAccounts.push({
        id: 'equity_retained',
        code: '3010',
        name: 'Retained / Current Earnings',
        balance: balancingEquity,
        type: 'equity'
      });
    }
    const totalEquity = equityAccounts.reduce((s, a) => s + a.balance, 0);

    // ===== INCOME: Real sales + other income totals =====
    const completedSalesWhere = { status: 'completed' };
    const totalSalesGross = await Sale.sum('total', { where: completedSalesWhere }) || 0;
    const totalSalesTax = await Sale.sum('tax', { where: completedSalesWhere }) || 0;
    const totalSalesRevenue = toNumber(totalSalesGross) - toNumber(totalSalesTax);
    const totalOtherIncome = await OtherIncome.sum('amount') || 0;
    const incomeAccounts = [
      { id: 'inc_sales', code: '4000', name: 'Sales Revenue', balance: totalSalesRevenue, type: 'income' },
    ];
    if (totalOtherIncome > 0) {
      incomeAccounts.push({ id: 'inc_other', code: '4020', name: 'Other Income', balance: totalOtherIncome, type: 'income' });
    }
    const totalIncome = incomeAccounts.reduce((s, a) => s + a.balance, 0);

    // ===== EXPENSES: Real expense totals by category =====
    const expensesByCategory = await Expense.findAll({
      attributes: ['expense_category_id', [sequelize.fn('SUM', sequelize.col('amount')), 'total']],
      where: { status: 'approved' },
      group: ['expense_category_id'],
      raw: true
    });
    // Get category names
    const { ExpenseCategory } = require('../models');
    const allCats = await ExpenseCategory.findAll({ raw: true });
    const catMap = {};
    allCats.forEach(c => { catMap[c.id] = c.name; });

    const expenseAccounts = expensesByCategory.map((e, i) => ({
      id: `exp_${e.expense_category_id}`,
      code: `5${String(i).padStart(3, '0')}`,
      name: catMap[e.expense_category_id] || 'Other',
      balance: parseFloat(e.total || 0),
      type: 'expense'
    }));
    const totalExpense = expenseAccounts.reduce((s, a) => s + a.balance, 0);

    res.json({
      assets: { accounts: assetAccounts, total: totalAssets },
      liabilities: { accounts: liabilityAccounts, total: totalLiabilities },
      equity: { accounts: equityAccounts, total: totalEquity },
      income: { accounts: incomeAccounts, total: totalIncome },
      expense: { accounts: expenseAccounts, total: totalExpense },
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.createAccount = async (req, res) => {
  try {
    const account = await Account.create(req.body);
    res.status(201).json({ message: 'Account created', account });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.updateAccount = async (req, res) => {
  try {
    const account = await Account.findByPk(req.params.id);
    if (!account) return res.status(404).json({ message: 'Account not found' });
    await account.update(req.body);
    res.json({ message: 'Account updated', account });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ JOURNAL ENTRIES ============
exports.getJournalEntries = async (req, res) => {
  try {
    const { from, to, page = 1, limit = 20 } = req.query;
    const where = {};
    if (from || to) { where.date = {}; if (from) where.date[Op.gte] = from; if (to) where.date[Op.lte] = to; }
    const { count, rows } = await JournalEntry.findAndCountAll({
      where, include: [{ model: JournalItem, as: 'items', include: [{ model: Account, as: 'account' }] }],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['date', 'DESC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.createJournalEntry = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { date, reference, description, items } = req.body;
    if (!items || items.length < 2) { await t.rollback(); return res.status(400).json({ message: 'At least 2 journal items required' }); }
    const totalDebit = items.reduce((s, i) => s + parseFloat(i.debit || 0), 0);
    const totalCredit = items.reduce((s, i) => s + parseFloat(i.credit || 0), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.01) { await t.rollback(); return res.status(400).json({ message: 'Debit and Credit must be equal' }); }

    const entry = await JournalEntry.create({ date, reference, description, user_id: req.user.id }, { transaction: t });
    for (const item of items) {
      await JournalItem.create({ ...item, journal_entry_id: entry.id }, { transaction: t });
      const account = await Account.findByPk(item.account_id, { transaction: t });
      if (account) {
        const isDebitNormal = ['asset', 'expense'].includes(account.type);
        const change = isDebitNormal ? (parseFloat(item.debit || 0) - parseFloat(item.credit || 0)) : (parseFloat(item.credit || 0) - parseFloat(item.debit || 0));
        account.balance = parseFloat(account.balance) + change;
        await account.save({ transaction: t });
      }
    }
    await t.commit();
    const result = await JournalEntry.findByPk(entry.id, { include: [{ model: JournalItem, as: 'items', include: [{ model: Account, as: 'account' }] }] });
    res.status(201).json({ message: 'Journal entry created', entry: result });
  } catch (error) { await t.rollback(); res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ FINANCIAL STATEMENTS ============
exports.getProfitLoss = async (req, res) => {
  try {
    const { from, to } = req.query;
    const { Sale, Expense, SaleItem } = require('../models');
    const dateFilter = {};
    if (from || to) { if (from) dateFilter[Op.gte] = from; if (to) dateFilter[Op.lte] = to; }

    const salesWhere = from || to ? { sale_date: dateFilter, status: { [Op.ne]: 'returned' } } : { status: { [Op.ne]: 'returned' } };
    const expenseWhere = from || to ? { date: dateFilter } : {};

    const totalRevenueGross = await Sale.sum('total', { where: salesWhere }) || 0;
    const totalRevenueTax = await Sale.sum('tax', { where: salesWhere }) || 0;
    const totalDiscount = await Sale.sum('discount', { where: salesWhere }) || 0;
    // Revenue for profit calculation: gross minus tax (discounts shown for info only, not subtracted from profit)
    const totalRevenue = toNumber(totalRevenueGross) - toNumber(totalRevenueTax);
    
    const saleItems = await SaleItem.findAll({
      include: [{ model: Sale, attributes: [], where: salesWhere }]
    });
    const totalCOGS = saleItems.reduce((s, item) => s + (parseFloat(item.cost_price || 0) * item.qty), 0);
    const totalExpenses = await Expense.sum('amount', { where: expenseWhere }) || 0;

    const grossProfit = totalRevenue - totalCOGS;
    const netProfit = grossProfit - totalExpenses;

    // Get breakdown by category
    const expensesByCategory = await Expense.findAll({
      where: expenseWhere, attributes: ['expense_category_id', [sequelize.fn('SUM', sequelize.col('amount')), 'total']],
      include: [{ model: require('../models').ExpenseCategory, as: 'category', attributes: ['name'] }],
      group: ['expense_category_id'],
    });

    res.json({
      totalRevenueGross: toNumber(totalRevenueGross),
      totalRevenueTax: toNumber(totalRevenueTax),
      totalDiscount: toNumber(totalDiscount),
      totalRevenue: toNumber(totalRevenue),
      totalCOGS,
      grossProfit,
      totalExpenses,
      netProfit,
      expensesByCategory,
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getBalanceSheet = async (req, res) => {
  try {
    const { from, to } = req.query;

    // Period filter is used for retained earnings calculation (income/expense),
    // while asset/liability balances are always current snapshot values.
    const salesWhere = { status: { [Op.ne]: 'returned' } };
    const expenseWhere = {};
    if (from || to) {
      salesWhere.sale_date = {};
      expenseWhere.date = {};
      if (from) {
        salesWhere.sale_date[Op.gte] = from;
        expenseWhere.date[Op.gte] = from;
      }
      if (to) {
        salesWhere.sale_date[Op.lte] = to;
        expenseWhere.date[Op.lte] = to;
      }
    }

    // ---------- Assets ----------
    const bankAccounts = await BankAccount.findAll();
    bankAccounts.sort((a, b) => {
      const an = String(a.bank_name || a.name || '').toLowerCase();
      const bn = String(b.bank_name || b.name || '').toLowerCase();
      return an.localeCompare(bn);
    });
    const bankAssetRows = bankAccounts.map((b, idx) => {
      const isCash = String(b.bank_name || b.name || '').toLowerCase().includes('cash');
      return {
        id: `bank_${b.id}`,
        code: isCash ? '1000' : String(1010 + idx),
        name: b.bank_name || b.name || `Bank ${b.id}`,
        balance: toNumber(b.balance),
        status: b.status || 'active',
      };
    });

    const totalReceivable = await Customer.sum('balance', { where: { balance: { [Op.gt]: 0 } } }) || 0;
    const inventoryProducts = await Product.findAll({
      where: { status: 'active' },
      attributes: ['stock_qty', 'purchase_price'],
    });
    const inventoryValue = inventoryProducts.reduce((sum, p) => {
      return sum + (toNumber(p.stock_qty) * toNumber(p.purchase_price));
    }, 0);
    const fixedAssetsValue = await FixedAsset.sum('current_value', { where: { status: { [Op.ne]: 'disposed' } } }) || 0;

    const assets = [
      ...bankAssetRows,
      { id: 'ar_total', code: '1020', name: 'Accounts Receivable', balance: toNumber(totalReceivable), status: 'active' },
      { id: 'inventory_asset', code: '1030', name: 'Inventory', balance: toNumber(inventoryValue), status: 'active' },
      { id: 'fixed_assets', code: '1040', name: 'Fixed Assets (net)', balance: toNumber(fixedAssetsValue), status: 'active' },
    ];
    const totalAssets = assets.reduce((s, a) => s + toNumber(a.balance), 0);

    // ---------- Liabilities ----------
    const totalPayable = await Supplier.sum('balance', { where: { balance: { [Op.gt]: 0 } } }) || 0;
    const otherPayableGroups = await OtherPayable.findAll({
      attributes: ['category', [sequelize.fn('SUM', sequelize.col('amount')), 'total']],
      group: ['category'],
      order: [['category', 'ASC']],
    });
    const otherPayableRows = otherPayableGroups.map((row, idx) => ({
      id: `other_payable_${idx}`,
      code: String(2020 + idx * 10),
      name: String(row.category || 'Other Payable'),
      balance: toNumber(row.dataValues.total || 0),
      status: 'active',
    }));
    const totalOtherPayables = otherPayableRows.reduce((sum, row) => sum + toNumber(row.balance), 0);
    const taxPayableAccount = await Account.findOne({ where: { code: '2010' } });
    const taxPayable = Math.max(0, toNumber(taxPayableAccount?.balance));

    const liabilities = [
      { id: 'ap_total', code: '2000', name: 'Accounts Payable', balance: toNumber(totalPayable), status: 'active' },
      ...otherPayableRows,
      { id: 'tax_payable', code: '2010', name: 'Tax Payable', balance: taxPayable, status: 'active' },
    ];
    const totalLiabilities = liabilities.reduce((s, a) => s + toNumber(a.balance), 0);

    // ---------- Equity ----------
    const shareholderRows = await Shareholder.findAll({
      attributes: ['id', 'name', 'total_invested', 'total_withdrawn'],
    });
    const shareholderCapitalRows = shareholderRows.map((sh, idx) => ({
      id: `shareholder_${sh.id}`,
      code: String(3110 + idx * 10),
      name: `${String(sh.name || 'Shareholder').trim()} Investment`,
      balance: toNumber(sh.total_invested) - toNumber(sh.total_withdrawn),
      status: 'active',
    }));
    const ownerCapital = shareholderCapitalRows.reduce((sum, row) => sum + toNumber(row.balance), 0);

    const totalRevenueGross = await Sale.sum('total', { where: salesWhere }) || 0;
    const totalRevenueTax = await Sale.sum('tax', { where: salesWhere }) || 0;
    const salesRevenueNet = toNumber(totalRevenueGross) - toNumber(totalRevenueTax);
    const totalOtherIncome = await OtherIncome.sum('amount') || 0;
    const salesItems = await SaleItem.findAll({
      include: [{ model: Sale, attributes: [], where: salesWhere }],
      raw: true,
      nest: true,
    });
    const totalCOGS = salesItems.reduce((sum, item) => {
      return sum + (toNumber(item.qty) * toNumber(item.cost_price));
    }, 0);
    const totalExpenses = await Expense.sum('amount', { where: expenseWhere }) || 0;
    const retainedFromOperations = toNumber(salesRevenueNet) + toNumber(totalOtherIncome) - toNumber(totalCOGS) - toNumber(totalExpenses);

    // Ensure Balance Sheet equation stays consistent with live assets/liabilities.
    const equityRequired = totalAssets - totalLiabilities;
    const retainedEarnings = equityRequired - toNumber(ownerCapital) - toNumber(retainedFromOperations);

    const equity = [
      ...shareholderCapitalRows,
      { id: 'retained_earnings', code: '3010', name: 'Retained Earnings', balance: toNumber(retainedEarnings), status: 'active' },
      { id: 'net_income', code: '3020', name: 'Net Income', balance: toNumber(retainedFromOperations), status: 'active' },
    ];
    const totalEquity = equity.reduce((s, a) => s + toNumber(a.balance), 0);

    res.json({
      assets,
      liabilities,
      equity,
      totalAssets,
      totalLiabilities,
      totalEquity,
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getTrialBalance = async (req, res) => {
  try {
    const { from, to } = req.query;
    const salesWhere = { status: { [Op.ne]: 'returned' } };
    const expenseWhere = {};
    const otherIncomeWhere = {};

    if (from || to) {
      salesWhere.sale_date = {};
      expenseWhere.date = {};
      otherIncomeWhere.date = {};
      if (from) {
        salesWhere.sale_date[Op.gte] = from;
        expenseWhere.date[Op.gte] = from;
        otherIncomeWhere.date[Op.gte] = from;
      }
      if (to) {
        salesWhere.sale_date[Op.lte] = to;
        expenseWhere.date[Op.lte] = to;
        otherIncomeWhere.date[Op.lte] = to;
      }
    }

    const [
      chartAccounts,
      bankAccounts,
      products,
      customers,
      suppliers,
      fixedAssets,
      shareholders,
      totalRevenueGross,
      totalRevenueTax,
      salesItems,
      expenseRows,
      totalOtherIncome,
      taxPayableAccount,
    ] = await Promise.all([
      Account.findAll({ order: [['code', 'ASC']] }),
      BankAccount.findAll(),
      Product.findAll({
        where: { status: 'active' },
        attributes: ['stock_qty', 'purchase_price'],
      }),
      Customer.findAll({ attributes: ['balance'] }),
      Supplier.findAll({ attributes: ['balance'] }),
      FixedAsset.findAll({ attributes: ['current_value', 'status'] }),
      Shareholder.findAll({ attributes: ['total_invested', 'total_withdrawn'] }),
      Sale.sum('total', { where: salesWhere }),
      Sale.sum('tax', { where: salesWhere }),
      SaleItem.findAll({
        attributes: ['qty', 'cost_price'],
        include: [{ model: Sale, attributes: [], where: salesWhere }],
        raw: true,
        nest: true,
      }),
      Expense.findAll({
        where: { ...expenseWhere, status: { [Op.ne]: 'rejected' } },
        attributes: ['amount'],
        include: [{ model: require('../models').ExpenseCategory, as: 'category', attributes: ['name'], required: false }],
      }),
      OtherIncome.sum('amount', { where: otherIncomeWhere }),
      Account.findOne({ where: { code: '2010' } }),
    ]);

    const cashInHand = bankAccounts.reduce((sum, b) => {
      const n = String(b.bank_name || b.name || '').toLowerCase();
      return n.includes('cash') ? sum + toNumber(b.balance) : sum;
    }, 0);

    const bankOnlyAccounts = bankAccounts
      .filter((b) => !String(b.bank_name || b.name || '').toLowerCase().includes('cash'))
      .map((b, idx) => ({
        code: String(1011 + idx),
        name: b.bank_name || b.name || `Bank ${b.id}`,
        type: 'asset',
        balance: toNumber(b.balance),
        status: b.status || 'active',
      }));

    const accountsReceivable = customers.reduce((sum, c) => {
      const bal = toNumber(c.balance);
      return bal > 0 ? sum + bal : sum;
    }, 0);

    const inventoryValue = products.reduce((sum, p) => {
      return sum + (toNumber(p.stock_qty) * toNumber(p.purchase_price));
    }, 0);

    const fixedAssetsValue = fixedAssets.reduce((sum, a) => {
      if (String(a.status || '').toLowerCase() === 'disposed') return sum;
      return sum + toNumber(a.current_value);
    }, 0);

    const accountsPayable = suppliers.reduce((sum, s) => {
      const bal = toNumber(s.balance);
      return bal > 0 ? sum + bal : sum;
    }, 0);

    const ownerCapital = shareholders.reduce((sum, sh) => {
      return sum + toNumber(sh.total_invested) - toNumber(sh.total_withdrawn);
    }, 0);

    const revenueNet = toNumber(totalRevenueGross) - toNumber(totalRevenueTax);
    const cogs = salesItems.reduce((sum, item) => {
      return sum + (toNumber(item.qty) * toNumber(item.cost_price));
    }, 0);
    const expenseCodeByCategory = [
      { match: /salary|payroll|wage/i, code: '5010', name: 'Salary Expense' },
      { match: /rent|lease/i, code: '5020', name: 'Rent Expense' },
      { match: /utility|electric|water|internet|phone/i, code: '5030', name: 'Utility Expense' },
      { match: /marketing|advert|ads|promotion/i, code: '5040', name: 'Marketing Expense' },
      { match: /fuel|transport|logistic/i, code: '5050', name: 'Fuel Expense' },
      { match: /maintenance|repair|service/i, code: '5060', name: 'Maintenance Expense' },
    ];

    const expenseByCode = new Map();
    let expensesTotal = 0;
    for (const ex of expenseRows) {
      const amount = toNumber(ex.amount);
      if (amount <= 0) continue;
      expensesTotal += amount;
      const catName = String(ex?.category?.name || '').trim();
      const matched = expenseCodeByCategory.find((row) => row.match.test(catName));
      const code = matched?.code || '5099';
      const name = matched?.name || (catName ? `${catName} Expense` : 'General Expense');
      const current = expenseByCode.get(code) || { code, name, type: 'expense', balance: 0, status: 'active' };
      current.balance += amount;
      expenseByCode.set(code, current);
    }
    const otherIncome = toNumber(totalOtherIncome);
    const taxPayable = Math.max(0, toNumber(taxPayableAccount?.balance));

    const bankOnly = bankOnlyAccounts.reduce((sum, b) => sum + toNumber(b.balance), 0);
    const assetsTotal = cashInHand + bankOnly + accountsReceivable + inventoryValue + fixedAssetsValue;
    const liabilitiesWithoutTax = accountsPayable;
    const liabilitiesTotal = liabilitiesWithoutTax + taxPayable;
    const currentPeriodResult = revenueNet + otherIncome - cogs - expensesTotal;
    const retainedEarnings = assetsTotal - liabilitiesTotal - ownerCapital - currentPeriodResult;

    const computedByCode = new Map([
      ['1000', { name: 'Cash in Hand', type: 'asset', balance: cashInHand }],
      ['1020', { name: 'Accounts Receivable', type: 'asset', balance: accountsReceivable }],
      ['1030', { name: 'Inventory', type: 'asset', balance: inventoryValue }],
      ['1040', { name: 'Fixed Assets (net)', type: 'asset', balance: fixedAssetsValue }],
      ['2000', { name: 'Accounts Payable', type: 'liability', balance: accountsPayable }],
      ['2010', { name: 'Tax Payable', type: 'liability', balance: taxPayable }],
      ['3000', { name: 'Owner Equity', type: 'equity', balance: ownerCapital }],
      ['3010', { name: 'Retained Earnings', type: 'equity', balance: retainedEarnings }],
      ['4000', { name: 'Sales Revenue', type: 'income', balance: revenueNet }],
      ['4020', { name: 'Other Income', type: 'income', balance: otherIncome }],
      ['5000', { name: 'Cost of Goods Sold', type: 'expense', balance: cogs }],
      ...Array.from(expenseByCode.entries()).map(([code, row]) => [code, row]),
    ]);

    const byCode = new Map();
    for (const acc of chartAccounts) {
      const code = String(acc.code || '');
      byCode.set(code, {
        ...acc.toJSON(),
        code,
        balance: toNumber(acc.balance),
        status: acc.status || 'active',
      });
    }

    for (const [code, computed] of computedByCode.entries()) {
      const existing = byCode.get(code);
      byCode.set(code, {
        id: existing?.id || null,
        code,
        name: computed.name,
        type: computed.type,
        status: existing?.status || 'active',
        balance: toNumber(computed.balance),
      });
    }

    // Add each real bank account separately (instead of one aggregated "Bank Account")
    for (const bankRow of bankOnlyAccounts) {
      byCode.set(`bank_${bankRow.code}_${bankRow.name}`, {
        id: null,
        code: bankRow.code,
        name: bankRow.name,
        type: bankRow.type,
        status: bankRow.status,
        balance: toNumber(bankRow.balance),
      });
    }

    // Drop duplicate legacy aliases when canonical lines are already present
    const duplicateAliasCodes = new Set(['1200', '1300']);
    const allRows = Array.from(byCode.values())
      .filter((row) => !duplicateAliasCodes.has(String(row.code)))
      .filter((row) => String(row.code) !== '1010')
      .sort((a, b) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true }));

    let totalDebits = 0;
    let totalCredits = 0;
    const data = allRows.map((a) => {
      const isDebitNormal = ['asset', 'expense'].includes(String(a.type || '').toLowerCase());
      const bal = toNumber(a.balance);
      const debit = isDebitNormal
        ? (bal > 0 ? bal : 0)
        : (bal < 0 ? Math.abs(bal) : 0);
      const credit = isDebitNormal
        ? (bal < 0 ? Math.abs(bal) : 0)
        : (bal > 0 ? bal : 0);
      totalDebits += debit;
      totalCredits += credit;
      return { ...a, debit, credit };
    });

    res.json({ data, totalDebits, totalCredits });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getCashFlow = async (req, res) => {
  try {
    const { from, to } = req.query;
    const where = {};
    if (from || to) { where.date = {}; if (from) where.date[Op.gte] = from; if (to) where.date[Op.lte] = to; }
    const cashIn = await CashTransaction.findAll({ where: { ...where, type: 'in' }, order: [['date', 'DESC']] });
    const cashOut = await CashTransaction.findAll({ where: { ...where, type: 'out' }, order: [['date', 'DESC']] });
    const totalIn = cashIn.reduce((s, t) => s + parseFloat(t.amount), 0);
    const totalOut = cashOut.reduce((s, t) => s + parseFloat(t.amount), 0);
    res.json({ cashIn, cashOut, totalIn, totalOut, netCashFlow: totalIn - totalOut });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};
