const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const { 
  getAuditTrailByRecordId, 
  getAllAuditLogs 
} = require('../controllers/auditController');

// Apply protect middleware to all routes
router.use(protect);

router.route('/:recordId')
  .get(getAuditTrailByRecordId);

router.route('/logs')
  .get(authorize('admin'), getAllAuditLogs);

module.exports = router;