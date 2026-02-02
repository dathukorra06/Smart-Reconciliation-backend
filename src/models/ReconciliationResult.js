const mongoose = require('mongoose');

const reconciliationResultSchema = new mongoose.Schema({
  uploadJobId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'UploadJob',
    required: true
  },
  uploadedRecordId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Record',
    required: true
  },
  systemRecordId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Record',
    required: true
  },
  matchStatus: {
    type: String,
    enum: {
      values: ['matched', 'partially_matched', 'not_matched', 'duplicate'],
      message: 'Match status must be either matched, partially_matched, not_matched, or duplicate'
    },
    required: true
  },
  mismatchedFields: {
    type: [String],
    default: []
  },
  variancePercentage: {
    type: Number,
    min: 0,
    max: 100
  },
  notes: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// Index for efficient querying
reconciliationResultSchema.index({ uploadJobId: 1 });
reconciliationResultSchema.index({ uploadedRecordId: 1 });
reconciliationResultSchema.index({ systemRecordId: 1 });
reconciliationResultSchema.index({ matchStatus: 1 });
reconciliationResultSchema.index({ createdAt: -1 });

module.exports = mongoose.model('ReconciliationResult', reconciliationResultSchema);