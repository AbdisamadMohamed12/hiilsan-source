const { Op } = require('sequelize');
const { Expense, ExpenseCategory, CashTransaction, sequelize } = require('../models');
const { logAction } = require('../utils/audit');
const { recordFinancialImpact } = require('../utils/finance');

// ============ EXPENSE CATEGORIES ============
exports.getCategories = async (req, res) => {
  try {
    const cats = await ExpenseCategory.findAll({ order: [['name', 'ASC']] });
    res.json({ data: cats });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.createCategory = async (req, res) => {
  try {
    const cat = await ExpenseCategory.create(req.body);
    res.status(201).json({ message: 'Category created', category: cat });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.updateCategory = async (req, res) => {
  try {
    const cat = await ExpenseCategory.findByPk(req.params.id);
    if (!cat) return res.status(404).json({ message: 'Category not found' });
    await cat.update(req.body);
    res.json({ message: 'Category updated', category: cat });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.deleteCategory = async (req, res) => {
  try {
    const cat = await ExpenseCategory.findByPk(req.params.id);
    if (!cat) return res.status(404).json({ message: 'Category not found' });
    const count = await Expense.count({ where: { expense_category_id: cat.id } });
    if (count > 0) return res.status(400).json({ message: 'Cannot delete category with expenses' });
    await cat.destroy();
    res.json({ message: 'Category deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ EXPENSES ============
exports.getAll = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, category_id, from, to, status } = req.query;
    const where = {};
    if (search) where.description = { [Op.like]: `%${search}%` };
    if (category_id) where.expense_category_id = category_id;
    if (status) where.status = status;
    if (from || to) { where.date = {}; if (from) where.date[Op.gte] = from; if (to) where.date[Op.lte] = to; }
    const { count, rows } = await Expense.findAndCountAll({
      where, include: [{ model: ExpenseCategory, as: 'category', attributes: ['id', 'name'] }],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['date', 'DESC']],
    });
    const totalAmount = await Expense.sum('amount', { where });
    res.json({ data: rows, total: count, totalAmount: totalAmount || 0, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.create = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { bank_account_id } = req.body;
    const payment_method = bank_account_id ? 'bank' : 'cash';
    const expense = await Expense.create({ ...req.body, payment_method, bank_account_id, user_id: req.user.id }, { transaction: t });

    // Record financial impact - expense is always money OUT
    await recordFinancialImpact({
      method: payment_method,
      amount: expense.amount,
      bank_account_id,
      description: `Expense: ${expense.description}`,
      reference: `EXP-${expense.id}`,
      transactionType: 'out',
      category: 'expense',
      date: expense.date
    }, { transaction: t });

    await t.commit();
    await logAction(req.user.id, 'create', 'Expense', expense.id, null, expense.toJSON(), req);
    const result = await Expense.findByPk(expense.id, { include: [{ model: ExpenseCategory, as: 'category' }] });
    res.status(201).json({ message: 'Expense created', expense: result });
  } catch (error) { await t.rollback(); res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.update = async (req, res) => {
  try {
    const expense = await Expense.findByPk(req.params.id);
    if (!expense) return res.status(404).json({ message: 'Expense not found' });
    const old = expense.toJSON();
    await expense.update(req.body);
    await logAction(req.user.id, 'update', 'Expense', expense.id, old, expense.toJSON(), req);
    res.json({ message: 'Expense updated', expense });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.remove = async (req, res) => {
  try {
    const expense = await Expense.findByPk(req.params.id);
    if (!expense) return res.status(404).json({ message: 'Expense not found' });
    await logAction(req.user.id, 'delete', 'Expense', expense.id, expense.toJSON(), null, req);
    await expense.destroy();
    res.json({ message: 'Expense deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};
