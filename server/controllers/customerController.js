const { Op } = require('sequelize');
const { Customer, Sale, SaleItem, Payment, sequelize } = require('../models');
const { logAction } = require('../utils/audit');
const { recordFinancialImpact } = require('../utils/finance');

const today = () => new Date().toISOString().split('T')[0];
const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const normalizeKey = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const getValueByAliases = (row, aliases = []) => {
  if (!row || typeof row !== 'object') return '';
  const normalizedMap = {};
  Object.keys(row).forEach((key) => {
    normalizedMap[normalizeKey(key)] = row[key];
  });
  for (const alias of aliases) {
    const value = normalizedMap[normalizeKey(alias)];
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return '';
};

exports.getAll = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status } = req.query;
    const where = {};
    if (search) where[Op.or] = [{ name: { [Op.like]: `%${search}%` } }, { phone: { [Op.like]: `%${search}%` } }, { email: { [Op.like]: `%${search}%` } }];
    if (status) where.status = status;
    const { count, rows } = await Customer.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['name', 'ASC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getOne = async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id, {
      include: [{ model: Sale, as: 'Sales', limit: 20, order: [['created_at', 'DESC']], include: [{ model: SaleItem, as: 'items' }] }],
    });
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    res.json(customer);
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.create = async (req, res) => {
  try {
    const customer = await Customer.create(req.body);
    await logAction(req.user.id, 'create', 'Customer', customer.id, null, customer.toJSON(), req);
    res.status(201).json({ message: 'Customer created', customer });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.importBulk = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) {
      await t.rollback();
      return res.status(400).json({ message: 'No rows found in the uploaded file' });
    }

    let created = 0;
    let skipped = 0;
    const errors = [];

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index] || {};
      try {
        const name = String(getValueByAliases(row, ['name', 'customer', 'customer_name', 'customer name', 'full_name', 'full name']) || '').trim();
        if (!name) {
          skipped += 1;
          errors.push({ row: index + 2, reason: 'Missing customer name' });
          continue;
        }

        const phone = String(getValueByAliases(row, ['phone', 'mobile', 'mobile_no', 'mobile no', 'tel']) || '').trim();
        const email = String(getValueByAliases(row, ['email', 'email_address', 'email address']) || '').trim();
        const address = String(getValueByAliases(row, ['address', 'address1', 'location']) || '').trim();
        const city = String(getValueByAliases(row, ['city', 'town']) || '').trim();
        const credit_limit = Math.max(0, toNumber(getValueByAliases(row, ['credit_limit', 'credit limit', 'credit', 'limit']), 0));
        const balance = Math.max(0, toNumber(getValueByAliases(row, ['balance', 'opening_balance', 'opening balance', 'due']), 0));
        const statusRaw = String(getValueByAliases(row, ['status']) || 'active').toLowerCase().trim();
        const status = statusRaw === 'inactive' ? 'inactive' : 'active';

        const duplicateWhere = [];
        if (email) duplicateWhere.push({ email });
        if (phone) duplicateWhere.push({ phone });
        duplicateWhere.push({ name });
        const existing = await Customer.findOne({ where: { [Op.or]: duplicateWhere }, transaction: t });
        if (existing) {
          skipped += 1;
          errors.push({ row: index + 2, reason: `Customer already exists (${existing.name})` });
          continue;
        }

        const customer = await Customer.create({
          name,
          phone: phone || null,
          email: email || null,
          address: address || null,
          city: city || null,
          credit_limit,
          balance,
          status,
        }, { transaction: t });
        created += 1;
        try {
          await logAction(req.user.id, 'create', 'Customer', customer.id, null, customer.toJSON(), req);
        } catch (error) {
          // Keep import successful even if audit logging fails for one row.
        }
      } catch (error) {
        skipped += 1;
        errors.push({ row: index + 2, reason: error.message || 'Invalid row' });
      }
    }

    await t.commit();
    return res.json({
      message: `Customers import completed. Created ${created}, skipped ${skipped}.`,
      created,
      skipped,
      errors,
    });
  } catch (error) {
    await t.rollback();
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.update = async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    const old = customer.toJSON();
    await customer.update(req.body);
    await logAction(req.user.id, 'update', 'Customer', customer.id, old, customer.toJSON(), req);
    res.json({ message: 'Customer updated', customer });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.remove = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const customer = await Customer.findByPk(req.params.id, { transaction: t });
    if (!customer) {
      await t.rollback();
      return res.status(404).json({ message: 'Customer not found' });
    }

    const outstandingReceivable = Math.max(0, toNumber(customer.balance));
    if (outstandingReceivable > 0) {
      await t.rollback();
      return res.status(400).json({
        message: 'Cannot delete customer with outstanding receivable balance. Please clear balance first.',
      });
    }

    const linkedSales = await Sale.count({
      where: { customer_id: customer.id },
      transaction: t,
    });
    const linkedPayments = await Payment.count({
      where: { payable_type: 'customer', payable_id: customer.id },
      transaction: t,
    });

    if (linkedSales > 0 || linkedPayments > 0) {
      const oldValues = customer.toJSON();
      await customer.update({ status: 'inactive' }, { transaction: t });
      await t.commit();
      await logAction(req.user.id, 'update', 'Customer', customer.id, oldValues, customer.toJSON(), req);
      return res.json({
        message: 'Customer has transactions, so it was archived (set inactive) instead of deleted',
        archived: true,
        customer,
      });
    }

    const oldValues = customer.toJSON();
    await customer.destroy({ transaction: t });
    await t.commit();
    await logAction(req.user.id, 'delete', 'Customer', customer.id, oldValues, null, req);
    return res.json({ message: 'Customer deleted' });
  } catch (error) {
    await t.rollback();
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getStatement = async (req, res) => {
  try {
    const { from, to } = req.query;
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ message: 'Customer not found' });
    const where = { customer_id: customer.id };
    if (from || to) { where.sale_date = {}; if (from) where.sale_date[Op.gte] = from; if (to) where.sale_date[Op.lte] = to; }
    const sales = await Sale.findAll({ where, order: [['sale_date', 'ASC']], include: [{ model: SaleItem, as: 'items' }] });
    const saleIds = sales.map((sale) => sale.id);
    const payments = await Payment.findAll({
      where: {
        [Op.or]: [
          { payable_type: 'customer', payable_id: customer.id },
          saleIds.length ? { payable_type: 'sale', payable_id: { [Op.in]: saleIds } } : null,
        ].filter(Boolean),
      },
      order: [['date', 'ASC']],
    });

    const totals = sales.reduce((acc, sale) => {
      acc.orders += 1;
      acc.totalSpent += toNumber(sale.total);
      acc.totalPaid += toNumber(sale.paid);
      acc.totalDue += toNumber(sale.due);
      if (sale.status === 'returned') acc.returns += 1;
      if (!acc.lastOrderDate || String(sale.sale_date) > String(acc.lastOrderDate)) {
        acc.lastOrderDate = sale.sale_date;
      }
      return acc;
    }, { orders: 0, totalSpent: 0, totalPaid: 0, totalDue: 0, returns: 0, lastOrderDate: null });

    const avgOrderValue = totals.orders > 0 ? totals.totalSpent / totals.orders : 0;
    const repeatOrders = Math.max(0, totals.orders - 1);
    const loyaltyTier = totals.orders >= 10 || totals.totalSpent >= 5000
      ? 'Gold'
      : totals.orders >= 5 || totals.totalSpent >= 2000
        ? 'Silver'
        : totals.orders >= 2
          ? 'Bronze'
          : 'New';

    res.json({
      customer,
      sales,
      payments,
      balance: customer.balance,
      loyalty: {
        total_orders: totals.orders,
        repeat_orders: repeatOrders,
        total_spent: totals.totalSpent,
        total_paid: totals.totalPaid,
        total_due: totals.totalDue,
        avg_order_value: avgOrderValue,
        returns_count: totals.returns,
        last_order_date: totals.lastOrderDate,
        loyalty_tier: loyaltyTier,
      },
    });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.receivePayment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { amount, method = 'cash', reference, notes, bank_account_id } = req.body;
    const customer = await Customer.findByPk(req.params.id, { transaction: t });
    if (!customer) { await t.rollback(); return res.status(404).json({ message: 'Customer not found' }); }

    const due = Math.max(0, toNumber(customer.balance));
    if (due <= 0) { await t.rollback(); return res.status(400).json({ message: 'No amount due' }); }

    const requestedAmount = toNumber(amount);
    if (requestedAmount <= 0) { await t.rollback(); return res.status(400).json({ message: 'Payment amount must be greater than zero' }); }

    const payAmount = Math.min(requestedAmount, due);
    
    customer.balance = Math.max(0, due - payAmount);
    await customer.save({ transaction: t });
    
    const payment = await Payment.create({ 
      payable_type: 'customer', 
      payable_id: customer.id, 
      amount: payAmount, 
      method, 
      bank_account_id,
      reference, 
      date: today(),
      user_id: req.user.id, 
      notes 
    }, { transaction: t });

    // Record financial impact
    await recordFinancialImpact({
      method,
      amount: payAmount,
      bank_account_id,
      description: `Payment from Customer: ${customer.name}`,
      reference,
      transactionType: 'in', // Customer payment is money IN
      category: 'sales'
    }, { transaction: t });

    await t.commit();
    res.json({ message: 'Payment received', customer, payment });
  } catch (error) { await t.rollback(); res.status(500).json({ message: 'Server error', error: error.message }); }
};
