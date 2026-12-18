const AuditLog = require('../models/AuditLog');

function record({ entityType = 'flag', entityKey, action, before = null, after = null, actor }) {
  return AuditLog.create({ entityType, entityKey, action, before, after, actor });
}

module.exports = { record };
