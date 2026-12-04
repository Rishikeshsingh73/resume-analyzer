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
  getResumeAnalysis,
  getRecommendedJobs,
  applyForJob,
  getApplications,
  getApplicationStatus,
  compareResumeWithJob
} = require('../controllers/candidateController');

// Apply protection and candidate role check to all routes in this router
router.use(protect, isCandidate);

/**
 * 1. Dashboard Overview
 * @route GET /api/candidate/dashboard
 */
router.get('/dashboard', getDashboardOverview);

/**
 * 2. Candidate Profile
 * @route GET /api/candidate/profile
 * @route PUT /api/candidate/profile
 */
router.get('/profile', getProfile);
router.put('/profile', updateProfile);

/**
 * 3. Resume Upload & Management
 * @route POST /api/candidate/resume/upload
 * @route GET /api/candidate/resume
 */
router.post('/resume/upload', uploadResumeMiddleware, uploadResume);
router.get('/resume', getLatestResume);

/**
 * 4. Resume Analysis & ATS Breakdown
 * @route GET /api/candidate/resume/analysis
 */
router.get('/resume/analysis', getResumeAnalysis);

/**
 * 5. Recommended Jobs
 * @route GET /api/candidate/jobs/recommended
 */
router.get('/jobs/recommended', getRecommendedJobs);

/**
 * 6. Job Applications & Status Tracking
 * @route POST /api/candidate/jobs/:jobId/apply
 * @route GET /api/candidate/applications
 * @route GET /api/candidate/applications/:id/status
 */
router.post('/jobs/:jobId/apply', applyForJob);
router.post('/jobs/:jobId/compare', compareResumeWithJob);
router.get('/applications', getApplications);
router.get('/applications/:id/status', getApplicationStatus);

module.exports = router;
