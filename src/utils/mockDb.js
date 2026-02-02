// Mock database implementation for development without MongoDB
let mockUsers = [];
let mockUploadJobs = [];
let mockRecords = [];
let mockReconciliationResults = [];
let mockAuditLogs = [];

let userIdCounter = 1;
let uploadJobIdCounter = 1;
let recordIdCounter = 1;
let reconciliationResultIdCounter = 1;
let auditLogIdCounter = 1;

// Helper function to generate ID
const generateId = (counter) => `mock_${counter}`;

// Mock User model
const MockUserModel = {
  create: async (data) => {
    const user = {
      _id: generateId(userIdCounter++),
      ...data,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    mockUsers.push(user);
    return user;
  },

  findOne: async (query) => {
    for (const user of mockUsers) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (user[key] !== value && !(user[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) return user;
    }
    return null;
  },

  findById: async (id) => {
    return mockUsers.find(u => u._id === id) || null;
  },

  findByIdAndUpdate: async (id, update, options = {}) => {
    const index = mockUsers.findIndex(u => u._id === id);
    if (index === -1) return null;

    const user = mockUsers[index];
    const updatedUser = { ...user, ...update };
    
    if (options.new) {
      mockUsers[index] = updatedUser;
      return updatedUser;
    } else {
      mockUsers[index] = updatedUser;
      return user;
    }
  },

  find: async (query = {}) => {
    if (Object.keys(query).length === 0) return [...mockUsers];
    
    const results = [];
    for (const user of mockUsers) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (user[key] !== value && !(user[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) results.push(user);
    }
    return results;
  },

  countDocuments: async (query = {}) => {
    if (Object.keys(query).length === 0) return mockUsers.length;
    
    let count = 0;
    for (const user of mockUsers) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (user[key] !== value && !(user[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) count++;
    }
    return count;
  }
};

// Mock UploadJob model
const MockUploadJobModel = {
  create: async (data) => {
    const job = {
      _id: generateId(uploadJobIdCounter++),
      ...data,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    mockUploadJobs.push(job);
    return job;
  },

  findById: async (id) => {
    return mockUploadJobs.find(j => j._id === id) || null;
  },

  findByIdAndUpdate: async (id, update, options = {}) => {
    const index = mockUploadJobs.findIndex(j => j._id === id);
    if (index === -1) return null;

    const job = mockUploadJobs[index];
    const updatedJob = { ...job, ...update };
    
    if (options.new) {
      mockUploadJobs[index] = updatedJob;
      return updatedJob;
    } else {
      mockUploadJobs[index] = updatedJob;
      return job;
    }
  },

  find: async (query = {}) => {
    if (Object.keys(query).length === 0) return [...mockUploadJobs];
    
    const results = [];
    for (const job of mockUploadJobs) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (job[key] !== value && !(job[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) results.push(job);
    }
    return results;
  },

  countDocuments: async (query = {}) => {
    if (Object.keys(query).length === 0) return mockUploadJobs.length;
    
    let count = 0;
    for (const job of mockUploadJobs) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (job[key] !== value && !(job[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) count++;
    }
    return count;
  }
};

// Mock Record model
const MockRecordModel = {
  create: async (data) => {
    const record = {
      _id: generateId(recordIdCounter++),
      ...data,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    mockRecords.push(record);
    return record;
  },

  insertMany: async (records) => {
    const insertedRecords = records.map(record => ({
      _id: generateId(recordIdCounter++),
      ...record,
      createdAt: new Date(),
      updatedAt: new Date()
    }));
    mockRecords.push(...insertedRecords);
    return insertedRecords;
  },

  findById: async (id) => {
    return mockRecords.find(r => r._id === id) || null;
  },

  find: async (query = {}) => {
    if (Object.keys(query).length === 0) return [...mockRecords];
    
    const results = [];
    for (const record of mockRecords) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (key === 'uploadJobId' && record.uploadJobId?.toString() !== value?.toString()) {
          match = false;
          break;
        } else if (key !== 'uploadJobId' && record[key] !== value) {
          match = false;
          break;
        }
      }
      if (match) results.push(record);
    }
    return results;
  },

  aggregate: async (pipeline) => {
    // Simplified aggregation implementation for common use cases
    if (pipeline.length === 1 && pipeline[0].$match && pipeline[1]?.$group) {
      const matchQuery = pipeline[0].$match;
      let filteredRecords = [...mockRecords];
      
      if (matchQuery.uploadJobId) {
        filteredRecords = filteredRecords.filter(r => r.uploadJobId?.toString() === matchQuery.uploadJobId?.toString());
      }
      if (matchQuery.isSystemRecord !== undefined) {
        filteredRecords = filteredRecords.filter(r => r.isSystemRecord === matchQuery.isSystemRecord);
      }
      
      const groupOp = pipeline[1].$group;
      const idField = groupOp._id;
      
      if (idField === '$isSystemRecord') {
        const grouped = {};
        for (const record of filteredRecords) {
          const key = record.isSystemRecord;
          if (!grouped[key]) {
            grouped[key] = { _id: key, count: 0, totalAmount: 0 };
          }
          grouped[key].count++;
          grouped[key].totalAmount += record.amount;
        }
        return Object.values(grouped);
      }
    }
    
    // Default case - return empty array for complex aggregations
    return [];
  },

  countDocuments: async (query = {}) => {
    if (Object.keys(query).length === 0) return mockRecords.length;
    
    let count = 0;
    for (const record of mockRecords) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (key === 'uploadJobId' && record.uploadJobId?.toString() !== value?.toString()) {
          match = false;
          break;
        } else if (key !== 'uploadJobId' && record[key] !== value) {
          match = false;
          break;
        }
      }
      if (match) count++;
    }
    return count;
  }
};

// Mock ReconciliationResult model
const MockReconciliationResultModel = {
  create: async (data) => {
    const result = {
      _id: generateId(reconciliationResultIdCounter++),
      ...data,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    mockReconciliationResults.push(result);
    return result;
  },

  findById: async (id) => {
    return mockReconciliationResults.find(r => r._id === id) || null;
  },

  findByIdAndUpdate: async (id, update, options = {}) => {
    const index = mockReconciliationResults.findIndex(r => r._id === id);
    if (index === -1) return null;

    const result = mockReconciliationResults[index];
    const updatedResult = { ...result, ...update };
    
    if (options.new) {
      mockReconciliationResults[index] = updatedResult;
      return updatedResult;
    } else {
      mockReconciliationResults[index] = updatedResult;
      return result;
    }
  },

  find: async (query = {}) => {
    if (Object.keys(query).length === 0) return [...mockReconciliationResults];
    
    const results = [];
    for (const result of mockReconciliationResults) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (result[key] !== value && !(result[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) results.push(result);
    }
    return results;
  },

  aggregate: async (pipeline) => {
    // Simplified aggregation for reconciliation results
    if (pipeline.length === 1 && pipeline[0].$group) {
      const groupOp = pipeline[0].$group;
      const idField = groupOp._id;
      
      if (idField === '$matchStatus') {
        const grouped = {};
        for (const result of mockReconciliationResults) {
          const key = result.matchStatus;
          if (key) {
            if (!grouped[key]) {
              grouped[key] = { _id: key, count: 0 };
            }
            grouped[key].count++;
          }
        }
        return Object.values(grouped);
      }
    }
    
    return [];
  },

  countDocuments: async (query = {}) => {
    if (Object.keys(query).length === 0) return mockReconciliationResults.length;
    
    let count = 0;
    for (const result of mockReconciliationResults) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (result[key] !== value && !(result[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) count++;
    }
    return count;
  }
};

// Mock AuditLog model
const MockAuditLogModel = {
  create: async (data) => {
    const log = {
      _id: generateId(auditLogIdCounter++),
      ...data,
      timestamp: data.timestamp || new Date(),
      createdAt: new Date()
    };
    mockAuditLogs.push(log);
    return log;
  },

  find: async (query = {}) => {
    if (Object.keys(query).length === 0) return [...mockAuditLogs];
    
    const results = [];
    for (const log of mockAuditLogs) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (key === 'timestamp') {
          // Handle date range queries
          if (value.$gte && new Date(log.timestamp) < new Date(value.$gte)) {
            match = false;
            break;
          }
          if (value.$lte && new Date(log.timestamp) > new Date(value.$lte)) {
            match = false;
            break;
          }
        } else if (log[key] !== value && !(log[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) results.push(log);
    }
    return results;
  },

  countDocuments: async (query = {}) => {
    if (Object.keys(query).length === 0) return mockAuditLogs.length;
    
    let count = 0;
    for (const log of mockAuditLogs) {
      let match = true;
      for (const [key, value] of Object.entries(query)) {
        if (key === 'timestamp') {
          // Handle date range queries
          if (value.$gte && new Date(log.timestamp) < new Date(value.$gte)) {
            match = false;
            break;
          }
          if (value.$lte && new Date(log.timestamp) > new Date(value.$lte)) {
            match = false;
            break;
          }
        } else if (log[key] !== value && !(log[key]?.toString() === value?.toString())) {
          match = false;
          break;
        }
      }
      if (match) count++;
    }
    return count;
  }
};

// Override the actual models with mock models when MongoDB is not available
const initMockDb = () => {
  console.log('Initializing mock database for development...');
  
  // Dynamically override the exports of the model files
  const path = require('path');
  const Module = require('module');
  
  // Store original require to prevent circular issues
  const originalRequire = Module.prototype.require;
  
  // Override model requires
  Module.prototype.require = function(request) {
    const resolvedPath = this.resolveFilename(request, this);
    
    if (resolvedPath.includes('models/User')) {
      return MockUserModel;
    } else if (resolvedPath.includes('models/UploadJob')) {
      return MockUploadJobModel;
    } else if (resolvedPath.includes('models/Record')) {
      return MockRecordModel;
    } else if (resolvedPath.includes('models/ReconciliationResult')) {
      return MockReconciliationResultModel;
    } else if (resolvedPath.includes('models/AuditLog')) {
      return MockAuditLogModel;
    }
    
    // Otherwise use original require
    return originalRequire.call(this, request);
  };
};

module.exports = { initMockDb };