const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Role, Permission, Setting, sequelize } = require('../models');
const { logAction } = require('../utils/audit');

const generateToken = (user) => {
  return jwt.sign({ id: user.id, role: user.role_id }, process.env.JWT_SECRET || 'hiilsan_secret', { expiresIn: '24h' });
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if(!email || !password) return res.status(400).json({ message: 'Email and password required' });
    const user = await User.findOne({
      where: { email },
      include: [{ model: Role, as: 'role', include: [{ model: Permission, as: 'permissions' }] }],
    });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });
    if (user.status !== 'active') return res.status(401).json({ message: 'Account is inactive' });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });
    user.last_login = new Date();
    await user.save();
    const token = generateToken(user);
    await logAction(user.id, 'login', 'User', user.id, null, null, req);
    const setupSetting = await Setting.findOne({ where: { key: 'onboarding_completed' } });
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, avatar: user.avatar, phone: user.phone },
      onboarding_completed: setupSetting?.value === 'true'
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.register = async (req, res) => {
  try {
    const { name, email, password, role_id, phone } = req.body;
    if(!name || !email || !password) return res.status(400).json({ message: 'Name, email, password required' });
    const existing = await User.findOne({ where: { email } });
    if (existing) return res.status(400).json({ message: 'Email already exists' });
    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, password: hashedPassword, role_id: role_id || 6, phone });
    await logAction(req.user?.id || user.id, 'create', 'User', user.id, null, { name, email }, req);
    res.status(201).json({ message: 'User created', user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      include: [{ model: Role, as: 'role', include: [{ model: Permission, as: 'permissions' }] }],
      attributes: { exclude: ['password'] },
    });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const { name, phone, email } = req.body;
    const user = await User.findByPk(req.user.id);
    if (name) user.name = name;
    if (phone) user.phone = phone;
    if (email) user.email = email;
    await user.save();
    res.json({ message: 'Profile updated', user: { id: user.id, name: user.name, email: user.email, phone: user.phone } });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    const user = await User.findByPk(req.user.id);
    const isMatch = await bcrypt.compare(current_password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Current password incorrect' });
    user.password = await bcrypt.hash(new_password, 12);
    await user.save();
    res.json({ message: 'Password changed' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getUsers = async (req, res) => {
  try {
    const { page = 1, limit = 20, search, role_id, status } = req.query;
    const where = {};
    if (search) {
      const { Op } = require('sequelize');
      where[Op.or] = [{ name: { [Op.like]: `%${search}%` } }, { email: { [Op.like]: `%${search}%` } }];
    }
    if (role_id) where.role_id = role_id;
    if (status) where.status = status;
    const { count, rows } = await User.findAndCountAll({
      where, include: [{ model: Role, as: 'role' }], attributes: { exclude: ['password'] },
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit), order: [['created_at', 'DESC']],
    });
    res.json({ data: rows, total: count, page: parseInt(page), pages: Math.ceil(count / parseInt(limit)) });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const old = user.toJSON();
    const { name, email, role_id, status, phone } = req.body;
    if (name) user.name = name;
    if (email) user.email = email;
    if (role_id) user.role_id = role_id;
    if (status) user.status = status;
    if (phone) user.phone = phone;
    await user.save();
    await logAction(req.user.id, 'update', 'User', user.id, old, user.toJSON(), req);
    res.json({ message: 'User updated', user });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    await logAction(req.user.id, 'delete', 'User', user.id, user.toJSON(), null, req);
    await user.destroy();
    res.json({ message: 'User deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.getRoles = async (req, res) => {
  try {
    const roles = await Role.findAll({ include: [{ model: Permission, as: 'permissions' }] });
    res.json(roles);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.createRole = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const { name, slug, description, permissions = [] } = req.body;
    if (!name || !slug) {
      await t.rollback();
      return res.status(400).json({ message: 'Role name and slug are required' });
    }
    const existing = await Role.findOne({ where: { slug }, transaction: t });
    if (existing) {
      await t.rollback();
      return res.status(400).json({ message: 'Role slug already exists' });
    }

    const role = await Role.create({ name, slug, description }, { transaction: t });
    if (Array.isArray(permissions) && permissions.length > 0) {
      await Permission.bulkCreate(
        permissions.map((permission) => ({
          role_id: role.id,
          module: permission.module,
          can_view: !!permission.can_view,
          can_create: !!permission.can_create,
          can_edit: !!permission.can_edit,
          can_delete: !!permission.can_delete,
        })),
        { transaction: t }
      );
    }

    await t.commit();
    const createdRole = await Role.findByPk(role.id, { include: [{ model: Permission, as: 'permissions' }] });
    res.status(201).json({ message: 'Role created', role: createdRole });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateRole = async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) return res.status(404).json({ message: 'Role not found' });
    if (role.slug === 'super_admin') return res.status(400).json({ message: 'Super Admin role cannot be modified' });

    const { name, description } = req.body;
    if (name) role.name = name;
    if (description !== undefined) role.description = description;
    await role.save();

    const updatedRole = await Role.findByPk(role.id, { include: [{ model: Permission, as: 'permissions' }] });
    res.json({ message: 'Role updated', role: updatedRole });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.deleteRole = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const role = await Role.findByPk(req.params.id, { transaction: t });
    if (!role) {
      await t.rollback();
      return res.status(404).json({ message: 'Role not found' });
    }
    if (['super_admin', 'admin'].includes(role.slug)) {
      await t.rollback();
      return res.status(400).json({ message: 'System roles cannot be deleted' });
    }

    const usersCount = await User.count({ where: { role_id: role.id }, transaction: t });
    if (usersCount > 0) {
      await t.rollback();
      return res.status(400).json({ message: 'Cannot delete role assigned to users' });
    }

    await Permission.destroy({ where: { role_id: role.id }, transaction: t });
    await role.destroy({ transaction: t });
    await t.commit();
    res.json({ message: 'Role deleted' });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

exports.updateRolePermissions = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const role = await Role.findByPk(req.params.id, { transaction: t });
    if (!role) {
      await t.rollback();
      return res.status(404).json({ message: 'Role not found' });
    }
    if (role.slug === 'super_admin') {
      await t.rollback();
      return res.status(400).json({ message: 'Super Admin permissions cannot be modified' });
    }

    const permissionMatrix = req.body.permissions || {};
    const modules = Object.keys(permissionMatrix);
    if (!modules.length) {
      await t.rollback();
      return res.status(400).json({ message: 'No permissions payload provided' });
    }

    await Permission.destroy({ where: { role_id: role.id }, transaction: t });
    await Permission.bulkCreate(
      modules.map((moduleName) => ({
        role_id: role.id,
        module: moduleName,
        can_view: !!permissionMatrix[moduleName]?.can_view,
        can_create: !!permissionMatrix[moduleName]?.can_create,
        can_edit: !!permissionMatrix[moduleName]?.can_edit,
        can_delete: !!permissionMatrix[moduleName]?.can_delete,
      })),
      { transaction: t }
    );

    await t.commit();
    const updatedRole = await Role.findByPk(role.id, { include: [{ model: Permission, as: 'permissions' }] });
    res.json({ message: 'Permissions updated', role: updatedRole });
  } catch (error) {
    await t.rollback();
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
