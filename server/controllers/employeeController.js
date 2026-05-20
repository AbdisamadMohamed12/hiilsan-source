const { Op } = require('sequelize');
const {
  Employee,
  EmployeePayment,
  BankAccount,
  Expense,
  ExpenseCategory,
  sequelize,
} = require('../models');
const { recordFinancialImpact } = require('../utils/finance');
const { logAction } = require('../utils/audit');

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const upsertLinkedExpense = async ({
  existingExpenseId,
  categoryId,
  amount,
  description,
  date,
  method,
  bank_account_id,
  user_id,
  transaction,
}) => {
  if (existingExpenseId) {
    const expense = await Expense.findByPk(existingExpenseId, { transaction });
    if (expense) {
      await expense.update({
        expense_category_id: categoryId,
        amount,
        description,
        date,
        payment_method: method,
        bank_account_id: bank_account_id || null,
        status: 'approved',
      }, { transaction });
      return expense.id;
    }
  }

  const expense = await Expense.create({
    expense_category_id: categoryId,
    amount,
    description,
    date,
    user_id,
    payment_method: method,
    bank_account_id: bank_account_id || null,
    status: 'approved',
  }, { transaction });
  return expense.id;
};

// ============ EMPLOYEES ============
exports.getEmployees = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status } = req.query;
    const where = {};

    if (search) {
      where[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { phone: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { position: { [Op.like]: `%${search}%` } },
      ];
    }
    if (status) where.status = status;

    const { count, rows } = await Employee.findAndCountAll({
      where,
      order: [['name', 'ASC']],
      limit: parseInt(limit, 10),
      offset: (parseInt(page, 10) - 1) * parseInt(limit, 10),
    });

    res.json({
      data: rows,
      total: count,
      page: parseInt(page, 10),
      pages: Math.ceil(count / parseInt(limit, 10)),
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.createEmployee = async (req, res) => {
  try {
    const { name, email, phone, position, monthly_salary, status } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Employee name is required' });
    }

    const employee = await Employee.create({
      name: String(name).trim(),
      email: email || null,
      phone: phone || null,
      position: position || null,
      monthly_salary: toNumber(monthly_salary),
      status: status || 'active',
    });

    await logAction(req.user.id, 'create', 'Employee', employee.id, null, employee.toJSON(), req);
    res.status(201).json({ message: 'Employee created', employee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateEmployee = async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id);
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    const oldValues = employee.toJSON();
    const { name, email, phone, position, monthly_salary, status } = req.body;

    await employee.update({
      name: name !== undefined ? String(name).trim() : employee.name,
      email: email !== undefined ? email : employee.email,
      phone: phone !== undefined ? phone : employee.phone,
      position: position !== undefined ? position : employee.position,
      monthly_salary: monthly_salary !== undefined ? toNumber(monthly_salary) : employee.monthly_salary,
      status: status !== undefined ? status : employee.status,
    });

    await logAction(req.user.id, 'update', 'Employee', employee.id, oldValues, employee.toJSON(), req);
    res.json({ message: 'Employee updated', employee });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.deleteEmployee = async (req, res) => {
  try {
    const employee = await Employee.findByPk(req.params.id);
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    const linkedPayments = await EmployeePayment.count({ where: { employee_id: employee.id } });
    if (linkedPayments > 0) {
      return res.status(400).json({ message: 'Cannot delete employee with payment history' });
    }

    await logAction(req.user.id, 'delete', 'Employee', employee.id, employee.toJSON(), null, req);
    await employee.destroy();
    res.json({ message: 'Employee deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// ============ EMPLOYEE PAYMENTS ============
exports.getEmployeePayments = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, employee_id, from, to } = req.query;
    const where = {};
    if (employee_id) where.employee_id = employee_id;
    if (from || to) {
      where.payment_date = {};
      if (from) where.payment_date[Op.gte] = from;
      if (to) where.payment_date[Op.lte] = to;
    }

    const include = [
      {
        model: Employee,
        as: 'employee',
        attributes: ['id', 'name', 'position'],
        where: search ? { name: { [Op.like]: `%${search}%` } } : undefined,
      },
      { model: BankAccount, as: 'bankAccount', attributes: ['id', 'name', 'bank_name'] },
    ];

    const { count, rows } = await EmployeePayment.findAndCountAll({
      where,
      include,
      order: [['payment_date', 'DESC'], ['id', 'DESC']],
      limit: parseInt(limit, 10),
      offset: (parseInt(page, 10) - 1) * parseInt(limit, 10),
    });

    const totalPaid = await EmployeePayment.sum('amount', { where });

    res.json({
      data: rows,
      total: count,
      totalPaid: totalPaid || 0,
      page: parseInt(page, 10),
      pages: Math.ceil(count / parseInt(limit, 10)),
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.createEmployeePayment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const {
      employee_id,
      amount,
      payment_date,
      salary_month,
      bank_account_id,
      reference,
      notes,
    } = req.body;

    if (!employee_id) {
      await t.rollback();
      return res.status(400).json({ message: 'Employee is required' });
    }

    const payAmount = toNumber(amount);
    if (payAmount <= 0) {
      await t.rollback();
      return res.status(400).json({ message: 'Payment amount must be greater than zero' });
    }

    const employee = await Employee.findByPk(employee_id, { transaction: t });
    if (!employee) {
      await t.rollback();
      return res.status(404).json({ message: 'Employee not found' });
    }
    if (employee.status !== 'active') {
      await t.rollback();
      return res.status(400).json({ message: 'Inactive employee cannot receive payments' });
    }

    const method = bank_account_id ? 'bank' : 'cash';
    const date = payment_date || new Date().toISOString().split('T')[0];

    const payment = await EmployeePayment.create({
      employee_id: employee.id,
      amount: payAmount,
      payment_date: date,
      salary_month: salary_month || date.slice(0, 7),
      method,
      bank_account_id: bank_account_id || null,
      reference: reference || null,
      notes: notes || null,
      user_id: req.user.id,
    }, { transaction: t });

    await Employee.update(
      { total_paid: sequelize.literal(`total_paid + ${payAmount}`) },
      { where: { id: employee.id }, transaction: t },
    );

    const [salaryCategory] = await ExpenseCategory.findOrCreate({
      where: { name: 'Salary' },
      defaults: { name: 'Salary', description: 'Employee salary and wages' },
      transaction: t,
    });

    const expenseId = await upsertLinkedExpense({
      existingExpenseId: null,
      categoryId: salaryCategory.id,
      amount: payAmount,
      description: `Salary payment - ${employee.name}${salary_month ? ` (${salary_month})` : ''}`,
      date,
      method,
      bank_account_id,
      user_id: req.user.id,
      transaction: t,
    });

    await payment.update({ expense_id: expenseId }, { transaction: t });

    await recordFinancialImpact({
      method,
      amount: payAmount,
      bank_account_id: bank_account_id || null,
      description: `Employee payment: ${employee.name}`,
      reference: reference || `EMP-PAY-${payment.id}`,
      transactionType: 'out',
      category: 'salary',
      date,
    }, { transaction: t });

    await t.commit();
    await logAction(req.user.id, 'create', 'EmployeePayment', payment.id, null, payment.toJSON(), req);

    const result = await EmployeePayment.findByPk(payment.id, {
      include: [
        { model: Employee, as: 'employee', attributes: ['id', 'name', 'position'] },
        { model: BankAccount, as: 'bankAccount', attributes: ['id', 'name', 'bank_name'] },
      ],
    });

    res.status(201).json({ message: 'Employee payment recorded', payment: result });
  } catch (error) {
    await t.rollback();
    if (error.message?.toLowerCase().includes('insufficient bank balance')) {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateEmployeePayment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const payment = await EmployeePayment.findByPk(req.params.id, { transaction: t });
    if (!payment) {
      await t.rollback();
      return res.status(404).json({ message: 'Employee payment not found' });
    }

    const oldAmount = toNumber(payment.amount);
    const oldEmployeeId = payment.employee_id;
    const oldMethod = payment.method;
    const oldBankId = payment.bank_account_id;
    const oldDate = payment.payment_date;
    const oldRef = payment.reference;

    const nextEmployeeId = req.body.employee_id ? Number(req.body.employee_id) : oldEmployeeId;
    const nextAmount = req.body.amount !== undefined ? toNumber(req.body.amount) : oldAmount;
    const nextDate = req.body.payment_date || oldDate;
    const nextSalaryMonth = req.body.salary_month || payment.salary_month || String(nextDate).slice(0, 7);
    const nextReference = req.body.reference !== undefined ? req.body.reference : oldRef;
    const nextNotes = req.body.notes !== undefined ? req.body.notes : payment.notes;
    const nextBankId = req.body.bank_account_id || null;
    const nextMethod = nextBankId ? 'bank' : 'cash';

    if (nextAmount <= 0) {
      await t.rollback();
      return res.status(400).json({ message: 'Payment amount must be greater than zero' });
    }

    const nextEmployee = await Employee.findByPk(nextEmployeeId, { transaction: t });
    if (!nextEmployee) {
      await t.rollback();
      return res.status(404).json({ message: 'Employee not found' });
    }
    if (nextEmployee.status !== 'active') {
      await t.rollback();
      return res.status(400).json({ message: 'Inactive employee cannot receive payments' });
    }

    // Reverse previous money out
    await recordFinancialImpact({
      method: oldMethod,
      amount: oldAmount,
      bank_account_id: oldBankId,
      description: `Employee payment reversal: ${nextEmployee.name}`,
      reference: `REV-${payment.id}`,
      transactionType: 'in',
      category: 'salary',
      date: oldDate,
    }, { transaction: t });

    // Apply new money out
    await recordFinancialImpact({
      method: nextMethod,
      amount: nextAmount,
      bank_account_id: nextBankId,
      description: `Employee payment: ${nextEmployee.name}`,
      reference: nextReference || `EMP-PAY-${payment.id}`,
      transactionType: 'out',
      category: 'salary',
      date: nextDate,
    }, { transaction: t });

    if (oldEmployeeId === nextEmployeeId) {
      await Employee.update(
        { total_paid: sequelize.literal(`total_paid - ${oldAmount} + ${nextAmount}`) },
        { where: { id: nextEmployeeId }, transaction: t },
      );
    } else {
      await Employee.update(
        { total_paid: sequelize.literal(`total_paid - ${oldAmount}`) },
        { where: { id: oldEmployeeId }, transaction: t },
      );
      await Employee.update(
        { total_paid: sequelize.literal(`total_paid + ${nextAmount}`) },
        { where: { id: nextEmployeeId }, transaction: t },
      );
    }

    const [salaryCategory] = await ExpenseCategory.findOrCreate({
      where: { name: 'Salary' },
      defaults: { name: 'Salary', description: 'Employee salary and wages' },
      transaction: t,
    });

    const expenseId = await upsertLinkedExpense({
      existingExpenseId: payment.expense_id,
      categoryId: salaryCategory.id,
      amount: nextAmount,
      description: `Salary payment - ${nextEmployee.name}${nextSalaryMonth ? ` (${nextSalaryMonth})` : ''}`,
      date: nextDate,
      method: nextMethod,
      bank_account_id: nextBankId,
      user_id: req.user.id,
      transaction: t,
    });

    const oldValues = payment.toJSON();
    await payment.update({
      employee_id: nextEmployeeId,
      amount: nextAmount,
      payment_date: nextDate,
      salary_month: nextSalaryMonth,
      method: nextMethod,
      bank_account_id: nextBankId,
      reference: nextReference || null,
      notes: nextNotes || null,
      expense_id: expenseId,
    }, { transaction: t });

    await t.commit();
    await logAction(req.user.id, 'update', 'EmployeePayment', payment.id, oldValues, payment.toJSON(), req);

    const result = await EmployeePayment.findByPk(payment.id, {
      include: [
        { model: Employee, as: 'employee', attributes: ['id', 'name', 'position'] },
        { model: BankAccount, as: 'bankAccount', attributes: ['id', 'name', 'bank_name'] },
      ],
    });
    return res.json({ message: 'Employee payment updated', payment: result });
  } catch (error) {
    await t.rollback();
    if (error.message?.toLowerCase().includes('insufficient bank balance')) {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.deleteEmployeePayment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const payment = await EmployeePayment.findByPk(req.params.id, { transaction: t });
    if (!payment) {
      await t.rollback();
      return res.status(404).json({ message: 'Employee payment not found' });
    }

    // Reverse previous outflow
    await recordFinancialImpact({
      method: payment.method,
      amount: payment.amount,
      bank_account_id: payment.bank_account_id,
      description: `Employee payment delete reversal`,
      reference: `DEL-EMP-PAY-${payment.id}`,
      transactionType: 'in',
      category: 'salary',
      date: payment.payment_date,
    }, { transaction: t });

    await Employee.update(
      { total_paid: sequelize.literal(`total_paid - ${toNumber(payment.amount)}`) },
      { where: { id: payment.employee_id }, transaction: t },
    );

    if (payment.expense_id) {
      await Expense.destroy({ where: { id: payment.expense_id }, transaction: t });
    }

    const oldValues = payment.toJSON();
    await payment.destroy({ transaction: t });
    await t.commit();
    await logAction(req.user.id, 'delete', 'EmployeePayment', payment.id, oldValues, null, req);
    return res.json({ message: 'Employee payment deleted' });
  } catch (error) {
    await t.rollback();
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};
