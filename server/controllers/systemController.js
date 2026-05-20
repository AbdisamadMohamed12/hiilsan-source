const { Op } = require('sequelize');
const { Notification, Setting, AuditLog, User, Product, sequelize } = require('../models');

// ============ NOTIFICATIONS ============
exports.getNotifications = async (req, res) => {
  try {
    const { page = 1, limit = 20, unread } = req.query;
    const where = {};
    if (unread === 'true') where.is_read = false;
    const { count, rows } = await Notification.findAndCountAll({
      where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['created_at', 'DESC']],
    });
    const unreadCount = await Notification.count({ where: { is_read: false } });
    res.json({ data: rows, total: count, unreadCount, page: parseInt(page) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.markRead = async (req, res) => {
  try {
    await Notification.update({ is_read: true }, { where: { id: req.params.id } });
    res.json({ message: 'Notification marked as read' });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.markAllRead = async (req, res) => {
  try {
    await Notification.update({ is_read: true }, { where: { is_read: false } });
    res.json({ message: 'All notifications marked as read' });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.generateAlerts = async (req, res) => {
  try {
    // Low stock alerts
    const activeProducts = await Product.findAll({
      where: { status: 'active' },
      attributes: ['id', 'name', 'stock_qty', 'reorder_level'],
    });
    const lowStock = activeProducts.filter(product => Number(product.stock_qty || 0) <= Number(product.reorder_level || 0));
    for (const product of lowStock) {
      const exists = await Notification.findOne({ where: { type: 'low_stock', data: { [Op.like]: `%"product_id":${product.id}%` }, is_read: false } });
      if (!exists) {
        await Notification.create({
          type: 'low_stock', title: 'Low Stock Alert',
          message: `${product.name} has only ${product.stock_qty} units left (Reorder level: ${product.reorder_level})`,
          data: JSON.stringify({ product_id: product.id }),
        });
      }
    }

    // Expiring items
    const thirtyDays = new Date(); thirtyDays.setDate(thirtyDays.getDate() + 30);
    const expiring = await Product.findAll({
      where: { expiry_date: { [Op.lte]: thirtyDays.toISOString().split('T')[0], [Op.gte]: new Date().toISOString().split('T')[0] } },
    });
    for (const product of expiring) {
      const exists = await Notification.findOne({ where: { type: 'expiring', data: { [Op.like]: `%"product_id":${product.id}%` }, is_read: false } });
      if (!exists) {
        await Notification.create({
          type: 'expiring', title: 'Expiring Item',
          message: `${product.name} expires on ${product.expiry_date}`,
          data: JSON.stringify({ product_id: product.id }),
        });
      }
    }

    res.json({ message: 'Alerts generated', lowStock: lowStock.length, expiring: expiring.length });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ SETTINGS ============
exports.getSettings = async (req, res) => {
  try {
    const settings = await Setting.findAll();
    const obj = {};
    settings.forEach(s => { obj[s.key] = s.value; });
    res.json(obj);
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

exports.updateSettings = async (req, res) => {
  try {
    const updates = req.body;
    for (const [key, value] of Object.entries(updates)) {
      await Setting.upsert({ key, value: String(value), group: 'general' });
    }
    res.json({ message: 'Settings updated' });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};

// ============ AUDIT LOGS ============
exports.getAuditLogs = async (req, res) => {
  try {
    const { page = 1, limit = 30, user_id, action, model, from, to } = req.query;
    const where = {};
    if (user_id) where.user_id = user_id;
    if (action) where.action = action;
    if (model) where.model = model;
    if (from || to) { where.created_at = {}; if (from) where.created_at[Op.gte] = from; if (to) where.created_at[Op.lte] = to; }
    const { count, rows } = await AuditLog.findAndCountAll({
      where, include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }],
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['created_at', 'DESC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error: error.message }); }
};
