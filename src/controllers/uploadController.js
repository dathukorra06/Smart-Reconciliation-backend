const UploadJob = require('../models/UploadJob');
const Record = require('../models/Record');
const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');
const csvParser = require('csv-parser');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const QueueService = require('../services/queueService');

// Set up uploads directory
const UPLOAD_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// @desc    Upload file for reconciliation
// @route   POST /api/uploads
// @access  Private
exports.uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    const { columnMapping } = req.body;
    if (!columnMapping) {
      return res.status(400).json({
        success: false,
        message: 'Column mapping is required'
      });
    }
    const file = req.file;

    // Validate file type
    const allowedTypes = ['.csv', '.xlsx', '.xls'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedTypes.includes(ext)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid file type. Only CSV, XLSX, and XLS files are allowed.'
      });
    }

    // Validate file size
    const maxSize = parseInt(process.env.MAX_FILE_SIZE) || 50 * 1024 * 1024; // 50MB default
    if (file.size > maxSize) {
      return res.status(400).json({
        success: false,
        message: `File size too large. Maximum allowed size is ${maxSize / 1024 / 1024}MB.`
      });
    }

    // Calculate file hash for idempotency - combining file content and column mapping
    const fileBuffer = fs.readFileSync(file.path);
    const parsedColumnMapping = JSON.parse(columnMapping);
    // Sort the column mapping keys to ensure consistent hash regardless of property order
    const sortedColumnMappingStr = JSON.stringify(Object.keys(parsedColumnMapping).sort().reduce((obj, key) => {
      obj[key] = parsedColumnMapping[key];
      return obj;
    }, {}));
    const fileHash = crypto.createHash('sha256').update(fileBuffer).update(sortedColumnMappingStr).digest('hex');

    // Check if file with same content and column mapping already exists
    const existingJob = await UploadJob.findOne({ fileHash });
    if (existingJob) {
      return res.status(409).json({
        success: false,
        message: 'File already processed with the same content and column mapping',
        data: {
          jobId: existingJob._id,
          status: existingJob.status
        }
      });
    }

    // Create upload job
    const uploadJob = await UploadJob.create({
      fileName: file.originalname,
      uploadedBy: req.user._id,
      status: 'processing',
      columnMapping: JSON.parse(columnMapping),
      fileHash,
      fileType: ext.substring(1), // Remove the dot
      fileSize: file.size
    });

    // Move file to permanent location
    const newFilePath = path.join(UPLOAD_DIR, `${uploadJob._id}${ext}`);
    fs.renameSync(file.path, newFilePath);

    // Add job to queue for processing
    await QueueService.addProcessUploadJob(uploadJob._id);

    res.status(200).json({
      success: true,
      message: 'File uploaded successfully and queued for processing',
      data: {
        jobId: uploadJob._id,
        status: uploadJob.status
      }
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during file upload',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Get all upload jobs
// @route   GET /api/uploads
// @access  Private
exports.getUploadJobs = async (req, res) => {
  try {
    const { status, startDate, endDate, page = 1, limit = 10 } = req.query;

    // Build filter object
    const filter = {};
    if (status) filter.status = status;
    if (req.user.role !== 'admin') {
      filter.uploadedBy = req.user._id;
    }

    // Add date range filter
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const uploadJobs = await UploadJob.find(filter)
      .populate('uploadedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await UploadJob.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: {
        uploadJobs,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / parseInt(limit)),
          totalItems: total,
          hasNext: skip + uploadJobs.length < total,
          hasPrev: parseInt(page) > 1
        }
      }
    });
  } catch (error) {
    console.error('Get upload jobs error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching upload jobs',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Get upload job by ID
// @route   GET /api/uploads/:id
// @access  Private
exports.getUploadJobById = async (req, res) => {
  try {
    const { id } = req.params;

    const uploadJob = await UploadJob.findById(id)
      .populate('uploadedBy', 'name email role');

    if (!uploadJob) {
      return res.status(404).json({
        success: false,
        message: 'Upload job not found'
      });
    }

    // Check authorization
    if (req.user.role !== 'admin' && uploadJob.uploadedBy._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this upload job'
      });
    }

    // Get statistics for this upload job
    const stats = await Record.aggregate([
      {
        $match: {
          uploadJobId: uploadJob._id
        }
      },
      {
        $group: {
          _id: '$isSystemRecord',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      }
    ]);

    const resultStats = await Record.aggregate([
      {
        $lookup: {
          from: 'reconciliationresults',
          localField: '_id',
          foreignField: 'uploadedRecordId',
          as: 'reconciliation'
        }
      },
      {
        $unwind: {
          path: '$reconciliation',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $group: {
          _id: '$reconciliation.matchStatus',
          count: { $sum: 1 }
        }
      }
    ]);

    res.status(200).json({
      success: true,
      data: {
        uploadJob,
        statistics: {
          records: stats.reduce((acc, stat) => {
            acc[stat._id ? 'systemRecords' : 'uploadedRecords'] = {
              count: stat.count,
              totalAmount: stat.totalAmount || 0
            };
            return acc;
          }, {}),
          reconciliation: resultStats.reduce((acc, stat) => {
            if (stat._id) acc[stat._id] = stat.count;
            return acc;
          }, {})
        }
      }
    });
  } catch (error) {
    console.error('Get upload job error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching upload job',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Get upload preview
// @route   GET /api/uploads/:id/preview
// @access  Private
exports.getUploadPreview = async (req, res) => {
  try {
    const { id } = req.params;

    const uploadJob = await UploadJob.findById(id);

    if (!uploadJob) {
      return res.status(404).json({
        success: false,
        message: 'Upload job not found'
      });
    }

    // Check authorization
    if (req.user.role !== 'admin' && uploadJob.uploadedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this upload job'
      });
    }

    const filePath = path.join(UPLOAD_DIR, `${id}.${uploadJob.fileType}`);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: 'Uploaded file not found'
      });
    }

    // Parse file based on type
    let previewData = [];
    if (uploadJob.fileType === 'csv') {
      previewData = await parseCsvFile(filePath);
    } else {
      previewData = await parseExcelFile(filePath);
    }

    // Return first 20 rows
    const previewRows = previewData.slice(0, 20);

    res.status(200).json({
      success: true,
      data: {
        preview: previewRows,
        totalRows: previewData.length,
        columns: previewData.length > 0 ? Object.keys(previewData[0]) : []
      }
    });
  } catch (error) {
    console.error('Get upload preview error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching upload preview',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// Helper function to parse CSV file
async function parseCsvFile(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];
    fs.createReadStream(filePath)
      .pipe(csvParser())
      .on('data', (data) => results.push(data))
      .on('end', () => resolve(results))
      .on('error', reject);
  });
}

// Helper function to parse Excel file
async function parseExcelFile(filePath) {
  const workbook = xlsx.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  return xlsx.utils.sheet_to_json(worksheet);
}