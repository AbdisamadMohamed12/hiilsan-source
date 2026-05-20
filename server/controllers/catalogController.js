const { Op } = require('sequelize');
const { Category, Brand, Product } = require('../models');
const { logAction } = require('../utils/audit');

// ============ CATEGORIES ============
exports.getCategories = async (req, res) => {
  try {
    const { search, page = 1, limit = 50 } = req.query;
    const where = {};
    if (search) where.name = { [Op.like]: `%${search}%` };
    const { count, rows } = await Category.findAndCountAll({
      where, include: [{ model: Category, as: 'parent', attributes: ['id', 'name'] }],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['name', 'ASC']],
    });
    res.json({ data: rows, total: count });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.createCategory = async (req, res) => {
  try {
    const category = await Category.create(req.body);
    await logAction(req.user.id, 'create', 'Category', category.id, null, category.toJSON(), req);
    res.status(201).json({ message: 'Category created', category });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateCategory = async (req, res) => {
  try {
    const cat = await Category.findByPk(req.params.id);
    if (!cat) return res.status(404).json({ message: 'Category not found' });
    const old = cat.toJSON();
    await cat.update(req.body);
    await logAction(req.user.id, 'update', 'Category', cat.id, old, cat.toJSON(), req);
    res.json({ message: 'Category updated', category: cat });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.deleteCategory = async (req, res) => {
  try {
    const cat = await Category.findByPk(req.params.id);
    if (!cat) return res.status(404).json({ message: 'Category not found' });
    const productCount = await Product.count({ where: { category_id: cat.id } });
    if (productCount > 0) return res.status(400).json({ message: 'Cannot delete category with products' });
    await logAction(req.user.id, 'delete', 'Category', cat.id, cat.toJSON(), null, req);
    await cat.destroy();
    res.json({ message: 'Category deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// ============ BRANDS ============
exports.getBrands = async (req, res) => {
  try {
    const { search, page = 1, limit = 50 } = req.query;
    const where = {};
    if (search) where.name = { [Op.like]: `%${search}%` };
    const { count, rows } = await Brand.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['name', 'ASC']],
    });
    res.json({ data: rows, total: count });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.createBrand = async (req, res) => {
  try {
    const brand = await Brand.create(req.body);
    await logAction(req.user.id, 'create', 'Brand', brand.id, null, brand.toJSON(), req);
    res.status(201).json({ message: 'Brand created', brand });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateBrand = async (req, res) => {
  try {
    const brand = await Brand.findByPk(req.params.id);
    if (!brand) return res.status(404).json({ message: 'Brand not found' });
    const old = brand.toJSON();
    await brand.update(req.body);
    await logAction(req.user.id, 'update', 'Brand', brand.id, old, brand.toJSON(), req);
    res.json({ message: 'Brand updated', brand });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.deleteBrand = async (req, res) => {
  try {
    const brand = await Brand.findByPk(req.params.id);
    if (!brand) return res.status(404).json({ message: 'Brand not found' });
    const productCount = await Product.count({ where: { brand_id: brand.id } });
    if (productCount > 0) return res.status(400).json({ message: 'Cannot delete brand with products' });
    await logAction(req.user.id, 'delete', 'Brand', brand.id, brand.toJSON(), null, req);
    await brand.destroy();
    res.json({ message: 'Brand deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
