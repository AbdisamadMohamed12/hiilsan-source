const { Op } = require('sequelize');
const { Purchase, PurchaseItem, Product, Supplier, Payment, StockMovement, sequelize } = require('../models');
const { logAction } = require('../utils/audit');
const { recordFinancialImpact } = require('../utils/finance');

const today = () => new Date().toISOString().split('T')[0];
const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const roundMoney = (value) => Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;
const weightedAverageCost = ({ currentQty, currentAvgCost, incomingQty, incomingUnitCost }) => {
  const existingQty = Math.max(0, toNumber(currentQty));
  const existingCost = Math.max(0, toNumber(currentAvgCost));
  const addQty = Math.max(0, toNumber(incomingQty));
  const addCost = Math.max(0, toNumber(incomingUnitCost));
  const totalQty = existingQty + addQty;
  if (totalQty <= 0) return existingCost;
  const totalValue = (existingQty * existingCost) + (addQty * addCost);
  return roundMoney(totalValue / totalQty);
};

exports.getAll = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, supplier_id, status, payment_status, from, to } = req.query;
    const where = {};
    if (search) where.reference_no = { [Op.like]: `%${search}%` };
    if (supplier_id) where.supplier_id = supplier_id;
    if (status) where.status = status;
    if (payment_status) where.payment_status = payment_status;
    if (from || to) { where.purchase_date = {}; if (from) where.purchase_date[Op.gte] = from; if (to) where.purchase_date[Op.lte] = to; }
    const { count, rows } = await Purchase.findAndCountAll({
      where, include: [
        { model: Supplier, as: 'supplier', attributes: ['id', 'name'] },
        { model: PurchaseItem, as: 'items', include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'sku'] }] },
      ],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['created_at', 'DESC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.getOne = async (req, res) => {
  try {
    const purchase = await Purchase.findByPk(req.params.id, {
      include: [{ model: Supplier, as: 'supplier' }, { model: PurchaseItem, as: 'items', include: [{ model: Product, as: 'product' }] }],
    });
    if (!purchase) return res.status(404).json({ message: 'Purchase not found' });
    res.json(purchase);
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.create = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { supplier_id, items, discount = 0, tax = 0, paid = 0, payment_method = 'cash', bank_account_id, notes, status = 'received' } = req.body;
    if (!items || !items.length) {
      await t.rollback();
      return res.status(400).json({ message: 'At least one item required' });
    }

    let subtotal = 0;
    const purchaseItems = [];
    for (const item of items) {
      const product = await Product.findByPk(item.product_id, { transaction: t });
      if (!product) { await t.rollback(); return res.status(404).json({ message: `Product ${item.product_id} not found` }); }
      const itemQty = Math.trunc(toNumber(item.qty));
      if (itemQty <= 0) { await t.rollback(); return res.status(400).json({ message: `Invalid quantity for ${product.name}` }); }
      const unitPrice = roundMoney(item.price ?? product.purchase_price);
      const itemDiscount = roundMoney(item.discount || 0);
      const itemTax = roundMoney(item.tax || 0);
      const itemTotal = roundMoney(unitPrice * itemQty - itemDiscount + itemTax);
      subtotal += itemTotal;
      purchaseItems.push({ product_id: product.id, product_name: product.name, qty: itemQty, price: unitPrice, discount: itemDiscount, tax: itemTax, total: itemTotal });
    }

    const discountAmount = Math.max(0, roundMoney(discount));
    const taxAmount = Math.max(0, roundMoney(tax));
    const paidValue = Math.max(0, roundMoney(paid));
    const total = Math.max(0, roundMoney(subtotal - discountAmount + taxAmount));
    if (paidValue > total) { await t.rollback(); return res.status(400).json({ message: 'Paid amount cannot exceed purchase total' }); }
    const due = roundMoney(total - paidValue);
    const lastPurchase = await Purchase.findOne({ order: [['id', 'DESC']], transaction: t });
    const referenceNo = 'PO-' + String((lastPurchase?.id || 0) + 1).padStart(6, '0');

    const purchase = await Purchase.create({
      reference_no: referenceNo, supplier_id, user_id: req.user.id,
      subtotal: roundMoney(subtotal), discount: discountAmount, tax: taxAmount, total, paid: paidValue, due: Math.max(0, due),
      status, payment_status: due <= 0 ? 'paid' : paidValue > 0 ? 'partial' : 'unpaid',
      bank_account_id, notes, purchase_date: today(),
    }, { transaction: t });

    for (const item of purchaseItems) {
      await PurchaseItem.create({ ...item, purchase_id: purchase.id }, { transaction: t });
      if (status === 'received') {
        const product = await Product.findByPk(item.product_id, { transaction: t });
        const currentStock = toNumber(product.stock_qty);
        const currentAvgCost = toNumber(product.purchase_price);
        const newStock = currentStock + item.qty;
        const newAvgCost = weightedAverageCost({
          currentQty: currentStock,
          currentAvgCost,
          incomingQty: item.qty,
          incomingUnitCost: item.price,
        });
        await product.update({ stock_qty: newStock, purchase_price: newAvgCost }, { transaction: t });
        await StockMovement.create({
          product_id: item.product_id,
          type: 'purchase',
          qty_in: item.qty,
          qty_out: 0,
          balance: newStock,
          reference: referenceNo,
          user_id: req.user.id,
          notes: `Purchase ${referenceNo}`,
          date: today(),
        }, { transaction: t });
      }
    }

    if (paidValue > 0) {
      await Payment.create({ 
        payable_type: 'purchase', 
        payable_id: purchase.id, 
        amount: paidValue, 
        method: payment_method, 
        bank_account_id,
        reference: referenceNo, 
        date: today(), 
        user_id: req.user.id 
      }, { transaction: t });
      
      await recordFinancialImpact({
        method: payment_method,
        amount: paidValue,
        bank_account_id,
        description: `Purchase ${referenceNo}`,
        reference: referenceNo,
        transactionType: 'out',
        category: 'purchases'
      }, { transaction: t });
    }

    if (supplier_id && due > 0) {
      await Supplier.update({ balance: sequelize.literal(`balance + ${due}`) }, { where: { id: supplier_id }, transaction: t });
    }

    await t.commit();
    await logAction(req.user.id, 'create', 'Purchase', purchase.id, null, { reference_no: referenceNo, total }, req);
    const result = await Purchase.findByPk(purchase.id, { include: [{ model: Supplier, as: 'supplier' }, { model: PurchaseItem, as: 'items' }] });
    res.status(201).json({ message: 'Purchase created', purchase: result });
  } catch (error) { await t.rollback(); res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.receive = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const purchase = await Purchase.findByPk(req.params.id, {
      include: [{ model: PurchaseItem, as: 'items' }],
      transaction: t,
    });

    if (!purchase) {
      await t.rollback();
      return res.status(404).json({ message: 'Purchase not found' });
    }

    if (purchase.status === 'received') {
      await t.rollback();
      return res.status(400).json({ message: 'Purchase already received' });
    }

    if (purchase.status === 'returned') {
      await t.rollback();
      return res.status(400).json({ message: 'Returned purchase cannot be received' });
    }

    if (purchase.status !== 'pending') {
      await t.rollback();
      return res.status(400).json({ message: 'Only pending purchases can be marked as received' });
    }

    for (const item of purchase.items || []) {
      const product = await Product.findByPk(item.product_id, { transaction: t });
      if (!product) {
        await t.rollback();
        return res.status(404).json({ message: `Product ${item.product_id} not found` });
      }

      const itemQty = Math.trunc(toNumber(item.qty));
      if (itemQty <= 0) continue;

      const currentStock = toNumber(product.stock_qty);
      const currentAvgCost = toNumber(product.purchase_price);
      const newStock = currentStock + itemQty;
      const newAvgCost = weightedAverageCost({
        currentQty: currentStock,
        currentAvgCost,
        incomingQty: itemQty,
        incomingUnitCost: item.price,
      });

      await product.update({ stock_qty: newStock, purchase_price: newAvgCost }, { transaction: t });
      await StockMovement.create({
        product_id: item.product_id,
        type: 'purchase',
        qty_in: itemQty,
        qty_out: 0,
        balance: newStock,
        reference: purchase.reference_no,
        user_id: req.user.id,
        notes: `Pending purchase received ${purchase.reference_no}`,
        date: today(),
      }, { transaction: t });
    }

    await purchase.update({ status: 'received' }, { transaction: t });

    await t.commit();
    await logAction(req.user.id, 'receive', 'Purchase', purchase.id, { status: 'pending' }, { status: 'received' }, req);

    const result = await Purchase.findByPk(purchase.id, {
      include: [{ model: Supplier, as: 'supplier' }, { model: PurchaseItem, as: 'items' }],
    });

    res.json({ message: 'Purchase marked as received and stock updated', purchase: result });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.cancel = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const purchase = await Purchase.findByPk(req.params.id, { transaction: t });
    if (!purchase) {
      await t.rollback();
      return res.status(404).json({ message: 'Purchase not found' });
    }

    if (purchase.status === 'cancelled') {
      await t.rollback();
      return res.status(400).json({ message: 'Purchase already cancelled' });
    }

    if (purchase.status === 'returned') {
      await t.rollback();
      return res.status(400).json({ message: 'Returned purchase cannot be cancelled' });
    }

    if (purchase.status !== 'pending') {
      await t.rollback();
      return res.status(400).json({ message: 'Only pending purchases can be cancelled' });
    }

    const purchasePayments = await Payment.findAll({
      where: { payable_type: 'purchase', payable_id: purchase.id },
      transaction: t,
    });

    for (const payment of purchasePayments) {
      const amount = toNumber(payment.amount);
      if (amount <= 0) continue;
      await recordFinancialImpact({
        method: payment.method || purchase.payment_method || 'cash',
        amount,
        bank_account_id: payment.bank_account_id || purchase.bank_account_id || null,
        description: `Cancellation reversal for ${purchase.reference_no}`,
        reference: `CANCEL-${purchase.reference_no}`,
        transactionType: 'in',
        category: 'purchases',
      }, { transaction: t });
    }

    await Payment.destroy({
      where: { payable_type: 'purchase', payable_id: purchase.id },
      transaction: t,
    });

    const dueToReverse = Math.max(0, roundMoney(toNumber(purchase.due)));
    if (purchase.supplier_id && dueToReverse > 0) {
      await Supplier.update(
        { balance: sequelize.literal(`MAX(balance - ${dueToReverse}, 0)`) },
        { where: { id: purchase.supplier_id }, transaction: t }
      );
    }

    await purchase.update({
      status: 'cancelled',
      paid: 0,
      due: 0,
      // Purchase.payment_status enum: paid|partial|unpaid
      payment_status: 'unpaid',
    }, { transaction: t });

    await t.commit();
    await logAction(req.user.id, 'cancel', 'Purchase', purchase.id, null, { status: 'cancelled' }, req);

    const result = await Purchase.findByPk(purchase.id, {
      include: [{ model: Supplier, as: 'supplier' }, { model: PurchaseItem, as: 'items' }],
    });
    res.json({ message: 'Purchase cancelled successfully', purchase: result });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.returnPurchase = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const purchase = await Purchase.findByPk(req.params.id, { include: [{ model: PurchaseItem, as: 'items' }], transaction: t });
    if (!purchase) { await t.rollback(); return res.status(404).json({ message: 'Purchase not found' }); }
    if (purchase.status === 'returned') { await t.rollback(); return res.status(400).json({ message: 'Purchase already returned' }); }

    const requestedItems = Array.isArray(req.body.items) && req.body.items.length
      ? req.body.items
      : purchase.items.map(item => ({ purchase_item_id: item.id, product_id: item.product_id, qty: item.qty }));

    let returnTotal = 0;
    for (const requestItem of requestedItems) {
      const purchaseItem = purchase.items.find(item =>
        Number(item.id) === Number(requestItem.purchase_item_id || requestItem.id) ||
        Number(item.product_id) === Number(requestItem.product_id)
      );
      if (!purchaseItem) { await t.rollback(); return res.status(400).json({ message: 'Return item does not belong to this purchase' }); }
      const returnQty = Math.trunc(toNumber(requestItem.qty || requestItem.returnQty));
      if (returnQty <= 0) { await t.rollback(); return res.status(400).json({ message: 'Return quantity must be greater than zero' }); }
      if (returnQty > toNumber(purchaseItem.qty)) { await t.rollback(); return res.status(400).json({ message: `Cannot return more than purchased quantity for ${purchaseItem.product_name}` }); }

      const product = await Product.findByPk(purchaseItem.product_id, { transaction: t });
      if (!product) { await t.rollback(); return res.status(404).json({ message: `Product ${purchaseItem.product_id} not found` }); }
      if (toNumber(product.stock_qty) < returnQty) { await t.rollback(); return res.status(400).json({ message: `Insufficient stock to return ${purchaseItem.product_name}. Available: ${product.stock_qty}` }); }
      const oldStock = toNumber(product.stock_qty);
      const oldAvgCost = toNumber(product.purchase_price);
      const returnUnitCost = toNumber(purchaseItem.price);
      const newStock = oldStock - returnQty;
      let newAvgCost = oldAvgCost;
      if (newStock <= 0) {
        newAvgCost = 0;
      } else {
        const remainingValue = (oldStock * oldAvgCost) - (returnQty * returnUnitCost);
        newAvgCost = roundMoney(Math.max(0, remainingValue) / newStock);
      }
      await product.update({ stock_qty: newStock, purchase_price: newAvgCost }, { transaction: t });
      await StockMovement.create({
        product_id: purchaseItem.product_id,
        type: 'purchase_return',
        qty_in: 0,
        qty_out: returnQty,
        balance: newStock,
        reference: purchase.reference_no,
        user_id: req.user.id,
        notes: `Purchase return ${purchase.reference_no}`,
        date: today(),
      }, { transaction: t });

      const lineTotal = toNumber(purchaseItem.total);
      const lineQty = toNumber(purchaseItem.qty);
      const lineReduction = roundMoney((lineTotal / lineQty) * returnQty);
      returnTotal += lineReduction;
      await purchaseItem.update({
        qty: lineQty - returnQty,
        total: Math.max(0, roundMoney(lineTotal - lineReduction)),
      }, { transaction: t });
    }

    const oldDue = toNumber(purchase.due);
    const oldPaid = toNumber(purchase.paid);
    const newTotal = Math.max(0, roundMoney(toNumber(purchase.total) - returnTotal));
    const newPaid = Math.min(oldPaid, newTotal);
    const newDue = Math.max(0, roundMoney(newTotal - newPaid));
    const apReduction = Math.max(0, roundMoney(oldDue - newDue));
    if (purchase.supplier_id && apReduction > 0) {
      await Supplier.update({ balance: sequelize.literal(`MAX(balance - ${apReduction}, 0)`) }, { where: { id: purchase.supplier_id }, transaction: t });
    }

    const remainingItems = await PurchaseItem.findAll({ where: { purchase_id: purchase.id }, transaction: t });
    const remainingQty = remainingItems.reduce((sum, item) => sum + toNumber(item.qty), 0);
    await purchase.update({
      subtotal: Math.max(0, roundMoney(toNumber(purchase.subtotal) - returnTotal)),
      total: newTotal,
      paid: newPaid,
      due: newDue,
      payment_status: newDue <= 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid',
      status: remainingQty <= 0 ? 'returned' : purchase.status,
    }, { transaction: t });

    await t.commit();
    const result = await Purchase.findByPk(purchase.id, { include: [{ model: Supplier, as: 'supplier' }, { model: PurchaseItem, as: 'items' }] });
    res.json({ message: 'Purchase return processed', purchase: result, return_total: roundMoney(returnTotal) });
  } catch (error) { await t.rollback(); res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.addPayment = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { amount, method = 'cash', reference, notes, bank_account_id } = req.body;
    const purchase = await Purchase.findByPk(req.params.id, { transaction: t });
    if (!purchase) { await t.rollback(); return res.status(404).json({ message: 'Purchase not found' }); }
    if (purchase.due <= 0) { await t.rollback(); return res.status(400).json({ message: 'No amount due' }); }
    const requestedAmount = toNumber(amount);
    if (requestedAmount <= 0) { await t.rollback(); return res.status(400).json({ message: 'Payment amount must be greater than zero' }); }
    const payAmount = Math.min(requestedAmount, toNumber(purchase.due));
    purchase.paid = roundMoney(toNumber(purchase.paid) + payAmount);
    purchase.due = Math.max(0, roundMoney(toNumber(purchase.total) - toNumber(purchase.paid)));
    purchase.payment_status = purchase.due <= 0 ? 'paid' : purchase.paid > 0 ? 'partial' : 'unpaid';
    await purchase.save({ transaction: t });

    await Payment.create({ 
      payable_type: 'purchase', 
      payable_id: purchase.id, 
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
      description: `Payment for Purchase ${purchase.reference_no}`,
      reference: reference || purchase.reference_no,
      transactionType: 'out',
      category: 'purchases'
    }, { transaction: t });

    if (purchase.supplier_id) {
      await Supplier.update({ balance: sequelize.literal(`MAX(balance - ${payAmount}, 0)`) }, { where: { id: purchase.supplier_id }, transaction: t });
    }
    await t.commit();
    res.json({ message: 'Payment recorded', purchase });
  } catch (error) { await t.rollback(); res.status(500).json({ message: 'Server error', error: error.message }); }
};
