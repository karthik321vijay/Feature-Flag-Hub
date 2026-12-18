const mongoose = require('mongoose');

// Append-only: the API never exposes update or delete for audit entries.
const auditLogSchema = new mongoose.Schema(
  {
    entityType: { type: String, enum: ['flag', 'apikey'], required: true },
    entityKey: { type: String, required: true, index: true },
    action: { type: String, required: true }, // CREATE, UPDATE_ENV, KILL, ARCHIVE, DELETE ...
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    actor: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
