const mongoose = require('mongoose');
const Job = require('../models/Job');
const Application = require('../models/Application');
const Resume = require('../models/Resume');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const { matchResumeWithJob } = require('../utils/atsAnalyzer');
const aiService = require('../services/aiService');
const {
  memoryApplications,
  memoryResumes,
  DEFAULT_JOBS
} = require('./candidateController');
const { memoryRecruiterJobs } = require('./recruiterController');

/**
 * Check if MongoDB Atlas is currently connected
 */
const isMongoConnected = () => {
  return mongoose.connection.readyState === 1;
};

/**
 * Helper to get all current in-memory jobs (combines DEFAULT_JOBS + custom created jobs)
 */
const getAllMemoryJobs = () => {
  const customJobs = Array.from(memoryRecruiterJobs.values());
  const combined = [...DEFAULT_JOBS];
  for (const cj of customJobs) {
    const cjId = (cj._id || cj.id).toString();
    if (!combined.some((j) => (j._id || j.id).toString() === cjId)) {
      combined.unshift(cj);
    }
  }
  return combined;
};

/**
 * Helper to normalize skills format
 */
const formatSkillsArray = (skills = []) => {
  if (!Array.isArray(skills)) return [];
  return skills.map((s) => {
    if (typeof s === 'string') {
      return { name: s.trim(), isRequired: true, importanceWeight: 1.0 };
    }
    return {
      name: s.name ? String(s.name).trim() : 'Skill',
      isRequired: s.isRequired !== false,
      importanceWeight: typeof s.importanceWeight === 'number' ? s.importanceWeight : 1.0
    };
  });
};

/**
 * @desc Get all jobs with multi-dimensional filtering (search, location, skill, experience, jobType, status)
 * @route GET /api/jobs
 * @access Public / Authenticated (Candidate/Recruiter)
 */
const getJobs = async (req, res) => {
  try {
    const {
      search,
      q,
      location,
      skill,
      skills,
      experienceLevel,
      experience,
      jobType,
      status,
      salaryMin,
      salaryMax,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1,
      limit = 50
    } = req.query;

    const searchTerm = (search || q || '').trim().toLowerCase();
    const locFilter = (location || '').trim().toLowerCase();
    const expFilter = (experienceLevel || experience || '').trim().toLowerCase();
    const typeFilter = (jobType || '').trim().toLowerCase();
    const statusFilter = (status || 'active').trim().toLowerCase();

    // Skill filter: supports comma-separated or single skill
    const skillTerms = (skills || skill || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    let rawJobs = [];
    let applications = [];

    // Optional candidate skills for match scoring if user is authenticated candidate
    let candidateSkills = null;
    let candidateResume = null;
    let candidateAtsScore = null;
    let candidateAppliedJobIds = new Set();

    if (req.user) {
      const userId = req.user._id ? req.user._id.toString() : req.user.id;
      if (req.user.role === 'candidate') {
        if (isMongoConnected()) {
          const resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
          if (resume && resume.parsedData?.skills) {
            candidateResume = resume;
            candidateSkills = resume.parsedData.skills;
            const analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
            candidateAtsScore = analysis?.atsScore ?? null;
          }
          const userApps = await Application.find({ candidateId: userId }).select('jobId');
          userApps.forEach((app) => candidateAppliedJobIds.add(app.jobId.toString()));
        } else {
          const resume = memoryResumes.get(userId);
          if (resume && resume.parsedData?.skills) {
            candidateResume = resume;
            candidateSkills = resume.parsedData.skills;
          }
          Array.from(memoryApplications.values())
            .filter((app) => (app.candidateId || '').toString() === userId)
            .forEach((app) => candidateAppliedJobIds.add((app.jobId || '').toString()));
        }
      }
    }

    if (isMongoConnected()) {
      // Build MongoDB query
      const query = {};

      // Status filter
      if (statusFilter !== 'all') {
        query.status = statusFilter;
      }

      // Keyword search across title, company, description, requirements
      if (searchTerm) {
        query.$or = [
          { title: { $regex: searchTerm, $options: 'i' } },
          { company: { $regex: searchTerm, $options: 'i' } },
          { description: { $regex: searchTerm, $options: 'i' } },
          { requirements: { $regex: searchTerm, $options: 'i' } }
        ];
      }

      // Location filter
      if (locFilter && locFilter !== 'all') {
        if (locFilter === 'remote') {
          query.$or = (query.$or || []).concat([
            { location: { $regex: 'remote', $options: 'i' } },
            { jobType: 'remote' }
          ]);
        } else {
          query.location = { $regex: locFilter, $options: 'i' };
        }
      }

      // Experience Level filter
      if (expFilter && expFilter !== 'all') {
        query.experienceLevel = expFilter;
      }

      // Job Type filter
      if (typeFilter && typeFilter !== 'all') {
        query.jobType = typeFilter;
      }

      // Salary filters
      if (salaryMin) {
        query.salaryMax = { $gte: Number(salaryMin) };
      }
      if (salaryMax) {
        query.salaryMin = { $lte: Number(salaryMax) };
      }

      // Skills filter
      if (skillTerms.length > 0) {
        query['skills.name'] = {
          $in: skillTerms.map((s) => new RegExp(s, 'i'))
        };
      }

      const sortOptions = {};
      sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

      rawJobs = await Job.find(query).sort(sortOptions);

      // Fetch applications counts
      const jobIds = rawJobs.map((j) => j._id);
      applications = await Application.find({ jobId: { $in: jobIds } }).select('jobId');
    } else {
      // Offline in-memory filtering
      const allJobs = getAllMemoryJobs();

      rawJobs = allJobs.filter((job) => {
        // Status filter
        if (statusFilter !== 'all' && (job.status || 'active').toLowerCase() !== statusFilter) {
          return false;
        }

        // Search filter
        if (searchTerm) {
          const matchTitle = (job.title || '').toLowerCase().includes(searchTerm);
          const matchCompany = (job.company || '').toLowerCase().includes(searchTerm);
          const matchDesc = (job.description || '').toLowerCase().includes(searchTerm);
          const matchReq = (job.requirements || '').toLowerCase().includes(searchTerm);
          const matchSkill = (job.skills || []).some((s) => {
            const sName = typeof s === 'string' ? s : s.name;
            return (sName || '').toLowerCase().includes(searchTerm);
          });
          if (!matchTitle && !matchCompany && !matchDesc && !matchReq && !matchSkill) {
            return false;
          }
        }

        // Location filter
        if (locFilter && locFilter !== 'all') {
          const locStr = (job.location || '').toLowerCase();
          const isJobRemote = locStr.includes('remote') || (job.jobType || '').toLowerCase() === 'remote';
          if (locFilter === 'remote') {
            if (!isJobRemote) return false;
          } else if (!locStr.includes(locFilter)) {
            return false;
          }
        }

        // Experience Level filter
        if (expFilter && expFilter !== 'all') {
          if ((job.experienceLevel || '').toLowerCase() !== expFilter) {
            return false;
          }
        }

        // Job Type filter
        if (typeFilter && typeFilter !== 'all') {
          if ((job.jobType || '').toLowerCase() !== typeFilter) {
            return false;
          }
        }

        // Salary range filters
        if (salaryMin && job.salaryMax && Number(job.salaryMax) < Number(salaryMin)) {
          return false;
        }
        if (salaryMax && job.salaryMin && Number(job.salaryMin) > Number(salaryMax)) {
          return false;
        }

        // Skill terms filter
        if (skillTerms.length > 0) {
          const jobSkillNames = (job.skills || []).map((s) => {
            const name = typeof s === 'string' ? s : s.name;
            return (name || '').toLowerCase();
          });
          const hasMatchingSkill = skillTerms.some((st) =>
            jobSkillNames.some((jsn) => jsn.includes(st))
          );
          if (!hasMatchingSkill) return false;
        }

        return true;
      });

      applications = Array.from(memoryApplications.values());
    }

    // Format jobs with calculated metadata and match scores
    const formattedJobs = rawJobs.map((job) => {
      const jobIdStr = (job._id || job.id).toString();
      const jobAppsCount = applications.filter((app) => {
        const appId = app.jobId?._id || app.jobId?.id || app.jobId;
        return (appId || '').toString() === jobIdStr;
      }).length;

      const formattedSkills = formatSkillsArray(job.skills);
      const skillNames = formattedSkills.map((s) => s.name);

      let matchScore = null;
      let skillMatchPercentage = null;
      let weightedSkillMatchPercentage = null;
      let matchRating = null;
      let overlapTier = null;
      let matchReason = null;
      let recommendationReasons = [];
      let matchBreakdown = null;
      let matchedSkills = [];
      let missingSkills = [];
      let recommendations = [];

      if (candidateSkills) {
        const matchResult = matchResumeWithJob(
          candidateSkills,
          {
            ...job,
            skills: formattedSkills
          },
          {
            atsScore: candidateAtsScore,
            extractedText: candidateResume?.extractedText || '',
            experience: candidateResume?.parsedData?.experience ?? null
          }
        );
        matchScore = matchResult.matchScore;
        skillMatchPercentage = matchResult.skillMatchPercentage;
        weightedSkillMatchPercentage = matchResult.weightedSkillMatchPercentage;
        matchRating = matchResult.matchRating;
        overlapTier = matchResult.overlapTier;
        matchReason = matchResult.matchReason;
        recommendationReasons = matchResult.recommendationReasons || [];
        matchBreakdown = matchResult.matchBreakdown;
        matchedSkills = matchResult.matchedSkills;
        missingSkills = matchResult.missingSkills;
        recommendations = matchResult.recommendations;
      }

      return {
        id: jobIdStr,
        recruiterId: job.recruiterId ? (job.recruiterId._id || job.recruiterId).toString() : null,
        title: job.title,
        company: job.company,
        location: job.location,
        jobType: job.jobType || 'full-time',
        experienceLevel: job.experienceLevel || 'entry',
        description: job.description,
        requirements: job.requirements || '',
        salaryMin: job.salaryMin || null,
        salaryMax: job.salaryMax || null,
        status: job.status || 'active',
        skills: formattedSkills,
        requiredSkills: skillNames,
        applicantsCount: jobAppsCount,
        matchScore: matchScore !== null ? matchScore : undefined,
        matchRating: matchRating || undefined,
        overlapTier: overlapTier || undefined,
        matchReason: matchReason || undefined,
        recommendationReasons: candidateSkills ? recommendationReasons : undefined,
        skillMatchPercentage: skillMatchPercentage !== null ? skillMatchPercentage : undefined,
        weightedSkillMatchPercentage: weightedSkillMatchPercentage !== null ? weightedSkillMatchPercentage : undefined,
        matchBreakdown: matchBreakdown || undefined,
        matchedSkills: candidateSkills ? matchedSkills : undefined,
        missingSkills: candidateSkills ? missingSkills : undefined,
        recommendations: candidateSkills ? recommendations : undefined,
        hasApplied: candidateAppliedJobIds.has(jobIdStr),
        createdAt: job.createdAt,
        updatedAt: job.updatedAt || job.createdAt
      };
    });

    // If sorting by matchScore descending
    if (sortBy === 'matchScore' && candidateSkills) {
      formattedJobs.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
    }

    // Pagination
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 50);
    const totalCount = formattedJobs.length;
    const paginatedJobs = formattedJobs.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return res.status(200).json({
      status: 'success',
      totalJobs: totalCount,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(totalCount / limitNum),
      filtersApplied: {
        search: searchTerm || null,
        location: locFilter || null,
        skill: skillTerms.length > 0 ? skillTerms : null,
        experienceLevel: expFilter || null,
        jobType: typeFilter || null,
        status: statusFilter
      },
      jobs: paginatedJobs
    });
  } catch (error) {
    console.error('Job Controller Get Jobs Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve job listings',
      error: error.message
    });
  }
};

/**
 * @desc Get dynamic filter metadata (unique locations, popular skills, experience levels, types, salary range)
 * @route GET /api/jobs/filters
 * @access Public / Authenticated
 */
const getJobFilters = async (req, res) => {
  try {
    let jobs = [];

    if (isMongoConnected()) {
      jobs = await Job.find({ status: 'active' }).select('location jobType experienceLevel skills salaryMin salaryMax');
    } else {
      jobs = getAllMemoryJobs().filter((j) => (j.status || 'active') === 'active');
    }

    // Extract unique locations
    const locationsSet = new Set();
    const skillsMap = new Map();
    let minSalary = Infinity;
    let maxSalary = 0;

    jobs.forEach((job) => {
      if (job.location) {
        // Clean and add location
        const loc = job.location.trim();
        locationsSet.add(loc);
      }

      if (job.salaryMin && Number(job.salaryMin) > 0) {
        minSalary = Math.min(minSalary, Number(job.salaryMin));
      }
      if (job.salaryMax && Number(job.salaryMax) > 0) {
        maxSalary = Math.max(maxSalary, Number(job.salaryMax));
      }

      const jobSkills = job.skills || [];
      jobSkills.forEach((s) => {
        const sName = typeof s === 'string' ? s.trim() : (s.name || '').trim();
        if (sName) {
          skillsMap.set(sName, (skillsMap.get(sName) || 0) + 1);
        }
      });
    });

    // Sort popular skills by frequency
    const popularSkills = Array.from(skillsMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));

    return res.status(200).json({
      status: 'success',
      totalActiveJobs: jobs.length,
      locations: Array.from(locationsSet).sort(),
      skills: popularSkills,
      experienceLevels: [
        { key: 'entry', label: 'Entry Level (0-2 yrs)' },
        { key: 'mid', label: 'Mid Level (2-5 yrs)' },
        { key: 'senior', label: 'Senior Level (5-8 yrs)' },
        { key: 'lead', label: 'Lead / Principal (8+ yrs)' }
      ],
      jobTypes: [
        { key: 'full-time', label: 'Full-Time' },
        { key: 'part-time', label: 'Part-Time' },
        { key: 'contract', label: 'Contract' },
        { key: 'internship', label: 'Internship' },
        { key: 'remote', label: 'Remote' }
      ],
      salaryRange: {
        min: minSalary === Infinity ? 0 : minSalary,
        max: maxSalary === 0 ? 2000000 : maxSalary
      }
    });
  } catch (error) {
    console.error('Job Filters Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve job filter options',
      error: error.message
    });
  }
};

/**
 * @desc Get single job detail by ID
 * @route GET /api/jobs/:id
 * @access Public / Authenticated
 */
const getJobById = async (req, res) => {
  try {
    const { id } = req.params;
    let job = null;
    let applicantsCount = 0;

    if (isMongoConnected()) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        job = await Job.findById(id).populate('recruiterId', 'name email companyName companyWebsite');
        if (job) {
          applicantsCount = await Application.countDocuments({ jobId: job._id });
        }
      }
    } else {
      const allJobs = getAllMemoryJobs();
      job = allJobs.find((j) => (j._id || j.id).toString() === id);
      if (job) {
        applicantsCount = Array.from(memoryApplications.values()).filter(
          (app) => (app.jobId || '').toString() === id
        ).length;
      }
    }

    if (!job) {
      return res.status(404).json({
        status: 'fail',
        message: 'Job posting not found'
      });
    }

    const formattedSkills = formatSkillsArray(job.skills);

    // If authenticated candidate, compute match details
    let matchScore = null;
    let skillMatchPercentage = null;
    let weightedSkillMatchPercentage = null;
    let matchRating = null;
    let overlapTier = null;
    let matchReason = null;
    let recommendationReasons = [];
    let matchBreakdown = null;
    let matchedSkills = [];
    let missingSkills = [];
    let recommendations = [];
    let hasApplied = false;

    if (req.user && req.user.role === 'candidate') {
      const userId = req.user._id ? req.user._id.toString() : req.user.id;
      let resume = null;
      let atsScore = null;

      if (isMongoConnected()) {
        resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
        if (resume) {
          const analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
          atsScore = analysis?.atsScore ?? null;
        }
        const existingApp = await Application.findOne({ jobId: job._id, candidateId: userId });
        hasApplied = !!existingApp;
      } else {
        resume = memoryResumes.get(userId);
        hasApplied = Array.from(memoryApplications.values()).some(
          (app) =>
            (app.candidateId || '').toString() === userId &&
            (app.jobId || '').toString() === id
        );
      }

      if (resume && resume.parsedData?.skills) {
        const matchResult = matchResumeWithJob(
          resume.parsedData.skills,
          {
            ...job,
            skills: formattedSkills
          },
          {
            atsScore,
            extractedText: resume.extractedText || '',
            experience: resume.parsedData?.experience ?? null
          }
        );
        matchScore = matchResult.matchScore;
        skillMatchPercentage = matchResult.skillMatchPercentage;
        weightedSkillMatchPercentage = matchResult.weightedSkillMatchPercentage;
        matchRating = matchResult.matchRating;
        overlapTier = matchResult.overlapTier;
        matchReason = matchResult.matchReason;
        recommendationReasons = matchResult.recommendationReasons || [];
        matchBreakdown = matchResult.matchBreakdown;
        matchedSkills = matchResult.matchedSkills;
        missingSkills = matchResult.missingSkills;
        recommendations = matchResult.recommendations;
      }
    }

    return res.status(200).json({
      status: 'success',
      job: {
        id: (job._id || job.id).toString(),
        recruiterId: job.recruiterId ? (job.recruiterId._id || job.recruiterId).toString() : null,
        title: job.title,
        company: job.company,
        location: job.location,
        jobType: job.jobType,
        experienceLevel: job.experienceLevel,
        description: job.description,
        requirements: job.requirements || '',
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        status: job.status,
        skills: formattedSkills,
        requiredSkills: formattedSkills.map((s) => s.name),
        applicantsCount,
        hasApplied,
        matchScore: matchScore !== null ? matchScore : undefined,
        matchRating: matchRating || undefined,
        overlapTier: overlapTier || undefined,
        matchReason: matchReason || undefined,
        recommendationReasons: matchScore !== null ? recommendationReasons : undefined,
        skillMatchPercentage: skillMatchPercentage !== null ? skillMatchPercentage : undefined,
        weightedSkillMatchPercentage: weightedSkillMatchPercentage !== null ? weightedSkillMatchPercentage : undefined,
        matchBreakdown: matchBreakdown || undefined,
        matchedSkills: matchScore !== null ? matchedSkills : undefined,
        missingSkills: matchScore !== null ? missingSkills : undefined,
        recommendations: matchScore !== null ? recommendations : undefined,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt || job.createdAt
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
 * @desc Create a new job opening
 * @route POST /api/jobs
 * @access Private (Recruiter / Admin)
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
        message: 'Title, location, and description are required.'
      });
    }

    const companyName = company || req.user.companyName || 'TechCorp Solutions';
    const formattedSkills = formatSkillsArray(skills);

    let savedJob;

    if (isMongoConnected()) {
      savedJob = await Job.create({
        recruiterId,
        title: title.trim(),
        company: companyName.trim(),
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
        company: companyName.trim(),
        location: location.trim(),
        jobType,
        experienceLevel,
        description: description.trim(),
        requirements: requirements.trim(),
        salaryMin: salaryMin ? Number(salaryMin) : null,
        salaryMax: salaryMax ? Number(salaryMax) : null,
        status,
        skills: formattedSkills,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      memoryRecruiterJobs.set(generatedId, savedJob);
      DEFAULT_JOBS.unshift(savedJob);
    }

    return res.status(201).json({
      status: 'success',
      message: 'Job posting created successfully',
      job: {
        id: (savedJob._id || savedJob.id).toString(),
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
 * @desc Update an existing job opening
 * @route PUT /api/jobs/:id
 * @access Private (Recruiter / Admin)
 */
const updateJob = async (req, res) => {
  try {
    const { id } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;
    const updates = { ...req.body };

    if (updates.skills && Array.isArray(updates.skills)) {
      updates.skills = formatSkillsArray(updates.skills);
    }
    if (updates.salaryMin !== undefined) {
      updates.salaryMin = updates.salaryMin ? Number(updates.salaryMin) : null;
    }
    if (updates.salaryMax !== undefined) {
      updates.salaryMax = updates.salaryMax ? Number(updates.salaryMax) : null;
    }

    let updatedJob = null;

    if (isMongoConnected()) {
      // Find job first to check ownership if recruiter
      const existingJob = await Job.findById(id);
      if (!existingJob) {
        return res.status(404).json({
          status: 'fail',
          message: 'Job posting not found'
        });
      }

      // Check ownership unless admin
      if (req.user.role !== 'admin' && existingJob.recruiterId.toString() !== recruiterId) {
        return res.status(403).json({
          status: 'fail',
          message: 'You are not authorized to update this job posting'
        });
      }

      updatedJob = await Job.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      );
    } else {
      const allJobs = getAllMemoryJobs();
      const existing =
        memoryRecruiterJobs.get(id) ||
        allJobs.find((j) => (j._id || j.id).toString() === id);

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
        id,
        updatedAt: new Date().toISOString()
      };

      memoryRecruiterJobs.set(id, updatedJob);

      const defIdx = DEFAULT_JOBS.findIndex((j) => (j._id || j.id).toString() === id);
      if (defIdx !== -1) {
        DEFAULT_JOBS[defIdx] = updatedJob;
      }
    }

    return res.status(200).json({
      status: 'success',
      message: 'Job posting updated successfully',
      job: {
        id: (updatedJob._id || updatedJob.id).toString(),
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
        updatedAt: updatedJob.updatedAt || updatedJob.createdAt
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
 * @desc Delete a job posting and its applications
 * @route DELETE /api/jobs/:id
 * @access Private (Recruiter / Admin)
 */
const deleteJob = async (req, res) => {
  try {
    const { id } = req.params;
    const recruiterId = req.user._id ? req.user._id.toString() : req.user.id;

    if (isMongoConnected()) {
      const existingJob = await Job.findById(id);
      if (!existingJob) {
        return res.status(404).json({
          status: 'fail',
          message: 'Job posting not found'
        });
      }

      if (req.user.role !== 'admin' && existingJob.recruiterId.toString() !== recruiterId) {
        return res.status(403).json({
          status: 'fail',
          message: 'You are not authorized to delete this job posting'
        });
      }

      await Job.findByIdAndDelete(id);
      await Application.deleteMany({ jobId: id });
    } else {
      memoryRecruiterJobs.delete(id);
      const defIdx = DEFAULT_JOBS.findIndex((j) => (j._id || j.id).toString() === id);
      if (defIdx !== -1) {
        DEFAULT_JOBS.splice(defIdx, 1);
      }

      // Remove applications for this job in memory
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
 * @desc Compare resume skills (or resume text) against a job or custom required skills
 * @route POST /api/jobs/compare-skills
 * @route POST /api/jobs/:id/compare
 */
const compareSkillsForJob = async (req, res) => {
  try {
    const jobId = req.params.id || req.body?.jobId || null;
    const {
      resumeSkills,
      resumeText,
      jobSkills,
      requiredSkills,
      jobTitle,
      jobDescription,
      jobRequirements,
      atsScore
    } = req.body || {};

    let job = null;
    if (jobId) {
      if (isMongoConnected()) {
        if (mongoose.Types.ObjectId.isValid(jobId)) {
          job = await Job.findById(jobId);
        }
      } else {
        job = getAllMemoryJobs().find((j) => (j._id || j.id).toString() === jobId.toString()) || null;
      }
      if (!job) {
        return res.status(404).json({
          status: 'fail',
          message: 'Job posting not found'
        });
      }
    }

    let effectiveResumeSkills = Array.isArray(resumeSkills) ? resumeSkills : [];
    let effectiveResumeText = resumeText || '';
    let effectiveAtsScore = atsScore ?? null;
    let effectiveExperience = null;

    if (effectiveResumeSkills.length === 0 && !effectiveResumeText && req.user) {
      const userId = req.user._id ? req.user._id.toString() : req.user.id;
      let resume = null;
      if (isMongoConnected()) {
        resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
        if (resume && effectiveAtsScore === null) {
          const analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
          effectiveAtsScore = analysis?.atsScore ?? null;
        }
      } else {
        resume = memoryResumes.get(userId) || null;
      }
      if (resume) {
        effectiveResumeSkills = resume.parsedData?.skills || [];
        effectiveResumeText = resume.extractedText || '';
        effectiveExperience = resume.parsedData?.experience ?? null;
      }
    }

    const effectiveJobSkills = jobSkills || requiredSkills || (job ? formatSkillsArray(job.skills) : null);
    const effectiveTitle = jobTitle || job?.title || '';
    const effectiveDesc = jobDescription || job?.description || '';
    const effectiveReqs = jobRequirements || job?.requirements || '';

    if ((!effectiveJobSkills || effectiveJobSkills.length === 0) && !effectiveDesc && !effectiveReqs) {
      return res.status(400).json({
        status: 'fail',
        message: 'Provide a valid jobId or requiredSkills/jobSkills/jobDescription to compare against.'
      });
    }

    const comparison = await aiService.compareSkillsWithAiService({
      resumeSkills: effectiveResumeSkills,
      jobSkills: effectiveJobSkills,
      jobTitle: effectiveTitle,
      jobDescription: effectiveDesc,
      jobRequirements: effectiveReqs,
      atsScore: effectiveAtsScore,
      resumeText: effectiveResumeText,
      experience: effectiveExperience
    });

    return res.status(200).json({
      status: 'success',
      comparison: {
        jobId: job ? (job._id || job.id).toString() : null,
        jobTitle: effectiveTitle || null,
        company: job?.company || null,
        source: comparison.source,
        matchedSkills: comparison.matchedSkills,
        missingSkills: comparison.missingSkills,
        requiredMatchedSkills: comparison.requiredMatchedSkills,
        requiredMissingSkills: comparison.requiredMissingSkills,
        preferredMatchedSkills: comparison.preferredMatchedSkills,
        preferredMissingSkills: comparison.preferredMissingSkills,
        skillMatchPercentage: comparison.skillMatchPercentage,
        weightedSkillMatchPercentage: comparison.weightedSkillMatchPercentage,
        overallSkillCoveragePercentage: comparison.overallSkillCoveragePercentage,
        matchScore: comparison.matchScore,
        matchRating: comparison.matchRating,
        overlapTier: comparison.overlapTier,
        matchReason: comparison.matchReason,
        recommendationReasons: comparison.recommendationReasons,
        requiredMatchedCount: comparison.requiredMatchedCount,
        requiredTotalCount: comparison.requiredTotalCount,
        matchBreakdown: comparison.matchBreakdown,
        recommendations: comparison.recommendations
      }
    });
  } catch (error) {
    console.error('Compare Skills For Job Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to compare resume skills with job skills',
      error: error.message
    });
  }
};

module.exports = {
  getJobs,
  getJobFilters,
  getJobById,
  createJob,
  updateJob,
  deleteJob,
  compareSkillsForJob
};
