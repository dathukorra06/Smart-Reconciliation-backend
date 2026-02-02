const mongoose = require('mongoose');

const recordSchema = new mongoose.Schema({
  uploadJobId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'UploadJob',
    index: true,
    required: function() {
      return !this.isSystemRecord;
    }
  },
  transactionId: {
    type: String,
    trim: true,
    index: true,
    required: [true, 'Transaction ID is required']
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0, 'Amount cannot be negative']
  },
  referenceNumber: {
    type: String,
    trim: true,
    index: true
  },
  date: {
    type: Date,
    required: [true, 'Date is required']
  },
  additionalData: {
    type: Object,
    default: {}
  },
  isSystemRecord: {
    type: Boolean,
    default: false,
    index: true
  }
}, {
  timestamps: true
});

// Index for efficient querying
recordSchema.index({ uploadJobId: 1, createdAt: -1 });
recordSchema.index({ transactionId: 1, isSystemRecord: 1 });
recordSchema.index({ referenceNumber: 1, isSystemRecord: 1 });
recordSchema.index({ date: -1 });
recordSchema.index({ isSystemRecord: 1 });

module.exports = mongoose.model('Record', recordSchema);