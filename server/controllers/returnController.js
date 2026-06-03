const { Op } = require('sequelize');
const { Return, ReturnItem, Customer, Sale, sequelize } = require('../models');

exports.getAll = async (req, res) => {
  try {
    const { page = 1, limit = 50, customer_id, from, to, search } = req.query;
    const where = {};
    if (customer_id) where.customer_id = customer_id;
    if (from || to) { where.return_date = {}; if (from) where.return_date[Op.gte] = from; if (to) where.return_date[Op.lte] = to; }
    if (search) where.return_no = { [Op.like]: `%${search}%` };
    const { count, rows } = await Return.findAndCountAll({ where, include: [{ model: Customer, as: 'customer' }], limit: parseInt(limit), offset: (parseInt(page)-1)*parseInt(limit), order: [['return_date','DESC']] });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count/parseInt(limit)) });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err.message }); }
};

exports.getOne = async (req, res) => {
  try {
    const ret = await Return.findByPk(req.params.id, { include: [{ model: ReturnItem, as: 'items' }, { model: Customer, as: 'customer' }, { model: Sale, as: 'sale' }] });
    if (!ret) return res.status(404).json({ message: 'Return not found' });
    res.json(ret);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err.message }); }
};

exports.getHistoryForSale = async (req, res) => {
  try {
    const saleId = req.params.id;
    const rows = await Return.findAll({ where: { sale_id: saleId }, include: [{ model: ReturnItem, as: 'items' }], order: [['return_date','DESC']] });
    res.json({ data: rows });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err.message }); }
};

module.exports = exports;
