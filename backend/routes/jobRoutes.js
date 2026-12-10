const express = require('express');
const router = express.Router();
const { protect, optionalAuth, isRecruiter, isCandidate } = require('../middleware/authMiddleware');
const jobController = require('../controllers/jobController');
const candidateController = require('../controllers/candidateController');

/**
 * @route GET /api/jobs
 * @desc Get all jobs with multi-filter support: search, location, skill, experience, jobType, status
 * @access Public / Authenticated
 */
router.get('/', optionalAuth, jobController.getJobs);

/**
 * @route GET /api/jobs/filters
 * @desc Get dynamic filter metadata (available locations, skills, experience levels, job types, salary range)
 * @access Public
 */
router.get('/filters', jobController.getJobFilters);

/**
 * @route POST /api/jobs/compare-skills
 * @desc Compare resume skills or resume text against required job skills
 * @access Public / Authenticated
 */
router.post('/compare-skills', optionalAuth, jobController.compareSkillsForJob);

/**
 * @route GET /api/jobs/:id
 * @desc Get full job details by ID with applicant count and AI match score (if candidate token provided)
 * @access Public / Authenticated
 */
router.get('/:id', optionalAuth, jobController.getJobById);

/**
 * @route POST /api/jobs/:id/compare
 * @desc Compare resume skills or resume text against this job's required skills
 * @access Public / Authenticated
 */
router.post('/:id/compare', optionalAuth, jobController.compareSkillsForJob);

/**
 * @route POST /api/jobs/:id/apply
 * @desc Candidate applies for job opening using active resume
 * @access Private (Candidate)
 */
router.post('/:id/apply', protect, isCandidate, (req, res, next) => {
  req.params.jobId = req.params.id;
  return candidateController.applyForJob(req, res, next);
});

/**
 * @route POST /api/jobs
 * @desc Create a new job opening with skills and compensation
 * @access Private (Recruiter / Admin)
 */
router.post('/', protect, isRecruiter, jobController.createJob);

/**
 * @route PUT /api/jobs/:id
 * @desc Update an existing job opening
 * @access Private (Recruiter / Admin)
 */
router.put('/:id', protect, isRecruiter, jobController.updateJob);

/**
 * @route DELETE /api/jobs/:id
 * @desc Delete a job opening and its associated candidate applications
 * @access Private (Recruiter / Admin)
 */
router.delete('/:id', protect, isRecruiter, jobController.deleteJob);

module.exports = router;
