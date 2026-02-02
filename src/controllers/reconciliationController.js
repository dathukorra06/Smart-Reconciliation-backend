const mongoose = require('mongoose');
const UploadJob = require('../models/UploadJob');
const Record = require('../models/Record');
const ReconciliationResult = require('../models/ReconciliationResult');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');

// @desc    Get dashboard statistics
// @route   GET /api/reconciliation/dashboard
// @access  Private
exports.getDashboardStats = async (req, res) => {
  try {
    const { startDate, endDate, status, uploadedBy } = req.query;

    // Build date filter
    const dateFilter = {};
    if (startDate) dateFilter.createdAt = { $gte: new Date(startDate) };
    if (endDate) {
      dateFilter.createdAt = dateFilter.createdAt || {};
      dateFilter.createdAt.$lte = new Date(endDate);
    }

    // Build upload job filter
    const uploadJobFilter = { ...dateFilter };
    if (status) uploadJobFilter.status = status;
    if (uploadedBy) uploadJobFilter.uploadedBy = uploadedBy;

    // Get upload job stats
    const uploadJobStats = await UploadJob.aggregate([
      {
        $match: uploadJobFilter
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get reconciliation stats (filtered by upload jobs if needed)
    let reconciliationFilter = { ...dateFilter };
    if (uploadedBy || status) {
      // Get upload job IDs that match our filters
      const matchingUploadJobs = await UploadJob.find(uploadJobFilter, '_id');
      const uploadJobIds = matchingUploadJobs.map(job => job._id);
      reconciliationFilter.uploadJobId = { $in: uploadJobIds };
    }

    const reconciliationStats = await ReconciliationResult.aggregate([
      {
        $match: reconciliationFilter
      },
      {
        $group: {
          _id: '$matchStatus',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get record counts (filtered by upload jobs if needed)
    let recordFilter = { isSystemRecord: false };
    if (uploadedBy || status) {
      const matchingUploadJobs = await UploadJob.find(uploadJobFilter, '_id');
      const uploadJobIds = matchingUploadJobs.map(job => job._id);
      recordFilter.uploadJobId = { $in: uploadJobIds };
    } else if (startDate || endDate) {
      // For date filtering without user/status filters, we need to get upload jobs by date first
      const matchingUploadJobs = await UploadJob.find(dateFilter, '_id');
      const uploadJobIds = matchingUploadJobs.map(job => job._id);
      recordFilter.uploadJobId = { $in: uploadJobIds };
    }

    const recordStats = await Record.aggregate([
      {
        $match: recordFilter
      },
      {
        $group: {
          _id: null,
          totalRecords: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      }
    ]);

    // Get recent activity (filtered by upload jobs if needed)
    let recentActivityFilter = {};
    if (uploadedBy || status) {
      const matchingUploadJobs = await UploadJob.find(uploadJobFilter, '_id');
      const uploadJobIds = matchingUploadJobs.map(job => job._id);
      recentActivityFilter.uploadJobId = { $in: uploadJobIds };
    } else if (startDate || endDate) {
      const matchingUploadJobs = await UploadJob.find(dateFilter, '_id');
      const uploadJobIds = matchingUploadJobs.map(job => job._id);
      recentActivityFilter.uploadJobId = { $in: uploadJobIds };
    }

    const recentActivity = await ReconciliationResult.find(recentActivityFilter)
      .populate('uploadedRecordId', 'transactionId amount')
      .populate('systemRecordId', 'transactionId amount')
      .sort({ createdAt: -1 })
      .limit(10);

    res.status(200).json({
      success: true,
      data: {
        uploadJobs: uploadJobStats.reduce((acc, stat) => {
          acc[stat._id] = stat.count;
          return acc;
        }, {}),
        reconciliation: reconciliationStats.reduce((acc, stat) => {
          acc[stat._id] = stat.count;
          return acc;
        }, {}),
        records: recordStats[0] || { totalRecords: 0, totalAmount: 0 },
        recentActivity
      }
    });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching dashboard statistics',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Get reconciliation results
// @route   GET /api/reconciliation/results
// @access  Private
exports.getReconciliationResults = async (req, res) => {
  try {
    const {
      matchStatus,
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      search // Added search
    } = req.query;

    // Build filter object
    const filter = {};
    if (matchStatus) filter.matchStatus = matchStatus;

    if (search) {
      const uploadJobFilter = {
        $or: [
          { fileName: { $regex: search, $options: 'i' } }
        ]
      };

      if (mongoose.Types.ObjectId.isValid(search)) {
        uploadJobFilter.$or.push({ _id: search });
      }

      const matchingJobs = await UploadJob.find(uploadJobFilter).select('_id');
      const jobIds = matchingJobs.map(job => job._id);

      filter.uploadJobId = { $in: jobIds };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const results = await ReconciliationResult.find(filter)
      .populate('uploadedRecordId', 'transactionId amount referenceNumber date')
      .populate('systemRecordId', 'transactionId amount referenceNumber date')
      .populate('uploadJobId', 'fileName')
      .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await ReconciliationResult.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: {
        results,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / parseInt(limit)),
          totalItems: total,
          hasNext: skip + results.length < total,
          hasPrev: parseInt(page) > 1
        }
      }
    });
  } catch (error) {
    console.error('Get reconciliation results error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching reconciliation results',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Update reconciliation result
// @route   PUT /api/reconciliation/results/:id
// @access  Private
exports.updateReconciliationResult = async (req, res) => {
  try {
    const { id } = req.params;
    const { matchStatus, notes } = req.body;

    // Find the reconciliation result
    const reconciliationResult = await ReconciliationResult.findById(id);
    if (!reconciliationResult) {
      return res.status(404).json({
        success: false,
        message: 'Reconciliation result not found'
      });
    }

    // Get the original values for audit logging
    const originalValues = {
      matchStatus: reconciliationResult.matchStatus,
      notes: reconciliationResult.notes
    };

    // Update the reconciliation result
    const updatedResult = await ReconciliationResult.findByIdAndUpdate(
      id,
      { matchStatus, notes },
      { new: true, runValidators: true }
    );

    // Log the change in audit trail
    await AuditLog.create({
      recordId: reconciliationResult.uploadedRecordId,
      action: 'update',
      userId: req.user._id,
      oldValue: originalValues,
      newValue: { matchStatus, notes },
      changedFields: ['matchStatus', 'notes'],
      source: 'manual'
    });

    res.status(200).json({
      success: true,
      message: 'Reconciliation result updated successfully',
      data: updatedResult
    });
  } catch (error) {
    console.error('Update reconciliation result error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating reconciliation result',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};