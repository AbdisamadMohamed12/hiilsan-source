const jwt = require('jsonwebtoken');
const { User, Role, Permission } = require('../models');

// Authenticate JWT token
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'hiilsan_secret');
    const user = await User.findByPk(decoded.id, {
      include: [{ model: Role, as: 'role', include: [{ model: Permission, as: 'permissions' }] }],
      attributes: { exclude: ['password'] },
    });
    if (!user || user.status !== 'active') {
      return res.status(401).json({ message: 'User not found or inactive' });
    }
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token expired' });
    }
    return res.status(401).json({ message: 'Invalid token' });
  }
};

// Role-based access check
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Authentication required' });
    const roleSlug = req.user.role?.slug;
    if (roleSlug === 'super_admin') return next(); // super admin bypasses
    if (!roles.includes(roleSlug)) {
      return res.status(403).json({ message: 'Insufficient permissions' });
    }
    next();
  };
};

// Module permission check
const checkPermission = (module, action) => {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Authentication required' });
    if (req.user.role?.slug === 'super_admin') return next();
    const permissions = req.user.role?.permissions || [];
    const perm = permissions.find(p => p.module === module);
    if (!perm || !perm[`can_${action}`]) {
      return res.status(403).json({ message: `No ${action} permission for ${module}` });
    }
    next();
  };
};

module.exports = { authenticate, authorize, checkPermission };
