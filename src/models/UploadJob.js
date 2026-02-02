const mongoose = require('mongoose');

const uploadJobSchema = new mongoose.Schema({
  fileName: {
    type: String,
    required: [true, 'File name is required'],
    trim: true
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  status: {
    type: String,
    enum: {
      values: ['processing', 'completed', 'failed'],
      message: 'Status must be either processing, completed, or failed'
    },
    default: 'processing',
    required: true
  },
  totalRecords: {
    type: Number,
    default: 0
  },
  processedRecords: {
    type: Number,
    default: 0
  },
  errorMessage: {
    type: String
  },
  columnMapping: {
    type: Object,
    default: {}
  },
  fileHash: {
    type: String,
    required: [true, 'File hash is required'],
    unique: true,
    index: true
  },
  fileType: {
    type: String,
    enum: ['csv', 'xlsx', 'xls'],
    required: true
  },
  fileSize: {
    type: Number,
    required: true
  }
}, {
  timestamps: true
});

// Index for efficient querying
uploadJobSchema.index({ uploadedBy: 1, createdAt: -1 });
uploadJobSchema.index({ status: 1 });
uploadJobSchema.index({ createdAt: -1 });

module.exports = mongoose.model('UploadJob', uploadJobSchema);