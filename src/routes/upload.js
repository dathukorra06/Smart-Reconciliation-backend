const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const {
  uploadFile,
  getUploadJobs,
  getUploadJobById,
  getUploadPreview
} = require('../controllers/uploadController');

// Apply protect middleware to all routes
router.use(protect);

router.route('/')
  .post(authorize('admin', 'analyst'), upload.single('file'), uploadFile)
  .get(authorize('admin', 'analyst'), getUploadJobs);

router.route('/:id')
  .get(authorize('admin', 'analyst', 'viewer'), getUploadJobById);

router.route('/:id/preview')
  .get(authorize('admin', 'analyst', 'viewer'), getUploadPreview);

module.exports = router;