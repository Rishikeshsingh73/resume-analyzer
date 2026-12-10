const express = require('express');
const router = express.Router();
const { protect, isRecruiter } = require('../middleware/authMiddleware');
const { uploadLogoMiddleware } = require('../middleware/uploadMiddleware');
const recruiterController = require('../controllers/recruiterController');

// All recruiter routes require JWT authentication and recruiter/admin role
router.use(protect, isRecruiter);

router.get('/dashboard', recruiterController.getDashboardOverview);

router.get('/profile', recruiterController.getProfile);
router.put('/profile', recruiterController.updateProfile);
router.get('/company', recruiterController.getProfile);
router.put('/company', recruiterController.updateProfile);
router.post('/company/logo', uploadLogoMiddleware, recruiterController.uploadCompanyLogo);

router.get('/companies', recruiterController.getCompanies);
router.post('/companies', recruiterController.createCompany);
router.put('/companies/:companyId', recruiterController.updateCompany);
router.delete('/companies/:companyId', recruiterController.deleteCompany);
router.get('/companies/:companyId/applicants', recruiterController.getCompanyApplicants);

router.get('/jobs', recruiterController.getJobs);
router.post('/jobs', recruiterController.createJob);
router.get('/jobs/:id', recruiterController.getJobById);
router.put('/jobs/:id', recruiterController.updateJob);
router.delete('/jobs/:id', recruiterController.deleteJob);

router.get('/applicants', recruiterController.getApplicants);
router.get('/jobs/:jobId/applicants', recruiterController.getJobApplicants);
router.get('/applicants/:applicationId', recruiterController.getApplicationDetail);
router.get('/applications/:applicationId/resume', recruiterController.downloadApplicantResume);

router.put('/applications/:applicationId/status', recruiterController.updateApplicationStatus);
router.patch('/applications/:applicationId/status', recruiterController.updateApplicationStatus);

module.exports = router;
