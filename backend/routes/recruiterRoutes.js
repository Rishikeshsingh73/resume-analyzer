const express = require('express');
const router = express.Router();
const { protect, isRecruiter } = require('../middleware/authMiddleware');
const recruiterController = require('../controllers/recruiterController');

// All recruiter routes require JWT authentication and recruiter/admin role
router.use(protect, isRecruiter);

/**
 * @route GET /api/recruiter/dashboard
 * @desc Get recruiter dashboard metrics, recent applicants with match scores, and recent jobs
 */
router.get('/dashboard', recruiterController.getDashboardOverview);

/**
 * @route GET /api/recruiter/profile
 * @desc Get recruiter company profile
 */
router.get('/profile', recruiterController.getProfile);

/**
 * @route PUT /api/recruiter/profile
 * @desc Update recruiter company profile
 */
router.put('/profile', recruiterController.updateProfile);

/**
 * @route GET /api/recruiter/jobs
 * @desc Get all jobs posted by the recruiter with applicant counts
 */
router.get('/jobs', recruiterController.getJobs);

/**
 * @route POST /api/recruiter/jobs
 * @desc Create a new job posting with skill requirements
 */
router.post('/jobs', recruiterController.createJob);

/**
 * @route GET /api/recruiter/jobs/:id
 * @desc Get job details by ID
 */
router.get('/jobs/:id', recruiterController.getJobById);

/**
 * @route PUT /api/recruiter/jobs/:id
 * @desc Update a job posting
 */
router.put('/jobs/:id', recruiterController.updateJob);

/**
 * @route DELETE /api/recruiter/jobs/:id
 * @desc Delete a job posting and associated applications
 */
router.delete('/jobs/:id', recruiterController.deleteJob);

/**
 * @route GET /api/recruiter/applicants
 * @desc Get applicants across all jobs with AI match scores and status filters
 */
router.get('/applicants', recruiterController.getApplicants);

/**
 * @route GET /api/recruiter/jobs/:jobId/applicants
 * @desc Get applicants for a specific job posting
 */
router.get('/jobs/:jobId/applicants', recruiterController.getJobApplicants);

/**
 * @route GET /api/recruiter/applicants/:applicationId
 * @desc Get full applicant detail, resume parsing, and match analysis
 */
router.get('/applicants/:applicationId', recruiterController.getApplicationDetail);

/**
 * @route PUT /api/recruiter/applications/:applicationId/status
 * @route PATCH /api/recruiter/applications/:applicationId/status
 * @desc Shortlist or reject a candidate with optional recruiter notes
 */
router.put('/applications/:applicationId/status', recruiterController.updateApplicationStatus);
router.patch('/applications/:applicationId/status', recruiterController.updateApplicationStatus);

module.exports = router;
