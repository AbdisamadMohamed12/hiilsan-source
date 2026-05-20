const { AuditLog } = require('../models');

const logAction = async (userId, action, model, recordId, oldValues, newValues, req) => {
  try {
    await AuditLog.create({
      user_id: userId,
      action,
      model,
      record_id: recordId,
      old_values: oldValues ? JSON.stringify(oldValues) : null,
      new_values: newValues ? JSON.stringify(newValues) : null,
      ip_address: req?.ip || null,
      user_agent: req?.headers?.['user-agent'] || null,
    });
  } catch (e) {
    console.error('Audit log error:', e.message);
  }
};

module.exports = { logAction };
