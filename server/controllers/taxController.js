const { Op } = require('sequelize');
const { Tax, Sale, Payment, Account, BankAccount, User, Setting, sequelize } = require('../models');
const { recordFinancialImpact } = require('../utils/finance');

const today = () => new Date().toISOString().split('T')[0];
const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const roundMoney = (value) => Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;
const ensureTaxSchema = async () => {
  await Tax.sync();
};

const ensureTaxPayableAccount = async (transaction) => {
  let account = await Account.findOne({ where: { code: '2010' }, transaction });
  if (!account) {
    account = await Account.create({
      code: '2010',
      name: 'Tax Payable',
      type: 'liability',
      balance: 0,
      is_system: true,
      status: true,
    }, { transaction });
  }
  return account;
};

const ensureTaxBankAccount = async (transaction) => {
  const setting = await Setting.findOne({ where: { key: 'tax_bank_account_id' }, transaction });
  if (setting?.value) {
    const configured = await BankAccount.findByPk(Number(setting.value), { transaction });
    if (configured) return configured;
  }

  let taxBank = await BankAccount.findOne({
    where: {
      [Op.or]: [{ name: 'Tax Account' }, { bank_name: 'Tax Account' }],
    },
    transaction,
  });

  if (!taxBank) {
    taxBank = await BankAccount.create({
      name: 'Tax Account',
      bank_name: 'Tax Account',
      account_number: `TAX-${Date.now().toString().slice(-6)}`,
      balance: 0,
      status: 'active',
    }, { transaction });
  }

  await Setting.upsert({ key: 'tax_bank_account_id', value: String(taxBank.id), group: 'tax' }, { transaction });
  return taxBank;
};

exports.ensureTaxAccount = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const taxBank = await ensureTaxBankAccount(t);
    await t.commit();
    res.json({ message: 'Tax account ready', account: taxBank });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Failed to ensure tax account', error: error.message });
  }
};

exports.getTaxes = async (req, res) => {
  try {
    await ensureTaxSchema();
    const { status } = req.query;
    const where = {};
    if (status) where.status = status;
    const rows = await Tax.findAll({ where, order: [['name', 'ASC']] });
    res.json({ data: rows });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.createTax = async (req, res) => {
  try {
    await ensureTaxSchema();
    const name = String(req.body.name || '').trim();
    const rate = Math.max(0, toNumber(req.body.rate));
    if (!name) return res.status(400).json({ message: 'Tax name is required' });
    if (rate < 0) return res.status(400).json({ message: 'Tax rate must be 0 or greater' });

    const tax = await Tax.create({
      name,
      rate,
      country: req.body.country || 'Somalia',
      region: req.body.region || null,
      status: req.body.status || 'active',
    });
    res.status(201).json({ message: 'Tax rule created', tax });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ message: 'Tax name already exists' });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateTax = async (req, res) => {
  try {
    await ensureTaxSchema();
    const tax = await Tax.findByPk(req.params.id);
    if (!tax) return res.status(404).json({ message: 'Tax rule not found' });

    const payload = {};
    if (req.body.name !== undefined) payload.name = String(req.body.name || '').trim();
    if (req.body.rate !== undefined) payload.rate = Math.max(0, toNumber(req.body.rate));
    if (req.body.country !== undefined) payload.country = String(req.body.country || '').trim() || 'Somalia';
    if (req.body.region !== undefined) payload.region = req.body.region ? String(req.body.region).trim() : null;
    if (req.body.status !== undefined) payload.status = req.body.status;

    if (payload.name !== undefined && !payload.name) {
      return res.status(400).json({ message: 'Tax name is required' });
    }

    await tax.update(payload);
    res.json({ message: 'Tax rule updated', tax });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ message: 'Tax name already exists' });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.deleteTax = async (req, res) => {
  try {
    await ensureTaxSchema();
    const tax = await Tax.findByPk(req.params.id);
    if (!tax) return res.status(404).json({ message: 'Tax rule not found' });
    await tax.update({ status: 'inactive' });
    res.json({ message: 'Tax rule deactivated' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getTaxReport = async (req, res) => {
  try {
    await ensureTaxSchema();
    const { from, to } = req.query;
    const salesWhere = { status: { [Op.ne]: 'returned' } };
    const paymentsWhere = { payable_type: 'tax' };

    if (from || to) {
      salesWhere.sale_date = {};
      paymentsWhere.date = {};
      if (from) {
        salesWhere.sale_date[Op.gte] = from;
        paymentsWhere.date[Op.gte] = from;
      }
      if (to) {
        salesWhere.sale_date[Op.lte] = to;
        paymentsWhere.date[Op.lte] = to;
      }
    }

    const collected = roundMoney(await Sale.sum('tax', { where: salesWhere }) || 0);
    const remitted = roundMoney(await Payment.sum('amount', { where: paymentsWhere }) || 0);
    const payableBalance = Math.max(0, roundMoney(collected - remitted));

    const paymentHistory = await Payment.findAll({
      where: paymentsWhere,
      include: [
        { model: BankAccount, as: 'bankAccount', attributes: ['id', 'name', 'bank_name'], required: false },
        { model: User, as: 'user', attributes: ['id', 'name'], required: false },
      ],
      order: [['date', 'DESC'], ['createdAt', 'DESC']],
      limit: 100,
    });

    const account = await ensureTaxPayableAccount();
    const taxBank = await ensureTaxBankAccount();
    res.json({
      summary: {
        collected,
        remitted,
        payable: payableBalance,
        ledger_balance: roundMoney(toNumber(account.balance)),
        tax_bank_account_id: taxBank?.id || null,
        tax_bank_account_name: taxBank?.bank_name || taxBank?.name || 'Tax Account',
      },
      payments: paymentHistory,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.recordTaxPayment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    await ensureTaxSchema();
    const amount = roundMoney(Math.max(0, toNumber(req.body.amount)));
    const method = req.body.method === 'bank' ? 'bank' : 'cash';
    const bankAccountId = method === 'bank' ? Number(req.body.bank_account_id || 0) : null;
    const reference = String(req.body.reference || '').trim() || `TAX-${Date.now().toString(36).toUpperCase()}`;
    const notes = req.body.notes ? String(req.body.notes).trim() : null;
    const date = req.body.date || today();

    if (amount <= 0) {
      await t.rollback();
      return res.status(400).json({ message: 'Payment amount must be greater than zero' });
    }
    if (method === 'bank' && !bankAccountId) {
      await t.rollback();
      return res.status(400).json({ message: 'Bank account is required for bank payment' });
    }

    const taxPayableAccount = await ensureTaxPayableAccount(t);
    const outstanding = Math.max(0, roundMoney(toNumber(taxPayableAccount.balance)));
    if (outstanding <= 0) {
      await t.rollback();
      return res.status(400).json({ message: 'No tax payable balance to remit' });
    }

    const payAmount = Math.min(amount, outstanding);

    await recordFinancialImpact({
      method,
      amount: payAmount,
      bank_account_id: bankAccountId || null,
      description: 'Tax remittance to government',
      reference,
      transactionType: 'out',
      category: 'tax',
      date,
      user_id: req.user.id,
    }, { transaction: t });

    await taxPayableAccount.update({
      balance: roundMoney(outstanding - payAmount),
    }, { transaction: t });

    const payment = await Payment.create({
      payable_type: 'tax',
      payable_id: 0,
      amount: payAmount,
      method,
      bank_account_id: bankAccountId || null,
      reference,
      date,
      notes,
      user_id: req.user.id,
    }, { transaction: t });

    await t.commit();
    res.status(201).json({
      message: 'Tax payment recorded',
      payment,
      applied_amount: payAmount,
      remaining_payable: roundMoney(Math.max(0, outstanding - payAmount)),
    });
  } catch (error) {
    await t.rollback();
    if (error.message && error.message.toLowerCase().includes('insufficient')) {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
