const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const { 
  getAllUsers, 
  getUserById, 
  updateUserRole, 
  deactivateUser,
  activateUser,
  getReconciliationRules,
  updateReconciliationRules
} = require('../controllers/adminController');

// Apply protect middleware to all routes
router.use(protect);

// Only admins can access admin routes
router.use(authorize('admin'));

router.route('/users')
  .get(getAllUsers);

router.route('/users/:id')
  .get(getUserById)
  .put(updateUserRole)
  .delete(deactivateUser);

router.route('/users/:id/activate')
  .put(activateUser);

router.route('/reconciliation/rules')
  .get(getReconciliationRules)
  .put(updateReconciliationRules);

module.exports = router;