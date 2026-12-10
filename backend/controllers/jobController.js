const mongoose = require('mongoose');
const Job = require('../models/Job');
const Company = require('../models/Company');
const Application = require('../models/Application');
const Resume = require('../models/Resume');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const localStore = require('../utils/localStore');
const { matchResumeWithJob } = require('../utils/atsAnalyzer');
const aiService = require('../services/aiService');

const isMongoConnected = () => mongoose.connection.readyState === 1;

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

const loadCompaniesMap = async () => {
  const byId = new Map();
  const byRecruiter = new Map();
  if (isMongoConnected()) {
    const companies = await Company.find({});
    companies.forEach((c) => {
      byId.set(c._id.toString(), c);
      if (c.recruiterId) byRecruiter.set(c.recruiterId.toString(), c);
    });
  } else {
    const companies = localStore.findAll('companies');
    companies.forEach((c) => {
      byId.set(localStore.getId(c), c);
      if (c.recruiterId) byRecruiter.set(String(c.recruiterId), c);
    });
  }
  return { byId, byRecruiter };
};

/**
 * @desc Get all jobs with multi-dimensional filtering
 * @route GET /api/jobs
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

    const skillTerms = (skills || skill || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    let rawJobs = [];
    let applications = [];

    let candidateSkills = null;
    let candidateResume = null;
    let candidateAtsScore = null;
    const candidateAppliedJobIds = new Set();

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
          const userResumes = localStore
            .findAll('resumes', (r) => String(r.userId) === userId)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          const resume = userResumes[0] || null;
          if (resume && resume.parsedData?.skills) {
            candidateResume = resume;
            candidateSkills = resume.parsedData.skills;
            const resumeId = localStore.getId(resume);
            const analyses = localStore
              .findAll('analyses', (a) => String(a.resumeId) === resumeId)
              .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            candidateAtsScore = analyses[0]?.atsScore ?? null;
          }
          localStore
            .findAll('applications', (app) => String(app.candidateId) === userId)
            .forEach((app) => candidateAppliedJobIds.add(String(app.jobId)));
        }
      }
    }

    if (isMongoConnected()) {
      const query = {};
      if (statusFilter !== 'all') {
        query.status = statusFilter;
      }
      if (searchTerm) {
        query.$or = [
          { title: { $regex: searchTerm, $options: 'i' } },
          { company: { $regex: searchTerm, $options: 'i' } },
          { description: { $regex: searchTerm, $options: 'i' } },
          { requirements: { $regex: searchTerm, $options: 'i' } }
        ];
      }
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
      if (expFilter && expFilter !== 'all') {
        query.experienceLevel = expFilter;
      }
      if (typeFilter && typeFilter !== 'all') {
        query.jobType = typeFilter;
      }
      if (salaryMin) {
        query.salaryMax = { $gte: Number(salaryMin) };
      }
      if (salaryMax) {
        query.salaryMin = { $lte: Number(salaryMax) };
      }
      if (skillTerms.length > 0) {
        query['skills.name'] = {
          $in: skillTerms.map((s) => new RegExp(s, 'i'))
        };
      }

      const sortOptions = {};
      sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

      rawJobs = await Job.find(query).sort(sortOptions);
      const jobIds = rawJobs.map((j) => j._id);
      applications = await Application.find({ jobId: { $in: jobIds } }).select('jobId');
    } else {
      const allJobs = localStore
        .findAll('jobs')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      rawJobs = allJobs.filter((job) => {
        if (statusFilter !== 'all' && (job.status || 'active').toLowerCase() !== statusFilter) {
          return false;
        }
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
        if (locFilter && locFilter !== 'all') {
          const locStr = (job.location || '').toLowerCase();
          const isJobRemote = locStr.includes('remote') || (job.jobType || '').toLowerCase() === 'remote';
          if (locFilter === 'remote') {
            if (!isJobRemote) return false;
          } else if (!locStr.includes(locFilter)) {
            return false;
          }
        }
        if (expFilter && expFilter !== 'all' && (job.experienceLevel || '').toLowerCase() !== expFilter) {
          return false;
        }
        if (typeFilter && typeFilter !== 'all' && (job.jobType || '').toLowerCase() !== typeFilter) {
          return false;
        }
        if (salaryMin && job.salaryMax && Number(job.salaryMax) < Number(salaryMin)) {
          return false;
        }
        if (salaryMax && job.salaryMin && Number(job.salaryMin) > Number(salaryMax)) {
          return false;
        }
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

      applications = localStore.findAll('applications');
    }

    const { byId: companyById, byRecruiter: companyByRecruiter } = await loadCompaniesMap();

    const formattedJobs = rawJobs.map((job) => {
      const jobIdStr = (job._id || job.id).toString();
      const jobAppsCount = applications.filter((app) => {
        const appId = app.jobId?._id || app.jobId?.id || app.jobId;
        return (appId || '').toString() === jobIdStr;
      }).length;

      const formattedSkills = formatSkillsArray(job.skills);
      const skillNames = formattedSkills.map((s) => s.name);

      const cid = job.companyId ? String(job.companyId._id || job.companyId) : '';
      const rid = job.recruiterId ? String(job.recruiterId._id || job.recruiterId) : '';
      const comp = (cid && companyById.get(cid)) || (rid && companyByRecruiter.get(rid)) || null;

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
        recruiterId: rid || null,
        companyId: comp ? (comp._id || comp.id).toString() : (cid || null),
        title: job.title,
        company: comp?.name || job.company,
        companyLogo: comp?.logo || null,
        companyDescription: comp?.description || '',
        location: job.location,
        jobType: job.jobType || 'full-time',
        experienceLevel: job.experienceLevel || 'entry',
        experience: job.experience || '',
        qualification: job.qualification || '',
        description: job.description,
        requirements: job.requirements || '',
        salary: job.salary || '',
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

    if (sortBy === 'matchScore' && candidateSkills) {
      formattedJobs.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
    }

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
 * @desc Get dynamic filter metadata
 * @route GET /api/jobs/filters
 */
const getJobFilters = async (req, res) => {
  try {
    let jobs = [];

    if (isMongoConnected()) {
      jobs = await Job.find({ status: 'active' }).select('location jobType experienceLevel skills salaryMin salaryMax');
    } else {
      jobs = localStore.findAll('jobs', (j) => (j.status || 'active') === 'active');
    }

    const locationsSet = new Set();
    const skillsMap = new Map();
    let minSalary = Infinity;
    let maxSalary = 0;

    jobs.forEach((job) => {
      if (job.location) {
        locationsSet.add(job.location.trim());
      }
      if (job.salaryMin && Number(job.salaryMin) > 0) {
        minSalary = Math.min(minSalary, Number(job.salaryMin));
      }
      if (job.salaryMax && Number(job.salaryMax) > 0) {
        maxSalary = Math.max(maxSalary, Number(job.salaryMax));
      }
      (job.skills || []).forEach((s) => {
        const sName = typeof s === 'string' ? s.trim() : (s.name || '').trim();
        if (sName) {
          skillsMap.set(sName, (skillsMap.get(sName) || 0) + 1);
        }
      });
    });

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
      job = localStore.findOne('jobs', (j) => localStore.getId(j) === String(id));
      if (job) {
        applicantsCount = localStore.findAll('applications', (app) => String(app.jobId) === String(id)).length;
      }
    }

    if (!job) {
      return res.status(404).json({
        status: 'fail',
        message: 'Job posting not found'
      });
    }

    const { byId: companyById, byRecruiter: companyByRecruiter } = await loadCompaniesMap();
    const cid = job.companyId ? String(job.companyId._id || job.companyId) : '';
    const rid = job.recruiterId ? String(job.recruiterId._id || job.recruiterId) : '';
    const comp = (cid && companyById.get(cid)) || (rid && companyByRecruiter.get(rid)) || null;

    const formattedSkills = formatSkillsArray(job.skills);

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
        const userResumes = localStore
          .findAll('resumes', (r) => String(r.userId) === userId)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        resume = userResumes[0] || null;
        if (resume) {
          const resumeId = localStore.getId(resume);
          const analyses = localStore
            .findAll('analyses', (a) => String(a.resumeId) === resumeId)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          atsScore = analyses[0]?.atsScore ?? null;
        }
        hasApplied = Boolean(
          localStore.findOne(
            'applications',
            (app) => String(app.candidateId) === userId && String(app.jobId) === String(id)
          )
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
        recruiterId: rid || null,
        companyId: comp ? (comp._id || comp.id).toString() : (cid || null),
        title: job.title,
        company: comp?.name || job.company,
        companyLogo: comp?.logo || null,
        companyDescription: comp?.description || '',
        location: job.location,
        jobType: job.jobType,
        experienceLevel: job.experienceLevel,
        experience: job.experience || '',
        qualification: job.qualification || '',
        description: job.description,
        requirements: job.requirements || '',
        salary: job.salary || '',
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
 * @desc Create a new job opening (delegates to shared recruiter logic)
 * @route POST /api/jobs
 */
const recruiterController = require('./recruiterController');
const createJob = recruiterController.createJob;
const updateJob = recruiterController.updateJob;
const deleteJob = recruiterController.deleteJob;

/**
 * @desc Compare resume skills against a job or custom required skills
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
        job = localStore.findOne('jobs', (j) => localStore.getId(j) === String(jobId));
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
        const userResumes = localStore
          .findAll('resumes', (r) => String(r.userId) === userId)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        resume = userResumes[0] || null;
        if (resume && effectiveAtsScore === null) {
          const resumeId = localStore.getId(resume);
          const analyses = localStore
            .findAll('analyses', (a) => String(a.resumeId) === resumeId)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          effectiveAtsScore = analyses[0]?.atsScore ?? null;
        }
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
