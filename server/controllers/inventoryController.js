const { Unit, UnitConversion, StockMovement, StockCount, StockCountItem, Transfer, TransferItem, Product, Branch, User, sequelize } = require('../models');
const { Op } = require('sequelize');

const today = () => new Date().toISOString().split('T')[0];
const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

// ============ UNITS ============
exports.getUnits = async (req, res) => {
  try {
    const units = await Unit.findAll({ order: [['name', 'ASC']] });
    res.json(units);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createUnit = async (req, res) => {
  try {
    const unit = await Unit.create(req.body);
    res.status(201).json(unit);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.updateUnit = async (req, res) => {
  try {
    const unit = await Unit.findByPk(req.params.id);
    if (!unit) return res.status(404).json({ message: 'Unit not found' });
    await unit.update(req.body);
    res.json(unit);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.deleteUnit = async (req, res) => {
  try {
    await Unit.destroy({ where: { id: req.params.id } });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(400).json({ message: e.message }); }
};

// ============ UNIT CONVERSIONS ============
exports.getConversions = async (req, res) => {
  try {
    const conversions = await UnitConversion.findAll({ include: [{ model: Unit, as: 'fromUnit' }, { model: Unit, as: 'toUnit' }] });
    res.json(conversions);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createConversion = async (req, res) => {
  try {
    const conv = await UnitConversion.create(req.body);
    res.status(201).json(conv);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.deleteConversion = async (req, res) => {
  try {
    await UnitConversion.destroy({ where: { id: req.params.id } });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(400).json({ message: e.message }); }
};

// ============ STOCK IN / OUT / ADJUSTMENTS ============
exports.createStockMovement = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { product_id, type, qty_in, qty_out, reference, notes, date } = req.body;
    const product = await Product.findByPk(product_id, { transaction: t });
    if (!product) { await t.rollback(); return res.status(404).json({ message: 'Product not found' }); }

    const qtyIn = Math.max(0, Math.trunc(toNumber(qty_in)));
    const qtyOut = Math.max(0, Math.trunc(toNumber(qty_out)));
    if (qtyIn <= 0 && qtyOut <= 0) { await t.rollback(); return res.status(400).json({ message: 'Quantity must be greater than zero' }); }
    if (qtyIn > 0 && qtyOut > 0) { await t.rollback(); return res.status(400).json({ message: 'Use either stock in or stock out, not both' }); }
    const newQty = toNumber(product.stock_qty) + qtyIn - qtyOut;
    if (newQty < 0) { await t.rollback(); return res.status(400).json({ message: `Insufficient stock for ${product.name}. Available: ${product.stock_qty}` }); }
    
    const movement = await StockMovement.create({
      product_id, type,
      qty_in: qtyIn,
      qty_out: qtyOut,
      balance: newQty,
      reference, notes, date: date || today(),
      user_id: req.user.id,
    }, { transaction: t });

    await product.update({ stock_qty: newQty }, { transaction: t });
    await t.commit();
    res.status(201).json(movement);
  } catch (e) { await t.rollback(); res.status(400).json({ message: e.message }); }
};

exports.getMovements = async (req, res) => {
  try {
    const { page = 1, limit = 20, product_id, type, start, end } = req.query;
    const where = {};
    if (product_id) where.product_id = product_id;
    if (type) where.type = type;
    if (start && end) where.date = { [Op.between]: [start, end] };

    const { count, rows } = await StockMovement.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit),
      include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'sku'] }, { model: User, as: 'user', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
    });
    res.json({ data: rows, total: count, pages: Math.ceil(count / limit), page: parseInt(page) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

// ============ LOW STOCK ============
exports.getLowStock = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const offset = (pageNum - 1) * limitNum;
    const products = await Product.findAll({ where: { status: 'active' }, order: [['stock_qty', 'ASC']] });
    const lowItems = products.filter(p => toNumber(p.stock_qty) <= toNumber(p.reorder_level));
    res.json({
      data: lowItems.slice(offset, offset + limitNum),
      total: lowItems.length,
      pages: Math.ceil(lowItems.length / limitNum),
      page: pageNum,
    });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

// ============ STOCK COUNTS ============
exports.getStockCounts = async (req, res) => {
  try {
    const counts = await StockCount.findAll({ include: [{ model: StockCountItem, as: 'items' }], order: [['createdAt', 'DESC']] });
    res.json(counts);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createStockCount = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { notes, items } = req.body;
    const refNo = 'SC-' + Date.now().toString(36).toUpperCase();
    const count = await StockCount.create({ reference_no: refNo, notes, user_id: req.user.id }, { transaction: t });

    if (items && items.length) {
      for (const item of items) {
        const product = await Product.findByPk(item.product_id, { transaction: t });
        if (!product) { await t.rollback(); return res.status(404).json({ message: `Product ${item.product_id} not found` }); }
        const physicalQty = Math.max(0, Math.trunc(toNumber(item.physical_qty)));
        await StockCountItem.create({
          stock_count_id: count.id,
          product_id: item.product_id,
          system_qty: product.stock_qty,
          physical_qty: physicalQty,
          difference: physicalQty - product.stock_qty,
          notes: item.notes,
        }, { transaction: t });
      }
    }

    await t.commit();
    const result = await StockCount.findByPk(count.id, { include: [{ model: StockCountItem, as: 'items', include: [{ model: Product, as: 'product' }] }] });
    res.status(201).json(result);
  } catch (e) { await t.rollback(); res.status(400).json({ message: e.message }); }
};

exports.completeStockCount = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const count = await StockCount.findByPk(req.params.id, { include: [{ model: StockCountItem, as: 'items' }], transaction: t });
    if (!count) { await t.rollback(); return res.status(404).json({ message: 'Not found' }); }
    if (count.status === 'completed') { await t.rollback(); return res.status(400).json({ message: 'Stock count already completed' }); }

    for (const item of count.items) {
      if (item.difference !== 0) {
        const product = await Product.findByPk(item.product_id, { transaction: t });
        if (product) {
          await StockMovement.create({
            product_id: item.product_id,
            type: 'adjustment',
            qty_in: item.difference > 0 ? item.difference : 0,
            qty_out: item.difference < 0 ? Math.abs(item.difference) : 0,
            balance: item.physical_qty,
            reference: count.reference_no,
            user_id: req.user.id,
            notes: `Stock count adjustment: ${count.reference_no}`,
            date: today(),
          }, { transaction: t });
          await product.update({ stock_qty: item.physical_qty }, { transaction: t });
        }
      }
    }

    await count.update({ status: 'completed' }, { transaction: t });
    await t.commit();
    res.json({ message: 'Stock count completed and adjustments applied' });
  } catch (e) { await t.rollback(); res.status(400).json({ message: e.message }); }
};

// ============ TRANSFERS ============
exports.getTransfers = async (req, res) => {
  try {
    const transfers = await Transfer.findAll({
      include: [
        { model: TransferItem, as: 'items', include: [{ model: Product, as: 'product' }] },
        { model: Branch, as: 'fromBranch' },
        { model: Branch, as: 'toBranch' },
      ],
      order: [['createdAt', 'DESC']],
    });
    res.json(transfers);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createTransfer = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { from_branch_id, to_branch_id, items, notes } = req.body;
    if (!items || !items.length) { await t.rollback(); return res.status(400).json({ message: 'At least one transfer item is required' }); }
    if (from_branch_id && to_branch_id && Number(from_branch_id) === Number(to_branch_id)) {
      await t.rollback();
      return res.status(400).json({ message: 'Source and destination branches must be different' });
    }
    const refNo = 'TRF-' + Date.now().toString(36).toUpperCase();
    const transfer = await Transfer.create({ reference_no: refNo, from_branch_id, to_branch_id, notes, user_id: req.user.id }, { transaction: t });

    for (const item of items) {
      const qty = Math.trunc(toNumber(item.qty));
      if (qty <= 0) { await t.rollback(); return res.status(400).json({ message: 'Transfer quantity must be greater than zero' }); }
      await TransferItem.create({ transfer_id: transfer.id, product_id: item.product_id, qty }, { transaction: t });
      // Deduct from source
      const product = await Product.findByPk(item.product_id, { transaction: t });
      if (!product) { await t.rollback(); return res.status(404).json({ message: `Product ${item.product_id} not found` }); }
      if (toNumber(product.stock_qty) < qty) { await t.rollback(); return res.status(400).json({ message: `Insufficient stock for ${product.name}. Available: ${product.stock_qty}` }); }
      const newStock = toNumber(product.stock_qty) - qty;
      await StockMovement.create({
        product_id: item.product_id, type: 'transfer_out',
        qty_in: 0, qty_out: qty, balance: newStock,
        reference: refNo, user_id: req.user.id, notes: `Transfer out: ${refNo}`,
        date: today(),
      }, { transaction: t });
      await product.update({ stock_qty: newStock }, { transaction: t });
    }

    await t.commit();
    res.status(201).json(transfer);
  } catch (e) { await t.rollback(); res.status(400).json({ message: e.message }); }
};

exports.receiveTransfer = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const transfer = await Transfer.findByPk(req.params.id, { include: [{ model: TransferItem, as: 'items' }], transaction: t });
    if (!transfer) { await t.rollback(); return res.status(404).json({ message: 'Not found' }); }
    if (transfer.status === 'received') { await t.rollback(); return res.status(400).json({ message: 'Transfer already received' }); }
    if (transfer.status === 'cancelled') { await t.rollback(); return res.status(400).json({ message: 'Cancelled transfer cannot be received' }); }

    for (const item of transfer.items) {
      const product = await Product.findByPk(item.product_id, { transaction: t });
      if (!product) { await t.rollback(); return res.status(404).json({ message: `Product ${item.product_id} not found` }); }
      const newStock = toNumber(product.stock_qty) + toNumber(item.qty);
      await StockMovement.create({
        product_id: item.product_id, type: 'transfer_in',
        qty_in: item.qty, qty_out: 0, balance: newStock,
        reference: transfer.reference_no, user_id: req.user.id, notes: `Transfer in: ${transfer.reference_no}`,
        date: today(),
      }, { transaction: t });
      await product.update({ stock_qty: newStock }, { transaction: t });
    }

    await transfer.update({ status: 'received' }, { transaction: t });
    await t.commit();
    res.json({ message: 'Transfer received' });
  } catch (e) { await t.rollback(); res.status(400).json({ message: e.message }); }
};

// ============ BRANCHES ============
exports.getBranches = async (req, res) => {
  try {
    const branches = await Branch.findAll({ order: [['name', 'ASC']] });
    res.json(branches);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createBranch = async (req, res) => {
  try {
    const branch = await Branch.create(req.body);
    res.status(201).json(branch);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.updateBranch = async (req, res) => {
  try {
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });
    await branch.update(req.body);
    res.json(branch);
  } catch (e) { res.status(400).json({ message: e.message }); }
};
