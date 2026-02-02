const AuditLog = require('../models/AuditLog');
const Record = require('../models/Record');
const User = require('../models/User');
const UploadJob = require('../models/UploadJob');

// @desc    Get audit trail for a record
// @route   GET /api/audit/:recordId
// @access  Private
exports.getAuditTrailByRecordId = async (req, res) => {
  try {
    const { recordId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    // Verify the record exists and user has access
    const record = await Record.findById(recordId);
    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Record not found'
      });
    }

    // For non-admin users, check if they can access this record
    if (req.user.role !== 'admin') {
      // For uploaded records, check if user uploaded the job
      if (!record.isSystemRecord && record.uploadJobId) {
        const uploadJob = await UploadJob.findById(record.uploadJobId);
        if (uploadJob && uploadJob.uploadedBy.toString() !== req.user._id.toString()) {
          return res.status(403).json({
            success: false,
            message: 'Not authorized to access this record\'s audit trail'
          });
        }
      }
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const auditLogs = await AuditLog.find({ recordId })
      .populate('userId', 'name email role')
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await AuditLog.countDocuments({ recordId });

    res.status(200).json({
      success: true,
      data: {
        auditTrail: auditLogs,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / parseInt(limit)),
          totalItems: total,
          hasNext: skip + auditLogs.length < total,
          hasPrev: parseInt(page) > 1
        }
      }
    });
  } catch (error) {
    console.error('Get audit trail error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching audit trail',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Get all audit logs (admin only)
// @route   GET /api/audit/logs
// @access  Private/Admin
exports.getAllAuditLogs = async (req, res) => {
  try {
    const { 
      userId, 
      action, 
      source, 
      startDate, 
      endDate, 
      uploadJobId,
      page = 1, 
      limit = 10 
    } = req.query;

    // Build filter object
    const filter = {};
    if (userId) filter.userId = userId;
    if (action) filter.action = action;
    if (source) filter.source = source;

    // Add date range filter
    if (startDate || endDate) {
      filter.timestamp = {};
      if (startDate) filter.timestamp.$gte = new Date(startDate);
      if (endDate) filter.timestamp.$lte = new Date(endDate);
    }

    // Handle upload job filtering
    let recordIds = null;
    if (uploadJobId) {
      // Get all records for this upload job
      const records = await Record.find({ uploadJobId });
      recordIds = records.map(record => record._id);
      
      // If no records found for this upload job, return empty results
      if (recordIds.length === 0) {
        return res.status(200).json({
          success: true,
          data: {
            auditLogs: [],
            pagination: {
              currentPage: parseInt(page),
              totalPages: 0,
              totalItems: 0,
              hasNext: false,
              hasPrev: false
            }
          }
        });
      }
      
      filter.recordId = { $in: recordIds };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const auditLogs = await AuditLog.find(filter)
      .populate('userId', 'name email role')
      .populate('recordId', 'transactionId amount referenceNumber uploadJobId')
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await AuditLog.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: {
        auditLogs,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / parseInt(limit)),
          totalItems: total,
          hasNext: skip + auditLogs.length < total,
          hasPrev: parseInt(page) > 1
        }
      }
    });
  } catch (error) {
    console.error('Get all audit logs error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching audit logs',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};