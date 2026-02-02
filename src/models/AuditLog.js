const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  recordId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Record',
    required: true,
    index: true
  },
  action: {
    type: String,
    enum: {
      values: ['create', 'update', 'delete', 'reconcile'],
      message: 'Action must be either create, update, delete, or reconcile'
    },
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  oldValue: {
    type: Object,
    default: null
  },
  newValue: {
    type: Object,
    default: null
  },
  changedFields: {
    type: [String],
    default: []
  },
  source: {
    type: String,
    enum: {
      values: ['upload', 'manual', 'system'],
      message: 'Source must be either upload, manual, or system'
    },
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: false // We don't want updatedAt for audit logs
});

// Index for efficient querying
auditLogSchema.index({ recordId: 1, timestamp: -1 });
auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1 });
auditLogSchema.index({ source: 1 });
auditLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);