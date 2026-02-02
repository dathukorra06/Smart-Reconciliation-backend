const Queue = require('bull');
const Redis = require('redis');
const UploadJob = require('../models/UploadJob');
const Record = require('../models/Record');
const AuditLog = require('../models/AuditLog');
const xlsx = require('xlsx');
const csvParser = require('csv-parser');
const fs = require('fs');
const path = require('path');
const ReconciliationService = require('./reconciliationService');

// Create Redis client
let redisClient;
let processUploadQueue;

try {
  if (process.env.REDIS_URL) {
    redisClient = Redis.createClient({
      url: process.env.REDIS_URL
    });
  } else {
    redisClient = Redis.createClient({ legacyMode: true }); // Uses default localhost:6379
  }

  // Initialize queues
  processUploadQueue = new Queue('processUpload', {
    createClient: function (type) {
      switch (type) {
        case 'client':
        case 'subscriber':
          return redisClient.duplicate();
        case 'bclient':
          return redisClient.duplicate();
        default:
          return redisClient.duplicate();
      }
    }
  });
} catch (error) {
  console.warn('Redis not available, using memory-based queue processing:', error.message);
  // Fallback to a simpler in-memory approach for development
  processUploadQueue = {
    add: async (jobName, data) => {
      // Simulate adding a job by processing immediately
      try {
        await processUploadJobWorker(data);
        return { success: true };
      } catch (err) {
        throw err;
      }
    },
    getWaiting: async () => [],
    getActive: async () => [],
    getCompleted: async () => [],
    getFailed: async () => []
  };
}

// Define the worker function separately for fallback
async function processUploadJobWorker(jobData) {
  const { uploadJobId } = jobData;

  try {
    console.log(`Processing upload job: ${uploadJobId}`);

    // Get upload job
    const uploadJob = await UploadJob.findById(uploadJobId);
    if (!uploadJob) {
      throw new Error(`Upload job ${uploadJobId} not found`);
    }

    // Update job status to processing
    await UploadJob.findByIdAndUpdate(uploadJobId, { status: 'processing' });

    const filePath = path.join(__dirname, '../../uploads', `${uploadJobId}.${uploadJob.fileType}`);

    if (!fs.existsSync(filePath)) {
      throw new Error(`File for upload job ${uploadJobId} not found`);
    }

    // Parse file based on type
    let parsedData;
    if (uploadJob.fileType === 'csv') {
      parsedData = await parseCsvFile(filePath);
    } else {
      parsedData = await parseExcelFile(filePath);
    }

    // Debug logging
    console.log(`Parsed data for job ${uploadJobId}:`, parsedData);
    console.log(`First few rows:`, parsedData.slice(0, 3));
    console.log(`Column mapping:`, uploadJob.columnMapping);

    // Process records
    const totalRecords = parsedData.length;
    let processedRecords = 0;

    // Update job with total records
    await UploadJob.findByIdAndUpdate(uploadJobId, { totalRecords });

    // Process in batches to avoid memory issues
    const batchSize = 1000;
    for (let i = 0; i < parsedData.length; i += batchSize) {
      const batch = parsedData.slice(i, i + batchSize);

      // Transform and save records
      const records = batch.map(row => transformRowToRecord(row, uploadJob.columnMapping, uploadJobId));

      // Save records to database
      await Record.insertMany(records);

      // Update processed count
      processedRecords += batch.length;
      await UploadJob.findByIdAndUpdate(uploadJobId, { processedRecords });

      // Log progress
      console.log(`Processed ${processedRecords}/${totalRecords} records for job ${uploadJobId}`);
    }

    // NEW: Trigger Reconciliation Process
    await ReconciliationService.reconcileUploadJob(uploadJobId);

    // Update job status to completed
    await UploadJob.findByIdAndUpdate(uploadJobId, {
      status: 'completed',
      processedRecords: totalRecords
    });

    console.log(`Completed processing upload job: ${uploadJobId}`);

    return { success: true, processedRecords, totalRecords };
  } catch (error) {
    console.error(`Error processing upload job ${uploadJobId}:`, error);

    // Update job status to failed
    await UploadJob.findByIdAndUpdate(uploadJobId, {
      status: 'failed',
      errorMessage: error.message
    });

    throw error;
  }
}



// Helper function to parse CSV file
function parseCsvFile(filePath) {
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
function parseExcelFile(filePath) {
  const workbook = xlsx.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  return xlsx.utils.sheet_to_json(worksheet);
}

// Transform a row based on column mapping
function transformRowToRecord(row, columnMapping, uploadJobId) {
  // Debug logging
  console.log(`Transforming row:`, row);
  console.log(`Using column mapping:`, columnMapping);

  const record = {
    uploadJobId: uploadJobId,
    transactionId: row[columnMapping.transactionId] || '',
    amount: parseFloat(row[columnMapping.amount]) || 0,
    referenceNumber: row[columnMapping.referenceNumber] || '',
    date: new Date(row[columnMapping.date] || Date.now()),
    additionalData: {},
    isSystemRecord: false
  };

  console.log(`Transformed record:`, record);

  // Add any unmapped fields to additionalData
  Object.keys(row).forEach(key => {
    if (!Object.values(columnMapping).includes(key)) {
      record.additionalData[key] = row[key];
    }
  });

  return record;
}

// Service methods
module.exports = {
  addProcessUploadJob: async (uploadJobId) => {
    return await processUploadQueue.add('processUpload', { uploadJobId }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000
      }
    });
  },

  getQueueStatus: async () => {
    const waiting = await processUploadQueue.getWaiting();
    const active = await processUploadQueue.getActive();
    const completed = await processUploadQueue.getCompleted();
    const failed = await processUploadQueue.getFailed();

    return {
      waiting: waiting.length,
      active: active.length,
      completed: completed.length,
      failed: failed.length
    };
  }
};