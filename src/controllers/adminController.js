const User = require('../models/User');
const fs = require('fs');
const path = require('path');

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Private/Admin
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find({}).select('-password');
    
    res.status(200).json({
      success: true,
      data: users
    });
  } catch (error) {
    console.error('Get all users error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching users',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Get user by ID
// @route   GET /api/admin/users/:id
// @access  Private/Admin
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching user',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Update user role
// @route   PUT /api/admin/users/:id
// @access  Private/Admin
exports.updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    
    // Validate role
    const validRoles = ['admin', 'analyst', 'viewer'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: `Invalid role. Must be one of: ${validRoles.join(', ')}`
      });
    }
    
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true, runValidators: true }
    ).select('-password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    res.status(200).json({
      success: true,
      message: 'User role updated successfully',
      data: user
    });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating user role',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Deactivate user
// @route   DELETE /api/admin/users/:id
// @access  Private/Admin
exports.deactivateUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    ).select('-password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    res.status(200).json({
      success: true,
      message: 'User deactivated successfully',
      data: user
    });
  } catch (error) {
    console.error('Deactivate user error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deactivating user',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Activate user
// @route   PUT /api/admin/users/:id/activate
// @access  Private/Admin
exports.activateUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive: true },
      { new: true }
    ).select('-password');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    res.status(200).json({
      success: true,
      message: 'User activated successfully',
      data: user
    });
  } catch (error) {
    console.error('Activate user error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error activating user',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Get reconciliation rules
// @route   GET /api/admin/reconciliation/rules
// @access  Private/Admin
exports.getReconciliationRules = (req, res) => {
  try {
    const rulesPath = path.join(__dirname, '../config/reconciliationRules.js');
    const rulesContent = fs.readFileSync(rulesPath, 'utf8');
    
    // Extract the configuration object from the file
    const configStart = rulesContent.indexOf('module.exports = {');
    const configEnd = rulesContent.lastIndexOf('};') + 2;
    const configStr = rulesContent.substring(configStart, configEnd);
    
    // Evaluate the config object
    const fn = new Function('module', 'exports', configStr);
    const module = { exports: {} };
    fn(module, module.exports);
    
    res.status(200).json({
      success: true,
      data: module.exports
    });
  } catch (error) {
    console.error('Get reconciliation rules error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error fetching reconciliation rules',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};

// @desc    Update reconciliation rules
// @route   PUT /api/admin/reconciliation/rules
// @access  Private/Admin
exports.updateReconciliationRules = (req, res) => {
  try {
    const newRules = req.body;
    
    // Validate the new rules structure
    const requiredKeys = ['exactMatch', 'partialMatch', 'duplicateDetection', 'unmatched', 'thresholds', 'advanced'];
    const missingKeys = requiredKeys.filter(key => !(key in newRules));
    
    if (missingKeys.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required configuration keys: ${missingKeys.join(', ')}`
      });
    }
    
    // Format the new configuration as JavaScript code
    const newConfig = `/**
 * Reconciliation Rules Configuration
 * This file contains configurable rules for the reconciliation engine
 */

module.exports = ${JSON.stringify(newRules, null, 2)};
`;
    
    const rulesPath = path.join(__dirname, '../config/reconciliationRules.js');
    fs.writeFileSync(rulesPath, newConfig);
    
    res.status(200).json({
      success: true,
      message: 'Reconciliation rules updated successfully',
      data: newRules
    });
  } catch (error) {
    console.error('Update reconciliation rules error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating reconciliation rules',
      error: process.env.NODE_ENV === 'development' ? error.message : {}
    });
  }
};