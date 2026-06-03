const { AssetCategory, FixedAsset, OtherIncome, OtherPayable, User, sequelize } = require('../models');
const { Op } = require('sequelize');
const { recordFinancialImpact } = require('../utils/finance');

// ============ ASSET CATEGORIES ============
exports.getCategories = async (req, res) => {
  try {
    const categories = await AssetCategory.findAll({ order: [['name', 'ASC']] });
    res.json(categories);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createCategory = async (req, res) => {
  try {
    const cat = await AssetCategory.create(req.body);
    res.status(201).json(cat);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.updateCategory = async (req, res) => {
  try {
    const cat = await AssetCategory.findByPk(req.params.id);
    if (!cat) return res.status(404).json({ message: 'Not found' });
    await cat.update(req.body);
    res.json(cat);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.deleteCategory = async (req, res) => {
  try {
    await AssetCategory.destroy({ where: { id: req.params.id } });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(400).json({ message: e.message }); }
};

// ============ FIXED ASSETS ============
exports.getAssets = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status } = req.query;
    const where = {};
    if (search) where.name = { [Op.like]: `%${search}%` };
    if (status) where.status = status;

    const { count, rows } = await FixedAsset.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit),
      include: [{ model: AssetCategory, as: 'category' }],
      order: [['createdAt', 'DESC']],
    });
    res.json({ data: rows, total: count, pages: Math.ceil(count / limit), page: parseInt(page) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.getAsset = async (req, res) => {
  try {
    const asset = await FixedAsset.findByPk(req.params.id, { include: [{ model: AssetCategory, as: 'category' }] });
    if (!asset) return res.status(404).json({ message: 'Asset not found' });
    res.json(asset);
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createAsset = async (req, res) => {
  try {
    const data = { ...req.body };
    data.current_value = data.purchase_cost;
    const asset = await FixedAsset.create(data);
    res.status(201).json(asset);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.updateAsset = async (req, res) => {
  try {
    const asset = await FixedAsset.findByPk(req.params.id);
    if (!asset) return res.status(404).json({ message: 'Not found' });
    await asset.update(req.body);
    res.json(asset);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.deleteAsset = async (req, res) => {
  try {
    await FixedAsset.destroy({ where: { id: req.params.id } });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.disposeAsset = async (req, res) => {
  try {
    const asset = await FixedAsset.findByPk(req.params.id);
    if (!asset) return res.status(404).json({ message: 'Not found' });
    await asset.update({
      status: 'disposed',
      disposal_date: req.body.disposal_date || new Date(),
      disposal_amount: req.body.disposal_amount || 0,
    });
    res.json({ message: 'Asset disposed' });
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.calculateDepreciation = async (req, res) => {
  try {
    const assets = await FixedAsset.findAll({ where: { status: 'active' } });
    let updated = 0;
    for (const asset of assets) {
      if (asset.useful_life_years > 0) {
        const annualDep = (parseFloat(asset.purchase_cost) - parseFloat(asset.salvage_value)) / asset.useful_life_years;
        const monthlyDep = annualDep / 12;
        const newAccDep = parseFloat(asset.accumulated_depreciation) + monthlyDep;
        const newValue = Math.max(parseFloat(asset.purchase_cost) - newAccDep, parseFloat(asset.salvage_value));
        await asset.update({ accumulated_depreciation: newAccDep, current_value: newValue });
        updated++;
      }
    }
    res.json({ message: `Depreciation calculated for ${updated} assets` });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

// ============ OTHER INCOME ============
exports.getOtherIncome = async (req, res) => {
  try {
    const { page = 1, limit = 20, start, end } = req.query;
    const where = {};
    if (start && end) where.date = { [Op.between]: [start, end] };

    const { count, rows } = await OtherIncome.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit),
      include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
      order: [['date', 'DESC']],
    });
    res.json({ data: rows, total: count, pages: Math.ceil(count / limit), page: parseInt(page) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createOtherIncome = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { bank_account_id } = req.body;
    const payment_method = bank_account_id ? 'bank' : 'cash';
    const income = await OtherIncome.create({ ...req.body, payment_method, bank_account_id, user_id: req.user.id }, { transaction: t });

    // Record financial impact - other income is money IN
    await recordFinancialImpact({
      method: payment_method,
      amount: income.amount,
      bank_account_id,
      description: `Other Income: ${income.description}`,
      reference: income.reference || `INC-${income.id}`,
      transactionType: 'in',
      category: 'other_income',
      date: income.date
    }, { transaction: t });

    await t.commit();
    res.status(201).json(income);
  } catch (e) { await t.rollback(); res.status(400).json({ message: e.message }); }
};

exports.updateOtherIncome = async (req, res) => {
  try {
    const income = await OtherIncome.findByPk(req.params.id);
    if (!income) return res.status(404).json({ message: 'Not found' });
    await income.update(req.body);
    res.json(income);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.deleteOtherIncome = async (req, res) => {
  try {
    await OtherIncome.destroy({ where: { id: req.params.id } });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(400).json({ message: e.message }); }
};

// ============ OTHER PAYABLES ============
exports.getOtherPayables = async (req, res) => {
  try {
    const { page = 1, limit = 20, start, end } = req.query;
    const where = {};
    if (start && end) where.date = { [Op.between]: [start, end] };

    const { count, rows } = await OtherPayable.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit),
      include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
      order: [['date', 'DESC']],
    });

    res.json({ data: rows, total: count, pages: Math.ceil(count / limit), page: parseInt(page) });
  } catch (e) { res.status(500).json({ message: e.message }); }
};

exports.createOtherPayable = async (req, res) => {
  try {
    const payable = await OtherPayable.create({ ...req.body, user_id: req.user.id });
    res.status(201).json(payable);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.updateOtherPayable = async (req, res) => {
  try {
    const payable = await OtherPayable.findByPk(req.params.id);
    if (!payable) return res.status(404).json({ message: 'Not found' });
    await payable.update(req.body);
    res.json(payable);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

exports.deleteOtherPayable = async (req, res) => {
  try {
    await OtherPayable.destroy({ where: { id: req.params.id } });
    res.json({ message: 'Deleted' });
  } catch (e) { res.status(400).json({ message: e.message }); }
};
