const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const { 
  getDashboardStats, 
  getReconciliationResults, 
  updateReconciliationResult 
} = require('../controllers/reconciliationController');

// Apply protect middleware to all routes
router.use(protect);

router.route('/dashboard')
  .get(getDashboardStats);

// Get all reconciliation results (with optional filters)
router.route('/results')
  .get(getReconciliationResults);

// Update specific reconciliation result
router.route('/results/:id')
  .put(updateReconciliationResult);

module.exports = router;