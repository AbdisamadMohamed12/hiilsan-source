//supplier controller
const { Op } = require('sequelize');
const { Supplier, Purchase, PurchaseItem, Payment, BankAccount, sequelize } = require('../models');
const { logAction } = require('../utils/audit');
const { recordFinancialImpact } = require('../utils/finance');

const today = () => new Date().toISOString().split('T')[0];
const { parseNumber } = require('../utils/parseNumber');
const toNumber = (v, f = 0) => parseNumber(v, f);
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
    // By default, only show active suppliers (archived suppliers are status='inactive').
    if (!status) where.status = 'active';
    if (search) where[Op.or] = [{ name: { [Op.like]: `%${search}%` } }, { phone: { [Op.like]: `%${search}%` } }, { company: { [Op.like]: `%${search}%` } }];
    if (status) where.status = status;
    const { count, rows } = await Supplier.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['name', 'ASC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getOne = async (req, res) => {
  try {
    const supplier = await Supplier.findByPk(req.params.id, {
      include: [{ model: Purchase, as: 'Purchases', limit: 20, order: [['created_at', 'DESC']], include: [{ model: PurchaseItem, as: 'items' }] }],
    });
    if (!supplier) return res.status(404).json({ message: 'Supplier not found' });
    res.json(supplier);
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.create = async (req, res) => {
  try {
    const supplier = await Supplier.create(req.body);
    await logAction(req.user.id, 'create', 'Supplier', supplier.id, null, supplier.toJSON(), req);
    res.status(201).json({ message: 'Supplier created', supplier });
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
        const name = String(getValueByAliases(row, ['name', 'supplier', 'supplier_name', 'supplier name', 'full_name', 'full name']) || '').trim();
        if (!name) {
          skipped += 1;
          errors.push({ row: index + 2, reason: 'Missing supplier name' });
          continue;
        }

        const company = String(getValueByAliases(row, ['company', 'company_name', 'company name']) || '').trim();
        const phone = String(getValueByAliases(row, ['phone', 'mobile', 'mobile_no', 'mobile no', 'tel']) || '').trim();
        const email = String(getValueByAliases(row, ['email', 'email_address', 'email address']) || '').trim();
        const address = String(getValueByAliases(row, ['address', 'address1', 'location']) || '').trim();
        const city = String(getValueByAliases(row, ['city', 'town']) || '').trim();
        const balance = Math.max(0, toNumber(getValueByAliases(row, ['balance', 'opening_balance', 'opening balance', 'due']), 0));
        const statusRaw = String(getValueByAliases(row, ['status']) || 'active').toLowerCase().trim();
        const status = statusRaw === 'inactive' ? 'inactive' : 'active';

        const duplicateWhere = [];
        if (email) duplicateWhere.push({ email });
        if (phone) duplicateWhere.push({ phone });
        duplicateWhere.push({ name });
        const existing = await Supplier.findOne({ where: { [Op.or]: duplicateWhere }, transaction: t });
        if (existing) {
          skipped += 1;
          errors.push({ row: index + 2, reason: `Supplier already exists (${existing.name})` });
          continue;
        }

        const supplier = await Supplier.create({
          name,
          company: company || null,
          phone: phone || null,
          email: email || null,
          address: address || null,
          city: city || null,
          balance,
          status,
        }, { transaction: t });
        created += 1;
        try {
          await logAction(req.user.id, 'create', 'Supplier', supplier.id, null, supplier.toJSON(), req);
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
      message: `Suppliers import completed. Created ${created}, skipped ${skipped}.`,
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
    const supplier = await Supplier.findByPk(req.params.id);
    if (!supplier) return res.status(404).json({ message: 'Supplier not found' });
    const old = supplier.toJSON();
    await supplier.update(req.body);
    await logAction(req.user.id, 'update', 'Supplier', supplier.id, old, supplier.toJSON(), req);
    res.json({ message: 'Supplier updated', supplier });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.remove = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const supplier = await Supplier.findByPk(req.params.id, { transaction: t });
    if (!supplier) {
      await t.rollback();
      return res.status(404).json({ message: 'Supplier not found' });
    }

    const linkedPurchases = await Purchase.count({
      where: { supplier_id: supplier.id },
      transaction: t,
    });
    const linkedPayments = await Payment.count({
      where: { payable_type: 'supplier', payable_id: supplier.id },
      transaction: t,
    });

    if (linkedPurchases > 0 || linkedPayments > 0) {
      const oldValues = supplier.toJSON();
      await supplier.update({ status: 'inactive' }, { transaction: t });
      await t.commit();
      await logAction(req.user.id, 'update', 'Supplier', supplier.id, oldValues, supplier.toJSON(), req);
      return res.json({
        message: 'Supplier has transactions, so it was archived (set inactive) instead of deleted',
        archived: true,
        supplier,
      });
    }

    const oldValues = supplier.toJSON();
    await supplier.destroy({ transaction: t });
    await t.commit();
    await logAction(req.user.id, 'delete', 'Supplier', supplier.id, oldValues, null, req);
    return res.json({ message: 'Supplier deleted' });
  } catch (error) {
    await t.rollback();
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getStatement = async (req, res) => {
  try {
    const { from, to } = req.query;
    const supplier = await Supplier.findByPk(req.params.id);
    if (!supplier) return res.status(404).json({ message: 'Supplier not found' });
    const where = { supplier_id: supplier.id };
    if (from || to) { where.purchase_date = {}; if (from) where.purchase_date[Op.gte] = from; if (to) where.purchase_date[Op.lte] = to; }
    const purchases = await Purchase.findAll({ where, order: [['purchase_date', 'ASC']], include: [{ model: PurchaseItem, as: 'items' }] });
    const payments = await Payment.findAll({ where: { payable_type: 'supplier', payable_id: supplier.id }, order: [['date', 'ASC']] });
    res.json({ supplier, purchases, payments, balance: supplier.balance });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.makePayment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { amount, method = 'cash', reference, notes, bank_account_id } = req.body;
    const supplier = await Supplier.findByPk(req.params.id, { transaction: t });
    if (!supplier) { await t.rollback(); return res.status(404).json({ message: 'Supplier not found' }); }

    const due = Math.max(0, toNumber(supplier.balance));
    if (due <= 0) { await t.rollback(); return res.status(400).json({ message: 'No amount due' }); }

    const requestedAmount = toNumber(amount);
    if (requestedAmount <= 0) { await t.rollback(); return res.status(400).json({ message: 'Payment amount must be greater than zero' }); }

    const payAmount = Math.min(requestedAmount, due);

    if (method === 'bank') {
      const bankId = parseInt(bank_account_id, 10);
      if (!bankId) {
        await t.rollback();
        return res.status(400).json({ message: 'Please select a bank account' });
      }
      const bankAccount = await BankAccount.findByPk(bankId, { transaction: t });
      if (!bankAccount) {
        await t.rollback();
        return res.status(404).json({ message: 'Bank account not found' });
      }
      const bankBalance = toNumber(bankAccount.balance);
      if (bankBalance < payAmount) {
        await t.rollback();
        return res.status(400).json({
          message: `Insufficient amount in ${bankAccount.bank_name || bankAccount.name}. Available: ${bankBalance.toFixed(2)}, required: ${payAmount.toFixed(2)}`
        });
      }
    }

    supplier.balance = Math.max(0, due - payAmount);
    await supplier.save({ transaction: t });

    const payment = await Payment.create({ 
      payable_type: 'supplier', 
      payable_id: supplier.id, 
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
      description: `Payment to Supplier: ${supplier.name}`,
      reference,
      transactionType: 'out', // Supplier payment is money OUT
      category: 'purchases'
    }, { transaction: t });

    await t.commit();
    res.json({ message: 'Payment made', supplier, payment });
  } catch (error) {
    await t.rollback();
    if (error.message === 'Bank account not found') return res.status(404).json({ message: error.message });
    if (error.message && error.message.toLowerCase().includes('insufficient bank balance')) {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
