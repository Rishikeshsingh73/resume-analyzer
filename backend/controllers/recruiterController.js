const mongoose = require('mongoose');
const User = require('../models/User');
const Job = require('../models/Job');
const Application = require('../models/Application');
const Resume = require('../models/Resume');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const { matchResumeWithJob } = require('../utils/atsAnalyzer');
const {
  memoryApplications,
  memoryResumes,
  memoryProfiles,
  DEFAULT_JOBS
} = require('./candidateController');

// In-memory fallback stores for recruiters
const memoryRecruiterProfiles = new Map();
const memoryRecruiterJobs = new Map();

/**
 * Check if MongoDB Atlas is currently connected
 */
const isMongoConnected = () => {
  return mongoose.connection.readyState === 1;
};

/**
 * Helper to compute recruiter/company profile completion
 */
const calculateCompanyProfileCompletion = (profile) => {
  let score = 0;
  if (profile.name) score += 15;
  if (profile.email) score += 15;
  if (profile.companyName) score += 25;
  if (profile.companyWebsite) score += 15;
  if (profile.industry) score += 10;
  if (profile.location) score += 10;
  if (profile.bio) score += 10;
  return `${Math.min(100, score)}%`;
};

/**
 * Seed initial sample candidate applications for demo/testing if empty
 */
const seedSampleApplicationsIfEmpty = (recruiterId) => {
  if (memoryApplications.size === 0) {
    const sampleJob = DEFAULT_JOBS[0];
    const candidateId1 = 'cand_demo_001';
    const candidateId2 = 'cand_demo_002';
    const candidateId3 = 'cand_demo_003';

    // Seed candidate profiles
    memoryProfiles.set(candidateId1, {
      _id: candidateId1,
      id: candidateId1,
      name: 'Rishi Candidate',
      email: 'rishi.candidate@example.com',
      phone: '+91-9876543210',
      headline: 'Full Stack & AI Engineer',
      skills: ['React.js', 'Node.js', 'Express.js', 'MySQL', 'Docker', 'Python', 'TypeScript']
    });

    memoryProfiles.set(candidateId2, {
      _id: candidateId2,
      id: candidateId2,
      name: 'Priya Sharma',
      email: 'priya.sharma@example.com',
      phone: '+91-9822334455',
      headline: 'Frontend React Developer',
      skills: ['React.js', 'JavaScript', 'Tailwind CSS', 'Redux', 'HTML5', 'CSS3']
    });

    memoryProfiles.set(candidateId3, {
      _id: candidateId3,
      id: candidateId3,
      name: 'Amit Patel',
      email: 'amit.patel@example.com',
      phone: '+91-9711223344',
      headline: 'Backend Node Developer',
      skills: ['Node.js', 'Express.js', 'MongoDB', 'Docker', 'RESTful APIs']
    });

    // Seed candidate resumes
    memoryResumes.set(candidateId1, {
      _id: 'res_demo_001',
      id: 'res_demo_001',
      userId: candidateId1,
      fileName: 'rishi_fullstack_resume.pdf',
      fileType: 'pdf',
      parsedData: {
        skills: ['React.js', 'Node.js', 'Express.js', 'MySQL', 'Docker', 'Python', 'TypeScript', 'Git'],
        experience: '4+ years building high-scale full-stack applications.'
      },
      createdAt: new Date(Date.now() - 4 * 86400000).toISOString()
    });

    memoryResumes.set(candidateId2, {
      _id: 'res_demo_002',
      id: 'res_demo_002',
      userId: candidateId2,
      fileName: 'priya_frontend_resume.pdf',
      fileType: 'pdf',
      parsedData: {
        skills: ['React.js', 'JavaScript', 'Tailwind CSS', 'Redux', 'HTML5', 'CSS3'],
        experience: '3 years creating responsive web interfaces.'
      },
      createdAt: new Date(Date.now() - 3 * 86400000).toISOString()
    });

    memoryResumes.set(candidateId3, {
      _id: 'res_demo_003',
      id: 'res_demo_003',
      userId: candidateId3,
      fileName: 'amit_backend_resume.pdf',
      fileType: 'pdf',
      parsedData: {
        skills: ['Node.js', 'Express.js', 'MongoDB', 'Docker', 'RESTful APIs'],
        experience: '2 years building RESTful services.'
      },
      createdAt: new Date(Date.now() - 2 * 86400000).toISOString()
    });

    // Compute match scores
    const match1 = matchResumeWithJob(['React.js', 'Node.js', 'Express.js', 'MySQL', 'Docker'], sampleJob);
    const match2 = matchResumeWithJob(['React.js', 'JavaScript', 'Tailwind CSS'], sampleJob);
    const match3 = matchResumeWithJob(['Node.js', 'Express.js', 'MongoDB'], sampleJob);

    // Seed applications
    const app1Id = 'app_demo_001';
    memoryApplications.set(app1Id, {
      _id: app1Id,
      id: app1Id,
      jobId: sampleJob.id || sampleJob._id,
      candidateId: candidateId1,
      resumeId: 'res_demo_001',
      matchScore: match1.matchScore,
      skillMatchPercentage: match1.skillMatchPercentage,
      matchedSkills: match1.matchedSkills,
      missingSkills: match1.missingSkills,
      matchBreakdown: match1.matchBreakdown,
      status: 'shortlisted',
      recruiterNotes: 'Exceptional match with all primary stack requirements.',
      createdAt: new Date(Date.now() - 2 * 86400000).toISOString()
    });

    const app2Id = 'app_demo_002';
    memoryApplications.set(app2Id, {
      _id: app2Id,
      id: app2Id,
      jobId: sampleJob.id || sampleJob._id,
      candidateId: candidateId2,
      resumeId: 'res_demo_002',
      matchScore: match2.matchScore,
      skillMatchPercentage: match2.skillMatchPercentage,
      matchedSkills: match2.matchedSkills,
      missingSkills: match2.missingSkills,
      matchBreakdown: match2.matchBreakdown,
      status: 'under_review',
      recruiterNotes: 'Strong frontend background, review for React expertise.',
      createdAt: new Date(Date.now() - 1 * 86400000).toISOString()
    });

    const app3Id = 'app_demo_003';
    memoryApplications.set(app3Id, {
      _id: app3Id,
      id: app3Id,
      jobId: sampleJob.id || sampleJob._id,
      candidateId: candidateId3,
      resumeId: 'res_demo_003',
      matchScore: match3.matchScore,
      skillMatchPercentage: match3.skillMatchPercentage,
      matchedSkills: match3.matchedSkills,
      missingSkills: match3.missingSkills,
      matchBreakdown: match3.matchBreakdown,
      status: 'applied',
      recruiterNotes: '',
      createdAt: new Date().toISOString()
    });
  }
};

/**
 * @desc Get Recruiter Dashboard Overview and Metrics
 * @route GET /api/recruiter/dashboard
 */
const getDashboardOverview = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    let recruiterUser = req.user;
    let jobs = [];
    let applications = [];

    if (isMongoConnected()) {
      const dbUser = await User.findById(recruiterId).select('-password');
      if (dbUser) recruiterUser = dbUser;

      // Find jobs posted by this recruiter
      jobs = await Job.find({ recruiterId }).sort({ createdAt: -1 });
      const jobIds = jobs.map((j) => j._id);

      // Find applications for these jobs
      applications = await Application.find({ jobId: { $in: jobIds } })
        .populate('jobId')
        .populate('candidateId', 'name email phone bio headline')
        .populate('resumeId', 'fileName fileType parsedData')
        .sort({ createdAt: -1 });
    } else {
      seedSampleApplicationsIfEmpty(recruiterId);

      const memProfile = memoryRecruiterProfiles.get(recruiterId);
      if (memProfile) {
        recruiterUser = { ...recruiterUser, ...memProfile };
      }

      // Filter default and recruiter-created jobs
      const customJobs = Array.from(memoryRecruiterJobs.values()).filter(
        (j) => j.recruiterId === recruiterId
      );
      jobs = [...DEFAULT_JOBS, ...customJobs];

      const allJobIds = new Set(jobs.map((j) => (j._id || j.id).toString()));

      // Pull matching applications
      applications = Array.from(memoryApplications.values()).filter((app) =>
        allJobIds.has((app.jobId || '').toString())
      );
    }

    const activeJobs = jobs.filter((j) => j.status === 'active');
    const totalApplicants = applications.length;
    const shortlistedCandidates = applications.filter(
      (app) => app.status === 'shortlisted'
    ).length;
    const selectedCandidates = applications.filter(
      (app) => app.status === 'selected' || app.status === 'hired'
    ).length;
    const underReviewCandidates = applications.filter(
      (app) => app.status === 'under_review'
    ).length;
    const rejectedCandidates = applications.filter(
      (app) => app.status === 'rejected'
    ).length;

    // Calculate average match score
    const avgMatchScore =
      totalApplicants > 0
        ? Math.round(
            applications.reduce((acc, app) => acc + (app.matchScore || 70), 0) /
              totalApplicants
          )
        : 0;

    // Build recent applicants summary
    const recentApplicants = applications.slice(0, 6).map((app) => {
      let candidateName = 'Candidate';
      let candidateEmail = '';
      let jobTitle = 'Open Position';

      if (isMongoConnected()) {
        candidateName = app.candidateId?.name || 'Applicant';
        candidateEmail = app.candidateId?.email || '';
        jobTitle = app.jobId?.title || 'Open Position';
      } else {
        const candidateProfile = memoryProfiles.get(app.candidateId) || {};
        candidateName = candidateProfile.name || 'Applicant';
        candidateEmail = candidateProfile.email || '';
        const job = jobs.find((j) => (j._id || j.id).toString() === (app.jobId || '').toString());
        jobTitle = job?.title || 'Software Engineer';
      }

      return {
        id: app._id || app.id,
        candidateName,
        candidateEmail,
        jobTitle,
        jobId: app.jobId?._id || app.jobId?.id || app.jobId,
        matchScore: app.matchScore || 75,
        status: app.status || 'applied',
        appliedAt: app.createdAt
      };
    });

    return res.status(200).json({
      status: 'success',
      recruiter: {
        id: recruiterId,
        name: recruiterUser.name,
        email: recruiterUser.email,
        role: recruiterUser.role,
        companyName: recruiterUser.companyName || 'TechCorp Solutions',
        companyWebsite: recruiterUser.companyWebsite || 'https://techcorp.example.com',
        industry: recruiterUser.industry || 'Technology & Software',
        location: recruiterUser.location || 'Bengaluru, India',
        profileCompletion: calculateCompanyProfileCompletion(recruiterUser)
      },
      metrics: {
        totalJobs: jobs.length,
        activeJobs: activeJobs.length,
        totalApplicants,
        shortlistedCandidates,
        selectedCandidates,
        underReviewCandidates,
        rejectedCandidates,
        averageMatchScore: avgMatchScore
      },
      recentApplicants,
      recentJobs: jobs.slice(0, 5).map((j) => ({
        id: j._id || j.id,
        title: j.title,
        company: j.company,
        location: j.location,
        jobType: j.jobType,
        status: j.status,
        applicantsCount: applications.filter(
          (app) => (app.jobId?._id || app.jobId?.id || app.jobId).toString() === (j._id || j.id).toString()
        ).length,
        createdAt: j.createdAt
      }))
    });
  } catch (error) {
    console.error('Recruiter Dashboard Overview Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve recruiter dashboard overview',
      error: error.message
    });
  }
};

/**
 * @desc Get Recruiter and Company Profile
 * @route GET /api/recruiter/profile
 */
const getProfile = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    let profile = req.user;

    if (isMongoConnected()) {
      const dbUser = await User.findById(recruiterId).select('-password');
      if (dbUser) profile = dbUser;
    } else {
      const memProfile = memoryRecruiterProfiles.get(recruiterId);
      if (memProfile) {
        profile = { ...profile, ...memProfile };
      }
    }

    return res.status(200).json({
      status: 'success',
      profile: {
        id: recruiterId,
        name: profile.name,
        email: profile.email,
        role: profile.role,
        phone: profile.phone || '+91 9876543210',
        companyName: profile.companyName || 'TechCorp Solutions',
        companyWebsite: profile.companyWebsite || 'https://techcorp.example.com',
        companySize: profile.companySize || '50-200 employees',
        industry: profile.industry || 'Information Technology & Services',
        location: profile.location || 'Bengaluru, India',
        bio: profile.bio || 'Leading innovation in cloud, AI, and developer tools.',
        profileImage: profile.profileImage || null,
        completion: calculateCompanyProfileCompletion(profile)
      }
    });
  } catch (error) {
    console.error('Get Recruiter Profile Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve company profile',
      error: error.message
    });
  }
};

/**
 * @desc Update Recruiter and Company Profile
 * @route PUT /api/recruiter/profile
 */
const updateProfile = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      name,
      phone,
      companyName,
      companyWebsite,
      companySize,
      industry,
      location,
      bio
    } = req.body;

    const updates = {};
    if (name !== undefined) updates.name = String(name).trim();
    if (phone !== undefined) updates.phone = String(phone).trim();
    if (companyName !== undefined) updates.companyName = String(companyName).trim();
    if (companyWebsite !== undefined) updates.companyWebsite = String(companyWebsite).trim();
    if (companySize !== undefined) updates.companySize = String(companySize).trim();
    if (industry !== undefined) updates.industry = String(industry).trim();
    if (location !== undefined) updates.location = String(location).trim();
    if (bio !== undefined) updates.bio = String(bio).trim();

    let updatedProfile;

    if (isMongoConnected()) {
      updatedProfile = await User.findByIdAndUpdate(
        recruiterId,
        { $set: updates },
        { new: true, runValidators: true }
      ).select('-password');
    } else {
      const existing = memoryRecruiterProfiles.get(recruiterId) || req.user;
      updatedProfile = {
        ...existing,
        ...updates,
        id: recruiterId,
        _id: recruiterId
      };
      memoryRecruiterProfiles.set(recruiterId, updatedProfile);
    }

    return res.status(200).json({
      status: 'success',
      message: 'Company profile updated successfully',
      profile: {
        id: recruiterId,
        name: updatedProfile.name,
        email: updatedProfile.email,
        role: updatedProfile.role,
        phone: updatedProfile.phone,
        companyName: updatedProfile.companyName,
        companyWebsite: updatedProfile.companyWebsite,
        companySize: updatedProfile.companySize,
        industry: updatedProfile.industry,
        location: updatedProfile.location,
        bio: updatedProfile.bio,
        completion: calculateCompanyProfileCompletion(updatedProfile)
      }
    });
  } catch (error) {
    console.error('Update Recruiter Profile Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update company profile',
      error: error.message
    });
  }
};

/**
 * @desc Get all jobs posted by the recruiter with search, location, skill, experience, status filters
 * @route GET /api/recruiter/jobs
 */
const getJobs = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      search,
      q,
      location,
      skill,
      experienceLevel,
      experience,
      jobType,
      status
    } = req.query;

    const searchTerm = (search || q || '').trim().toLowerCase();
    const locFilter = (location || '').trim().toLowerCase();
    const expFilter = (experienceLevel || experience || '').trim().toLowerCase();
    const typeFilter = (jobType || '').trim().toLowerCase();
    const statusFilter = (status || 'all').trim().toLowerCase();
    const skillFilter = (skill || '').trim().toLowerCase();

    let jobs = [];
    let applications = [];

    if (isMongoConnected()) {
      const query = { recruiterId };

      if (statusFilter && statusFilter !== 'all') {
        query.status = statusFilter;
      }
      if (locFilter && locFilter !== 'all') {
        query.location = { $regex: locFilter, $options: 'i' };
      }
      if (expFilter && expFilter !== 'all') {
        query.experienceLevel = expFilter;
      }
      if (typeFilter && typeFilter !== 'all') {
        query.jobType = typeFilter;
      }
      if (skillFilter) {
        query['skills.name'] = { $regex: skillFilter, $options: 'i' };
      }
      if (searchTerm) {
        query.$or = [
          { title: { $regex: searchTerm, $options: 'i' } },
          { company: { $regex: searchTerm, $options: 'i' } },
          { description: { $regex: searchTerm, $options: 'i' } }
        ];
      }

      jobs = await Job.find(query).sort({ createdAt: -1 });
      const jobIds = jobs.map((j) => j._id);
      applications = await Application.find({ jobId: { $in: jobIds } });
    } else {
      seedSampleApplicationsIfEmpty(recruiterId);
      const customJobs = Array.from(memoryRecruiterJobs.values()).filter(
        (j) => j.recruiterId === recruiterId
      );
      const allRecruiterJobs = [...DEFAULT_JOBS, ...customJobs];

      jobs = allRecruiterJobs.filter((job) => {
        if (statusFilter !== 'all' && (job.status || 'active').toLowerCase() !== statusFilter) {
          return false;
        }
        if (locFilter && locFilter !== 'all' && !(job.location || '').toLowerCase().includes(locFilter)) {
          return false;
        }
        if (expFilter && expFilter !== 'all' && (job.experienceLevel || '').toLowerCase() !== expFilter) {
          return false;
        }
        if (typeFilter && typeFilter !== 'all' && (job.jobType || '').toLowerCase() !== typeFilter) {
          return false;
        }
        if (skillFilter) {
          const hasSkill = (job.skills || []).some((s) => {
            const name = typeof s === 'string' ? s : s.name;
            return (name || '').toLowerCase().includes(skillFilter);
          });
          if (!hasSkill) return false;
        }
        if (searchTerm) {
          const matchTitle = (job.title || '').toLowerCase().includes(searchTerm);
          const matchCompany = (job.company || '').toLowerCase().includes(searchTerm);
          const matchDesc = (job.description || '').toLowerCase().includes(searchTerm);
          if (!matchTitle && !matchCompany && !matchDesc) return false;
        }
        return true;
      });

      applications = Array.from(memoryApplications.values());
    }

    const formattedJobs = jobs.map((job) => {
      const jobIdStr = (job._id || job.id).toString();
      const jobApps = applications.filter(
        (app) => (app.jobId?._id || app.jobId?.id || app.jobId || '').toString() === jobIdStr
      );

      const shortlisted = jobApps.filter(
        (a) => a.status === 'shortlisted' || a.status === 'hired'
      ).length;

      const skillsFormatted = (job.skills || []).map((s) => {
        if (typeof s === 'string') return { name: s, isRequired: true };
        return { name: s.name, isRequired: s.isRequired !== false };
      });

      return {
        id: jobIdStr,
        title: job.title,
        company: job.company,
        location: job.location,
        jobType: job.jobType || 'full-time',
        experienceLevel: job.experienceLevel || 'mid',
        description: job.description,
        requirements: job.requirements || '',
        salaryMin: job.salaryMin || null,
        salaryMax: job.salaryMax || null,
        status: job.status || 'active',
        skills: skillsFormatted,
        applicantsCount: jobApps.length,
        shortlistedCount: shortlisted,
        createdAt: job.createdAt
      };
    });

    return res.status(200).json({
      status: 'success',
      totalJobs: formattedJobs.length,
      jobs: formattedJobs
    });
  } catch (error) {
    console.error('Get Recruiter Jobs Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve jobs',
      error: error.message
    });
  }
};

/**
 * @desc Get single job details with applicant summary
 * @route GET /api/recruiter/jobs/:id
 */
const getJobById = async (req, res) => {
  try {
    const { id } = req.params;
    let job = null;
    let jobApps = [];

    if (isMongoConnected()) {
      job = await Job.findById(id);
      if (job) {
        jobApps = await Application.find({ jobId: job._id }).populate(
          'candidateId',
          'name email phone'
        );
      }
    } else {
      job =
        memoryRecruiterJobs.get(id) ||
        DEFAULT_JOBS.find((j) => (j._id || j.id).toString() === id);

      jobApps = Array.from(memoryApplications.values()).filter(
        (app) => (app.jobId || '').toString() === id
      );
    }

    if (!job) {
      return res.status(404).json({
        status: 'fail',
        message: 'Job posting not found'
      });
    }

    const skillsFormatted = (job.skills || []).map((s) =>
      typeof s === 'string' ? { name: s, isRequired: true } : s
    );

    return res.status(200).json({
      status: 'success',
      job: {
        id: job._id || job.id,
        title: job.title,
        company: job.company,
        location: job.location,
        jobType: job.jobType,
        experienceLevel: job.experienceLevel,
        description: job.description,
        requirements: job.requirements,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        status: job.status,
        skills: skillsFormatted,
        applicantsCount: jobApps.length,
        createdAt: job.createdAt
      }
    });
  } catch (error) {
    console.error('Get Job By Id Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch job details',
      error: error.message
    });
  }
};

/**
 * @desc Create a new job posting
 * @route POST /api/recruiter/jobs
 */
const createJob = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      title,
      company,
      location,
      jobType = 'full-time',
      experienceLevel = 'entry',
      description,
      requirements = '',
      salaryMin,
      salaryMax,
      status = 'active',
      skills = []
    } = req.body;

    if (!title || !description || !location) {
      return res.status(400).json({
        status: 'fail',
        message: 'Title, description, and location are required'
      });
    }

    const companyName = company || req.user.companyName || 'TechCorp Solutions';

    // Normalize skills format
    const formattedSkills = (skills || []).map((s) => {
      if (typeof s === 'string') {
        return { name: s.trim(), isRequired: true, importanceWeight: 1.0 };
      }
      return {
        name: s.name ? s.name.trim() : 'Skill',
        isRequired: s.isRequired !== false,
        importanceWeight: s.importanceWeight || 1.0
      };
    });

    let savedJob;

    if (isMongoConnected()) {
      savedJob = await Job.create({
        recruiterId,
        title: title.trim(),
        company: companyName,
        location: location.trim(),
        jobType,
        experienceLevel,
        description: description.trim(),
        requirements: requirements.trim(),
        salaryMin: salaryMin ? Number(salaryMin) : null,
        salaryMax: salaryMax ? Number(salaryMax) : null,
        status,
        skills: formattedSkills
      });
    } else {
      const generatedId = new mongoose.Types.ObjectId().toString();
      savedJob = {
        _id: generatedId,
        id: generatedId,
        recruiterId,
        title: title.trim(),
        company: companyName,
        location: location.trim(),
        jobType,
        experienceLevel,
        description: description.trim(),
        requirements: requirements.trim(),
        salaryMin: salaryMin ? Number(salaryMin) : null,
        salaryMax: salaryMax ? Number(salaryMax) : null,
        status,
        skills: formattedSkills,
        createdAt: new Date().toISOString()
      };
      memoryRecruiterJobs.set(generatedId, savedJob);
      DEFAULT_JOBS.unshift(savedJob);
    }

    return res.status(201).json({
      status: 'success',
      message: 'Job posting created successfully',
      job: {
        id: savedJob._id || savedJob.id,
        title: savedJob.title,
        company: savedJob.company,
        location: savedJob.location,
        jobType: savedJob.jobType,
        experienceLevel: savedJob.experienceLevel,
        description: savedJob.description,
        requirements: savedJob.requirements,
        salaryMin: savedJob.salaryMin,
        salaryMax: savedJob.salaryMax,
        status: savedJob.status,
        skills: savedJob.skills,
        applicantsCount: 0,
        createdAt: savedJob.createdAt
      }
    });
  } catch (error) {
    console.error('Create Job Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create job posting',
      error: error.message
    });
  }
};

/**
 * @desc Update an existing job posting
 * @route PUT /api/recruiter/jobs/:id
 */
const updateJob = async (req, res) => {
  try {
    const { id } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const updates = { ...req.body };

    // Format skills if provided
    if (updates.skills && Array.isArray(updates.skills)) {
      updates.skills = updates.skills.map((s) => {
        if (typeof s === 'string') {
          return { name: s.trim(), isRequired: true, importanceWeight: 1.0 };
        }
        return {
          name: s.name ? s.name.trim() : 'Skill',
          isRequired: s.isRequired !== false,
          importanceWeight: s.importanceWeight || 1.0
        };
      });
    }

    let updatedJob;

    if (isMongoConnected()) {
      updatedJob = await Job.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      );
    } else {
      const existing =
        memoryRecruiterJobs.get(id) ||
        DEFAULT_JOBS.find((j) => (j._id || j.id).toString() === id);

      if (!existing) {
        return res.status(404).json({
          status: 'fail',
          message: 'Job posting not found'
        });
      }

      updatedJob = {
        ...existing,
        ...updates,
        _id: id,
        id
      };
      memoryRecruiterJobs.set(id, updatedJob);

      const defIdx = DEFAULT_JOBS.findIndex((j) => (j._id || j.id).toString() === id);
      if (defIdx !== -1) {
        DEFAULT_JOBS[defIdx] = updatedJob;
      }
    }

    if (!updatedJob) {
      return res.status(404).json({
        status: 'fail',
        message: 'Job posting not found'
      });
    }

    return res.status(200).json({
      status: 'success',
      message: 'Job posting updated successfully',
      job: {
        id: updatedJob._id || updatedJob.id,
        title: updatedJob.title,
        company: updatedJob.company,
        location: updatedJob.location,
        jobType: updatedJob.jobType,
        experienceLevel: updatedJob.experienceLevel,
        description: updatedJob.description,
        requirements: updatedJob.requirements,
        salaryMin: updatedJob.salaryMin,
        salaryMax: updatedJob.salaryMax,
        status: updatedJob.status,
        skills: updatedJob.skills,
        createdAt: updatedJob.createdAt
      }
    });
  } catch (error) {
    console.error('Update Job Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update job posting',
      error: error.message
    });
  }
};

/**
 * @desc Delete a job posting and its associated applications
 * @route DELETE /api/recruiter/jobs/:id
 */
const deleteJob = async (req, res) => {
  try {
    const { id } = req.params;

    if (isMongoConnected()) {
      await Job.findByIdAndDelete(id);
      await Application.deleteMany({ jobId: id });
    } else {
      memoryRecruiterJobs.delete(id);
      const defIdx = DEFAULT_JOBS.findIndex((j) => (j._id || j.id).toString() === id);
      if (defIdx !== -1) {
        DEFAULT_JOBS.splice(defIdx, 1);
      }

      // Clean up in-memory applications for this job
      for (const [appId, app] of memoryApplications.entries()) {
        if ((app.jobId || '').toString() === id) {
          memoryApplications.delete(appId);
        }
      }
    }

    return res.status(200).json({
      status: 'success',
      message: 'Job posting and associated applications removed successfully'
    });
  } catch (error) {
    console.error('Delete Job Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to delete job posting',
      error: error.message
    });
  }
};

/**
 * @desc Get all applicants for recruiter's jobs with AI match scores
 * @route GET /api/recruiter/applicants
 */
const getApplicants = async (req, res) => {
  try {
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const { jobId, status, search } = req.query;

    let jobs = [];
    let applications = [];

    if (isMongoConnected()) {
      jobs = await Job.find({ recruiterId });
      const jobIds = jobs.map((j) => j._id);

      const query = { jobId: { $in: jobIds } };
      if (jobId) query.jobId = jobId;
      if (status && status !== 'all') {
        if (status.toLowerCase() === 'selected') {
          query.status = { $in: ['selected', 'hired'] };
        } else {
          query.status = status;
        }
      }

      applications = await Application.find(query)
        .populate('jobId')
        .populate('candidateId', 'name email phone headline bio')
        .populate('resumeId', 'fileName fileType parsedData')
        .sort({ createdAt: -1 });
    } else {
      seedSampleApplicationsIfEmpty(recruiterId);

      const customJobs = Array.from(memoryRecruiterJobs.values()).filter(
        (j) => j.recruiterId === recruiterId
      );
      jobs = [...DEFAULT_JOBS, ...customJobs];

      const allJobIds = new Set(jobs.map((j) => (j._id || j.id).toString()));

      applications = Array.from(memoryApplications.values()).filter((app) =>
        allJobIds.has((app.jobId || '').toString())
      );

      if (jobId) {
        applications = applications.filter(
          (app) => (app.jobId || '').toString() === jobId.toString()
        );
      }

      if (status && status !== 'all') {
        applications = applications.filter((app) => {
          if (status.toLowerCase() === 'selected') {
            return app.status === 'selected' || app.status === 'hired';
          }
          return app.status === status;
        });
      }
    }

    // Map applications to rich candidate objects with AI Match Scores
    let formattedApplicants = applications.map((app) => {
      let candidate = {};
      let job = {};
      let resume = {};

      if (isMongoConnected()) {
        candidate = app.candidateId || {};
        job = app.jobId || {};
        resume = app.resumeId || {};
      } else {
        candidate = memoryProfiles.get(app.candidateId) || {};
        job = jobs.find((j) => (j._id || j.id).toString() === (app.jobId || '').toString()) || {};
        resume = memoryResumes.get(app.candidateId) || {};
      }

      // Compute or retrieve AI Match Score
      const candidateSkills =
        resume.parsedData?.skills ||
        candidate.skills ||
        ['JavaScript', 'React.js', 'Node.js'];

      const matchAnalysis = matchResumeWithJob(candidateSkills, job, {
        extractedText: resume.extractedText || '',
        experience: resume.parsedData?.experience ?? null
      });
      const matchScore = app.matchScore ?? matchAnalysis.matchScore;
      const skillMatchPercentage = app.skillMatchPercentage ?? matchAnalysis.skillMatchPercentage;
      const matchBreakdown = app.matchBreakdown || matchAnalysis.matchBreakdown;

      return {
        id: app._id || app.id,
        applicationId: app._id || app.id,
        jobId: job._id || job.id || app.jobId,
        jobTitle: job.title || 'Open Position',
        company: job.company || 'TechCorp Solutions',
        candidateId: candidate._id || candidate.id || app.candidateId,
        candidateName: candidate.name || 'Candidate',
        candidateEmail: candidate.email || 'candidate@example.com',
        candidatePhone: candidate.phone || 'N/A',
        candidateHeadline: candidate.headline || 'Software Engineer',
        resumeFileName: resume.fileName || 'resume.pdf',
        resumeSkills: candidateSkills,
        matchScore,
        matchRating: matchBreakdown?.rating || matchAnalysis.matchRating,
        skillMatchPercentage,
        matchedSkills: (app.matchedSkills && app.matchedSkills.length > 0) ? app.matchedSkills : matchAnalysis.matchedSkills,
        missingSkills: (app.missingSkills && app.missingSkills.length > 0) ? app.missingSkills : matchAnalysis.missingSkills,
        matchBreakdown,
        status: app.status || 'applied',
        recruiterNotes: app.recruiterNotes || '',
        appliedAt: app.createdAt
      };
    });

    // Apply text search if requested
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      formattedApplicants = formattedApplicants.filter(
        (a) =>
          a.candidateName.toLowerCase().includes(q) ||
          a.candidateEmail.toLowerCase().includes(q) ||
          a.jobTitle.toLowerCase().includes(q) ||
          a.matchedSkills.some((s) => s.toLowerCase().includes(q))
      );
    }

    // Sort applicants by Match Score descending by default (Best match first!)
    formattedApplicants.sort((a, b) => b.matchScore - a.matchScore);

    return res.status(200).json({
      status: 'success',
      totalApplicants: formattedApplicants.length,
      applicants: formattedApplicants
    });
  } catch (error) {
    console.error('Get Applicants Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve applicants',
      error: error.message
    });
  }
};

/**
 * @desc Get applicants for a specific job
 * @route GET /api/recruiter/jobs/:jobId/applicants
 */
const getJobApplicants = async (req, res) => {
  req.query.jobId = req.params.jobId;
  return getApplicants(req, res);
};

/**
 * @desc Get detailed applicant profile and resume information
 * @route GET /api/recruiter/applicants/:applicationId
 */
const getApplicationDetail = async (req, res) => {
  try {
    const { applicationId } = req.params;
    let application = null;
    let candidate = null;
    let job = null;
    let resume = null;

    if (isMongoConnected()) {
      application = await Application.findById(applicationId)
        .populate('jobId')
        .populate('candidateId', '-password')
        .populate('resumeId');

      if (application) {
        candidate = application.candidateId;
        job = application.jobId;
        resume = application.resumeId;
      }
    } else {
      application = memoryApplications.get(applicationId);
      if (application) {
        candidate = memoryProfiles.get(application.candidateId) || {};
        job =
          memoryRecruiterJobs.get(application.jobId) ||
          DEFAULT_JOBS.find((j) => (j._id || j.id).toString() === (application.jobId || '').toString());
        resume = memoryResumes.get(application.candidateId) || {};
      }
    }

    if (!application) {
      return res.status(404).json({
        status: 'fail',
        message: 'Application record not found'
      });
    }

    const candidateSkills =
      resume?.parsedData?.skills || candidate?.skills || ['JavaScript', 'React.js'];
    const matchAnalysis = matchResumeWithJob(candidateSkills, job || {}, {
      extractedText: resume?.extractedText || '',
      experience: resume?.parsedData?.experience ?? null
    });
    const matchBreakdown = application.matchBreakdown || matchAnalysis.matchBreakdown;

    return res.status(200).json({
      status: 'success',
      application: {
        id: application._id || application.id,
        status: application.status,
        recruiterNotes: application.recruiterNotes || '',
        matchScore: application.matchScore ?? matchAnalysis.matchScore,
        matchRating: matchBreakdown?.rating || matchAnalysis.matchRating,
        skillMatchPercentage: application.skillMatchPercentage ?? matchAnalysis.skillMatchPercentage,
        matchedSkills: (application.matchedSkills && application.matchedSkills.length > 0)
          ? application.matchedSkills
          : matchAnalysis.matchedSkills,
        missingSkills: (application.missingSkills && application.missingSkills.length > 0)
          ? application.missingSkills
          : matchAnalysis.missingSkills,
        matchBreakdown,
        recommendations: matchAnalysis.recommendations,
        appliedAt: application.createdAt,
        job: {
          id: job?._id || job?.id,
          title: job?.title || 'Job Title',
          company: job?.company || 'Company',
          location: job?.location || 'Location',
          requiredSkills: (job?.skills || []).map((s) => (typeof s === 'string' ? s : s.name))
        },
        candidate: {
          id: candidate?._id || candidate?.id,
          name: candidate?.name || 'Applicant',
          email: candidate?.email || '',
          phone: candidate?.phone || '',
          bio: candidate?.bio || '',
          headline: candidate?.headline || 'Candidate'
        },
        resume: {
          fileName: resume?.fileName || 'resume.pdf',
          fileType: resume?.fileType || 'pdf',
          skills: candidateSkills,
          experience: resume?.parsedData?.experience || 'Experience details available in resume'
        }
      }
    });
  } catch (error) {
    console.error('Get Application Detail Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve application details',
      error: error.message
    });
  }
};

/**
 * @desc Shortlist or reject a candidate (update application status)
 * @route PUT /api/recruiter/applications/:applicationId/status
 * @route PATCH /api/recruiter/applications/:applicationId/status
 */
const updateApplicationStatus = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const { status, notes } = req.body;

    const validStatuses = ['applied', 'under_review', 'shortlisted', 'rejected', 'selected', 'hired'];
    const lowerStatus = (status || '').toLowerCase();
    if (!status || !validStatuses.includes(lowerStatus)) {
      return res.status(400).json({
        status: 'fail',
        message: `Invalid status. Must be one of: [${validStatuses.join(', ')}]`
      });
    }

    const normalizedStatus = lowerStatus;
    let updatedApp = null;

    if (isMongoConnected()) {
      const updateData = { status: normalizedStatus };
      if (notes !== undefined) updateData.recruiterNotes = notes;

      updatedApp = await Application.findByIdAndUpdate(
        applicationId,
        { $set: updateData },
        { new: true }
      )
        .populate('candidateId', 'name email')
        .populate('jobId', 'title company');
    } else {
      const existing = memoryApplications.get(applicationId);
      if (!existing) {
        return res.status(404).json({
          status: 'fail',
          message: 'Application record not found'
        });
      }

      updatedApp = {
        ...existing,
        status: normalizedStatus,
        recruiterNotes: notes !== undefined ? notes : existing.recruiterNotes,
        updatedAt: new Date().toISOString()
      };
      memoryApplications.set(applicationId, updatedApp);
    }

    if (!updatedApp) {
      return res.status(404).json({
        status: 'fail',
        message: 'Application record not found'
      });
    }

    return res.status(200).json({
      status: 'success',
      message: `Candidate status updated to '${status}' successfully`,
      application: {
        id: updatedApp._id || updatedApp.id,
        status: updatedApp.status,
        recruiterNotes: updatedApp.recruiterNotes,
        updatedAt: updatedApp.updatedAt || new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Update Application Status Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update candidate application status',
      error: error.message
    });
  }
};

module.exports = {
  getDashboardOverview,
  getProfile,
  updateProfile,
  getJobs,
  getJobById,
  createJob,
  updateJob,
  deleteJob,
  getApplicants,
  getJobApplicants,
  getApplicationDetail,
  updateApplicationStatus,
  // Exported for job controller sync
  memoryRecruiterJobs,
  memoryRecruiterProfiles
};
