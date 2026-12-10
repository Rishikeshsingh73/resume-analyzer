const express = require('express');
const router = express.Router();
const { protect, isCandidate } = require('../middleware/authMiddleware');
const { uploadResumeMiddleware } = require('../middleware/uploadMiddleware');
const {
  getDashboardOverview,
  getProfile,
  updateProfile,
  uploadResume,
  getLatestResume,
  downloadMyResume,
  getResumeAnalysis,
  getRecommendedJobs,
  applyForJob,
  getApplications,
  getApplicationStatus,
  compareResumeWithJob
} = require('../controllers/candidateController');

// Apply protection and candidate role check to all routes in this router
router.use(protect, isCandidate);

router.get('/dashboard', getDashboardOverview);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);

router.post('/resume/upload', uploadResumeMiddleware, uploadResume);
router.get('/resume', getLatestResume);
router.get('/resume/download', downloadMyResume);
router.get('/resume/:id/download', downloadMyResume);

router.get('/resume/analysis', getResumeAnalysis);

router.get('/jobs/recommended', getRecommendedJobs);

router.post('/jobs/:jobId/apply', applyForJob);
router.post('/jobs/:jobId/compare', compareResumeWithJob);
router.get('/applications', getApplications);
router.get('/applications/:id/status', getApplicationStatus);

module.exports = router;
