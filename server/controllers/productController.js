// product controller.js 
const { Op } = require('sequelize');
const { Product, Category, Brand, Supplier, Tax, Unit, StockMovement, sequelize } = require('../models');
const { logAction } = require('../utils/audit');

const { parseNumber } = require('../utils/parseNumber');
const toNumber = (value, fallback = 0) => parseNumber(value, fallback);

const normalizeStatus = (value) => {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return 'active';
  if (['active', 'act', 'enabled', 'enable', 'true', '1', 'yes', 'y', 'normal'].includes(raw)) return 'active';
  if (['inactive', 'inact', 'disabled', 'disable', 'false', '0', 'no', 'n'].includes(raw)) return 'inactive';
  return 'active';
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

const sanitizeProductPayload = (input = {}) => {
  const data = { ...input };
  data.name = String(data.name || '').trim();
  data.sku = String(data.sku || '').trim() || `SKU-${Date.now().toString(36).toUpperCase()}`;
  data.barcode = String(data.barcode || '').trim() || `899${Math.floor(Math.random() * 10000000000).toString().padStart(10, '0')}`;

  data.category_id = data.category_id ? Number(data.category_id) : null;
  data.brand_id = data.brand_id ? Number(data.brand_id) : null;
  data.supplier_id = data.supplier_id ? Number(data.supplier_id) : null;
  data.unit_id = data.unit_id ? Number(data.unit_id) : null;
  data.tax_id = data.tax_id ? Number(data.tax_id) : null;
  data.is_taxable = data.is_taxable === undefined
    ? true
    : String(data.is_taxable).toLowerCase() !== 'false';

  data.purchase_price = Math.max(0, toNumber(data.purchase_price, 0));
  data.selling_price = Math.max(0, toNumber(data.selling_price, 0));
  data.stock_qty = Math.max(0, Math.trunc(toNumber(data.stock_qty, 0)));
  data.reorder_level = Math.max(0, Math.trunc(toNumber(data.reorder_level, 10)));

  data.unit = String(data.unit || 'pcs').trim() || 'pcs';
  data.expiry_date = data.expiry_date ? String(data.expiry_date) : null;
  data.description = data.description ? String(data.description).trim() : '';
  data.status = normalizeStatus(data.status);

  return data;
};

const generateSku = () => `SKU-${Date.now().toString(36).toUpperCase()}`;
const generateBarcode = () => `899${Math.floor(Math.random() * 10000000000).toString().padStart(10, '0')}`;

const ensureUniqueIdentifiers = async (data, originalInput, transaction) => {
  const skuProvided = String(originalInput?.sku || '').trim().length > 0;

  const existingSku = await Product.findOne({ where: { sku: data.sku }, transaction });
  if (existingSku) {
    if (skuProvided) {
      const err = new Error(`SKU "${data.sku}" already exists`);
      err.status = 400;
      throw err;
    }
    let attempts = 0;
    while (attempts < 5) {
      data.sku = generateSku();
      const match = await Product.findOne({ where: { sku: data.sku }, transaction });
      if (!match) break;
      attempts += 1;
    }
  }

  const existingBarcode = await Product.findOne({ where: { barcode: data.barcode }, transaction });
  if (existingBarcode) {
    let attempts = 0;
    while (attempts < 5) {
      data.barcode = generateBarcode();
      const match = await Product.findOne({ where: { barcode: data.barcode }, transaction });
      if (!match) break;
      attempts += 1;
    }
  }
};

exports.getAll = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, category_id, brand_id, status, low_stock, out_of_stock, sort = 'created_at', order = 'DESC' } = req.query;
    let where = {};
    if (!status) where.status = 'active';
    if (search) where[Op.or] = [{ name: { [Op.like]: `%${search}%` } }, { sku: { [Op.like]: `%${search}%` } }, { barcode: { [Op.like]: `%${search}%` } }];
    if (category_id) where.category_id = category_id;
    if (brand_id) where.brand_id = brand_id;
    if (status) where.status = status;
    if (low_stock === 'true') where = { ...where, [Op.and]: [ sequelize.where(sequelize.col('stock_qty'), '<=', sequelize.col('reorder_level')) ] };
    if (out_of_stock === 'true') where.stock_qty = 0;
    const { count, rows } = await Product.findAndCountAll({
      where, include: [
        { model: Category, as: 'category', attributes: ['id', 'name'] },
        { model: Brand, as: 'brand', attributes: ['id', 'name'] },
        { model: Supplier, as: 'supplier', attributes: ['id', 'name'] },
        { model: Tax, as: 'taxRule', attributes: ['id', 'name', 'rate'], required: false },
      ],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [[sort, order]],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getOne = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [
        { model: Category, as: 'category' },
        { model: Brand, as: 'brand' },
        { model: Supplier, as: 'supplier' },
        { model: Tax, as: 'taxRule', required: false },
      ],
    });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.create = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const data = sanitizeProductPayload(req.body);
    if (!data.name) {
      await t.rollback();
      return res.status(400).json({ message: 'Product name is required' });
    }

    await ensureUniqueIdentifiers(data, req.body, t);

    const product = await Product.create(data, { transaction: t });
    if (product.stock_qty > 0) {
      await StockMovement.create({
        product_id: product.id,
        type: 'opening',
        qty_in: product.stock_qty,
        qty_out: 0,
        balance: product.stock_qty,
        reference: `OPEN-${product.id}`,
        user_id: req.user.id,
        notes: 'Opening stock on product creation',
        date: new Date().toISOString().split('T')[0],
      }, { transaction: t });
    }
    await t.commit();
    await logAction(req.user.id, 'create', 'Product', product.id, null, product.toJSON(), req);
    res.status(201).json({ message: 'Product created', product });
  } catch (error) {
    await t.rollback();
    if (error.status) return res.status(error.status).json({ message: error.message });
    if (error.name === 'SequelizeUniqueConstraintError') {
      const field = error?.errors?.[0]?.path || 'field';
      return res.status(400).json({ message: `${field} already exists` });
    }
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ message: error?.errors?.[0]?.message || 'Invalid product data' });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.importBulk = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length) {
      await t.rollback();
      return res.status(400).json({ message: 'No rows found in the uploaded file' });
    }

    const categories = await Category.findAll({ transaction: t });
    const brands = await Brand.findAll({ transaction: t });
    const suppliers = await Supplier.findAll({ transaction: t });
    const units = await Unit.findAll({ transaction: t });
    const taxes = await Tax.findAll({ transaction: t });

    const categoryMap = new Map(categories.map((item) => [String(item.name || '').toLowerCase().trim(), item]));
    const brandMap = new Map(brands.map((item) => [String(item.name || '').toLowerCase().trim(), item]));
    const supplierMap = new Map(suppliers.map((item) => [String(item.name || '').toLowerCase().trim(), item]));
    const unitMap = new Map();
    units.forEach((item) => {
      unitMap.set(String(item.name || '').toLowerCase().trim(), item);
      unitMap.set(String(item.short_name || '').toLowerCase().trim(), item);
    });
    const taxMap = new Map(taxes.map((item) => [String(item.name || '').toLowerCase().trim(), item]));

    let created = 0;
    let skipped = 0;
    const errors = [];

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index] || {};
      try {
        const name = String(getValueByAliases(row, ['name', 'product', 'product_name', 'product name']) || '').trim();
        if (!name) {
          skipped += 1;
          errors.push({ row: index + 2, reason: 'Missing product name' });
          continue;
        }

        const rawCategory = String(getValueByAliases(row, ['category', 'category_name', 'category name']) || '').trim();
        const rawBrand = String(getValueByAliases(row, ['brand', 'brand_name', 'brand name']) || '').trim();
        const rawSupplier = String(getValueByAliases(row, ['supplier', 'supplier_name', 'supplier name', 'vendor']) || '').trim();
        const rawUnit = String(getValueByAliases(row, ['unit', 'unit_name', 'uom']) || 'pcs').trim() || 'pcs';
        const rawTax = String(getValueByAliases(row, ['tax', 'tax_name', 'tax rule']) || '').trim();

        let category_id = null;
        if (rawCategory) {
          const key = rawCategory.toLowerCase();
          let category = categoryMap.get(key);
          if (!category) {
            category = await Category.create({ name: rawCategory, status: true }, { transaction: t });
            categoryMap.set(key, category);
          }
          category_id = category.id;
        }

        let brand_id = null;
        if (rawBrand) {
          const key = rawBrand.toLowerCase();
          let brand = brandMap.get(key);
          if (!brand) {
            brand = await Brand.create({ name: rawBrand, status: true }, { transaction: t });
            brandMap.set(key, brand);
          }
          brand_id = brand.id;
        }

        let supplier_id = null;
        if (rawSupplier) {
          const key = rawSupplier.toLowerCase();
          let supplier = supplierMap.get(key);
          if (!supplier) {
            supplier = await Supplier.create({ name: rawSupplier, status: 'active' }, { transaction: t });
            supplierMap.set(key, supplier);
          }
          supplier_id = supplier.id;
        }

        let unit_id = null;
        if (rawUnit) {
          const key = rawUnit.toLowerCase();
          let unit = unitMap.get(key);
          if (!unit) {
            const short_name = rawUnit.length > 6 ? rawUnit.slice(0, 6) : rawUnit;
            unit = await Unit.create({ name: rawUnit, short_name, status: true }, { transaction: t });
            unitMap.set(key, unit);
            unitMap.set(short_name.toLowerCase(), unit);
          }
          unit_id = unit.id;
        }

        let tax_id = null;
        if (rawTax) {
          const key = rawTax.toLowerCase();
          const tax = taxMap.get(key);
          if (tax) tax_id = tax.id;
        }

        const data = sanitizeProductPayload({
          name,
          sku: getValueByAliases(row, ['sku', 'item_code', 'item code']),
          barcode: getValueByAliases(row, ['barcode', 'bar code']),
          category_id,
          brand_id,
          supplier_id,
          unit_id,
          tax_id,
          is_taxable: getValueByAliases(row, ['is_taxable', 'taxable', 'taxable?']) || true,
          purchase_price: getValueByAliases(row, ['purchase_price', 'purchase price', 'buy_price', 'buy price', 'cost']),
          selling_price: getValueByAliases(row, ['selling_price', 'selling price', 'sale_price', 'sale price', 'sell']),
          stock_qty: getValueByAliases(row, ['stock_qty', 'stock qty', 'qty', 'quantity', 'opening_stock']),
          reorder_level: getValueByAliases(row, ['reorder_level', 'reorder level', 'min_stock']),
          unit: rawUnit,
          expiry_date: getValueByAliases(row, ['expiry_date', 'expiry date', 'expire_date', 'expire date']),
          description: getValueByAliases(row, ['description', 'notes']),
          status: getValueByAliases(row, ['status']),
        });

        const existingByName = await Product.findOne({ where: { name: data.name }, transaction: t });
        if (existingByName) {
          skipped += 1;
          errors.push({ row: index + 2, reason: `Product already exists (${data.name})` });
          continue;
        }

        await ensureUniqueIdentifiers(data, row, t);
        const product = await Product.create(data, { transaction: t });
        if (product.stock_qty > 0) {
          await StockMovement.create({
            product_id: product.id,
            type: 'opening',
            qty_in: product.stock_qty,
            qty_out: 0,
            balance: product.stock_qty,
            reference: `OPEN-${product.id}`,
            user_id: req.user.id,
            notes: 'Opening stock from Excel import',
            date: new Date().toISOString().split('T')[0],
          }, { transaction: t });
        }

        created += 1;
        try {
          await logAction(req.user.id, 'create', 'Product', product.id, null, product.toJSON(), req);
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
      message: `Products import completed. Created ${created}, skipped ${skipped}.`,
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
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    const old = product.toJSON();
    const editableFields = ['name', 'category_id', 'brand_id', 'selling_price', 'reorder_level', 'unit', 'tax_id', 'is_taxable'];
    const merged = { ...product.toJSON() };
    editableFields.forEach((field) => {
      if (req.body[field] !== undefined) merged[field] = req.body[field];
    });
    const data = sanitizeProductPayload(merged);
    data.sku = product.sku;
    data.barcode = product.barcode;
    data.purchase_price = toNumber(product.purchase_price, 0);
    data.stock_qty = Math.max(0, Math.trunc(toNumber(product.stock_qty, 0)));
    data.expiry_date = product.expiry_date || null;
    data.description = product.description || '';
    data.supplier_id = product.supplier_id || null;
    data.unit_id = product.unit_id || null;

    if (!data.name) return res.status(400).json({ message: 'Product name is required' });

    const existingSku = await Product.findOne({ where: { sku: data.sku } });
    if (existingSku && existingSku.id !== product.id) return res.status(400).json({ message: `SKU "${data.sku}" already exists` });

    const existingBarcode = await Product.findOne({ where: { barcode: data.barcode } });
    if (existingBarcode && existingBarcode.id !== product.id) return res.status(400).json({ message: 'Barcode already exists' });

    await product.update(data);
    await logAction(req.user.id, 'update', 'Product', product.id, old, product.toJSON(), req);
    res.json({ message: 'Product updated', product });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      const field = error?.errors?.[0]?.path || 'field';
      return res.status(400).json({ message: `${field} already exists` });
    }
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ message: error?.errors?.[0]?.message || 'Invalid product data' });
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.remove = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    if (product.status === 'inactive') return res.json({ message: 'Product already inactive' });
    const old = product.toJSON();
    await product.update({ status: 'inactive' });
    await logAction(req.user.id, 'delete', 'Product', product.id, old, product.toJSON(), req);
    res.json({ message: 'Product archived' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.adjustStock = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { qty, type, notes } = req.body;
    const product = await Product.findByPk(req.params.id, { transaction: t });
    if (!product) { await t.rollback(); return res.status(404).json({ message: 'Product not found' }); }
    const qtyChange = Math.trunc(Number(qty || 0));
    if (qtyChange === 0) { await t.rollback(); return res.status(400).json({ message: 'Adjustment quantity cannot be zero' }); }
    const oldQty = Number(product.stock_qty || 0);
    const newQty = oldQty + qtyChange;
    if (newQty < 0) { await t.rollback(); return res.status(400).json({ message: `Insufficient stock. Available: ${oldQty}` }); }
    await product.update({ stock_qty: newQty }, { transaction: t });
    await StockMovement.create({
      product_id: product.id,
      type: type || 'adjustment',
      qty_in: qtyChange > 0 ? qtyChange : 0,
      qty_out: qtyChange < 0 ? Math.abs(qtyChange) : 0,
      balance: newQty,
      reference: `ADJ-${Date.now()}`,
      user_id: req.user.id,
      notes,
      date: new Date().toISOString().split('T')[0],
    }, { transaction: t });
    await t.commit();
    await logAction(req.user.id, 'stock_adjust', 'Product', product.id, { stock_qty: oldQty }, { stock_qty: product.stock_qty }, req);
    res.json({ message: 'Stock adjusted', product });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getMovements = async (req, res) => {
  try {
    const { page = 1, limit = 20, product_id, type, from, to } = req.query;
    const where = {};
    if (product_id) where.product_id = product_id;
    if (type) where.type = type;
    if (from || to) {
      where.date = {};
      if (from) where.date[Op.gte] = from;
      if (to) where.date[Op.lte] = to;
    }
    const { count, rows } = await StockMovement.findAndCountAll({
      where, include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'sku'] }],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['created_at', 'DESC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
