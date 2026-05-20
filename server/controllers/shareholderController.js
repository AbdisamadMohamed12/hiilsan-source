const { Shareholder, ShareholderTransaction, User, BankTransaction, sequelize } = require('../models');
const { Op } = require('sequelize');
const { recordFinancialImpact } = require('../utils/finance');

const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const today = () => new Date().toISOString().split('T')[0];

// ============ SHAREHOLDERS ============
exports.getAll = async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const where = {};
    if (search) where.name = { [Op.like]: `%${search}%` };
    const { count, rows } = await Shareholder.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit),
      include: [{ model: ShareholderTransaction, as: 'transactions' }],
      order: [['name', 'ASC']],
    });
    res.json({ data: rows, total: count, pages: Math.ceil(count / limit), page: parseInt(page) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.getOne = async (req, res) => {
  try {
    const sh = await Shareholder.findByPk(req.params.id, {
      include: [{ model: ShareholderTransaction, as: 'transactions', order: [['date', 'DESC']] }],
    });
    if (!sh) return res.status(404).json({ message: 'Shareholder not found' });
    res.json(sh);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.create = async (req, res) => {
  try {
    const sh = await Shareholder.create(req.body);
    res.status(201).json(sh);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.update = async (req, res) => {
  try {
    const sh = await Shareholder.findByPk(req.params.id);
    if (!sh) return res.status(404).json({ message: 'Not found' });
    await sh.update(req.body);
    res.json(sh);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.remove = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const shareholder = await Shareholder.findByPk(req.params.id, { transaction: t });
    if (!shareholder) {
      await t.rollback();
      return res.status(404).json({ message: 'Shareholder not found' });
    }

    await ShareholderTransaction.destroy({ where: { shareholder_id: shareholder.id }, transaction: t });
    await shareholder.destroy({ transaction: t });

    await t.commit();
    res.json({ message: 'Deleted' });
  } catch (e) {
    await t.rollback();
    res.status(400).json({ message: e.message });
  }
};

// ============ INVESTMENTS ============
exports.addInvestment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { shareholder_id, amount, method = 'cash', bank_account_id, description, date, reference } = req.body;
    const sh = await Shareholder.findByPk(shareholder_id, { transaction: t });
    if (!sh) { await t.rollback(); return res.status(404).json({ message: 'Shareholder not found' }); }

    const amountValue = toNumber(amount);
    if (amountValue <= 0) { await t.rollback(); return res.status(400).json({ message: 'Investment amount must be greater than zero' }); }

    if (method === 'bank' && !bank_account_id) {
      await t.rollback();
      return res.status(400).json({ message: 'Bank account is required for bank payments' });
    }

    const txn = await ShareholderTransaction.create({
      shareholder_id, type: 'investment', amount: amountValue, method,
      description, date: date || today(), user_id: req.user.id, reference,
    }, { transaction: t });

    await recordFinancialImpact({
      method,
      amount: amountValue,
      bank_account_id: method === 'bank' ? bank_account_id : null,
      description: description || `Investment from shareholder: ${sh.name}`,
      reference: reference || `SH-INV-${txn.id}`,
      transactionType: 'in',
      category: 'shareholder_investment',
      date: date || today(),
    }, { transaction: t });

    await sh.update({ total_invested: toNumber(sh.total_invested) + amountValue }, { transaction: t });
    await t.commit();
    res.status(201).json(txn);
  } catch (e) {
    await t.rollback();
    res.status(400).json({ message: e.message });
  }
};

// ============ WITHDRAWALS ============
exports.addWithdrawal = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { shareholder_id, amount, method = 'cash', bank_account_id, description, date, reference } = req.body;
    const sh = await Shareholder.findByPk(shareholder_id, { transaction: t });
    if (!sh) { await t.rollback(); return res.status(404).json({ message: 'Shareholder not found' }); }

    const amountValue = toNumber(amount);
    if (amountValue <= 0) { await t.rollback(); return res.status(400).json({ message: 'Withdrawal amount must be greater than zero' }); }

    const available = Math.max(0, toNumber(sh.total_invested) - toNumber(sh.total_withdrawn));
    if (amountValue > available) { await t.rollback(); return res.status(400).json({ message: 'Withdrawal cannot exceed shareholder available balance' }); }

    if (method === 'bank' && !bank_account_id) {
      await t.rollback();
      return res.status(400).json({ message: 'Bank account is required for bank payments' });
    }

    const txn = await ShareholderTransaction.create({
      shareholder_id, type: 'withdrawal', amount: amountValue, method,
      description, date: date || today(), user_id: req.user.id, reference,
    }, { transaction: t });

    await recordFinancialImpact({
      method,
      amount: amountValue,
      bank_account_id: method === 'bank' ? bank_account_id : null,
      description: description || `Withdrawal to shareholder: ${sh.name}`,
      reference: reference || `SH-WDR-${txn.id}`,
      transactionType: 'out',
      category: 'shareholder_withdrawal',
      date: date || today(),
    }, { transaction: t });

    await sh.update({ total_withdrawn: toNumber(sh.total_withdrawn) + amountValue }, { transaction: t });
    await t.commit();
    res.status(201).json(txn);
  } catch (e) {
    await t.rollback();
    res.status(400).json({ message: e.message });
  }
};

// ============ TRANSACTIONS ============
exports.getTransactions = async (req, res) => {
  try {
    const { shareholder_id, type, start, end } = req.query;
    const where = {};
    if (shareholder_id) where.shareholder_id = shareholder_id;
    if (type) where.type = type;
    if (start && end) where.date = { [Op.between]: [start, end] };

    const txns = await ShareholderTransaction.findAll({
      where,
      include: [{ model: Shareholder, as: 'shareholder', attributes: ['id', 'name'] }],
      order: [['date', 'DESC']],
    });
    res.json(txns);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.deleteTransaction = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const txn = await ShareholderTransaction.findByPk(req.params.id, { transaction: t });
    if (!txn) {
      await t.rollback();
      return res.status(404).json({ message: 'Transaction not found' });
    }

    const shareholder = await Shareholder.findByPk(txn.shareholder_id, { transaction: t });
    if (!shareholder) {
      await t.rollback();
      return res.status(404).json({ message: 'Shareholder not found' });
    }

    const amountValue = Math.max(0, toNumber(txn.amount));
    if (txn.type === 'investment') {
      await shareholder.update({
        total_invested: Math.max(0, toNumber(shareholder.total_invested) - amountValue),
      }, { transaction: t });
    } else {
      await shareholder.update({
        total_withdrawn: Math.max(0, toNumber(shareholder.total_withdrawn) - amountValue),
      }, { transaction: t });
    }

    const generatedRef = txn.type === 'investment' ? `SH-INV-${txn.id}` : `SH-WDR-${txn.id}`;
    const sourceRef = txn.reference || generatedRef;
    const bankTx = await BankTransaction.findOne({ where: { reference: sourceRef }, order: [['id', 'DESC']], transaction: t });

    const reversalType = txn.type === 'investment' ? 'out' : 'in';
    const reversalMethod = bankTx ? 'bank' : (txn.method || 'cash');
    const reversalBankAccountId = bankTx ? bankTx.bank_account_id : null;

    await recordFinancialImpact({
      method: reversalMethod,
      amount: amountValue,
      bank_account_id: reversalBankAccountId,
      description: `Reversal of ${txn.type} transaction #${txn.id}`,
      reference: `REV-${sourceRef}`,
      transactionType: reversalType,
      category: 'shareholder_adjustment',
      date: today(),
    }, { transaction: t });

    await txn.destroy({ transaction: t });
    await t.commit();
    res.json({ message: 'Transaction deleted and balances reversed' });
  } catch (e) {
    await t.rollback();
    res.status(400).json({ message: e.message });
  }
};
