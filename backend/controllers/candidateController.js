const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../models/User');
const Resume = require('../models/Resume');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const Job = require('../models/Job');
const Application = require('../models/Application');
const { parseResume } = require('../utils/resumeParser');
const {
  calculateAtsScore,
  matchResumeWithJob,
  recommendJobsForCandidate
} = require('../utils/atsAnalyzer');
const aiService = require('../services/aiService');

// In-memory fallback stores when MongoDB is disconnected or in offline dev
const memoryResumes = new Map();
const memoryAnalyses = new Map();
const memoryApplications = new Map();
const memoryProfiles = new Map();

// Default seed jobs for fallback
const DEFAULT_JOBS = [
  {
    _id: '65f000000000000000000001',
    id: '65f000000000000000000001',
    title: 'Full Stack Web Developer',
    company: 'TechCorp Solutions',
    location: 'Bengaluru, India (Hybrid)',
    jobType: 'full-time',
    experienceLevel: 'mid',
    description:
      'We are looking for a skilled Full Stack Developer to build modern web applications using React, Node.js, and SQL/NoSQL databases.',
    requirements:
      'Proficiency in React, Node.js, Express, REST APIs, and modern database management.',
    salaryMin: 600000,
    salaryMax: 1200000,
    status: 'active',
    skills: [
      { name: 'React.js', isRequired: true },
      { name: 'Node.js', isRequired: true },
      { name: 'Express.js', isRequired: true },
      { name: 'MySQL', isRequired: true },
      { name: 'Docker', isRequired: false }
    ],
    createdAt: new Date(Date.now() - 5 * 86400000).toISOString()
  },
  {
    _id: '65f000000000000000000002',
    id: '65f000000000000000000002',
    title: 'AI / ML Engineer',
    company: 'TechCorp Solutions',
    location: 'Remote',
    jobType: 'full-time',
    experienceLevel: 'entry',
    description:
      'Join our AI team to build intelligent document processing and natural language processing pipelines using Python, FastAPI, and ML models.',
    requirements:
      'Hands-on experience with Python, FastAPI, NLP text extraction, and Machine Learning concepts.',
    salaryMin: 700000,
    salaryMax: 1400000,
    status: 'active',
    skills: [
      { name: 'Python', isRequired: true },
      { name: 'FastAPI', isRequired: true },
      { name: 'Machine Learning', isRequired: true },
      { name: 'NLP', isRequired: true },
      { name: 'Docker', isRequired: false }
    ],
    createdAt: new Date(Date.now() - 2 * 86400000).toISOString()
  },
  {
    _id: '65f000000000000000000003',
    id: '65f000000000000000000003',
    title: 'Frontend React Engineer',
    company: 'InnoTech Labs',
    location: 'Hyderabad, India (On-site)',
    jobType: 'full-time',
    experienceLevel: 'mid',
    description:
      'Seeking a creative Frontend Engineer specialized in React, TypeScript, and responsive modern web UIs.',
    requirements: 'Strong experience with React, TypeScript, Tailwind CSS, and state management.',
    salaryMin: 800000,
    salaryMax: 1300000,
    status: 'active',
    skills: [
      { name: 'React.js', isRequired: true },
      { name: 'TypeScript', isRequired: true },
      { name: 'JavaScript', isRequired: true },
      { name: 'Tailwind CSS', isRequired: true },
      { name: 'Git', isRequired: false }
    ],
    createdAt: new Date(Date.now() - 1 * 86400000).toISOString()
  },
  {
    _id: '65f000000000000000000004',
    id: '65f000000000000000000004',
    title: 'Senior Backend & Cloud Engineer',
    company: 'CloudScale Systems',
    location: 'Bengaluru, India (Hybrid)',
    jobType: 'full-time',
    experienceLevel: 'senior',
    description:
      'Architect resilient backend services and APIs using Node.js, TypeScript, PostgreSQL, Docker, and AWS cloud infrastructure.',
    requirements:
      'Strong hands-on experience with Node.js, Express.js, TypeScript, PostgreSQL, Docker, and AWS.',
    salaryMin: 1400000,
    salaryMax: 2400000,
    status: 'active',
    skills: [
      { name: 'Node.js', isRequired: true },
      { name: 'Express.js', isRequired: true },
      { name: 'TypeScript', isRequired: true },
      { name: 'PostgreSQL', isRequired: true },
      { name: 'Docker', isRequired: true },
      { name: 'AWS', isRequired: true },
      { name: 'RESTful APIs', isRequired: false }
    ],
    createdAt: new Date(Date.now() - 3 * 86400000).toISOString()
  },
  {
    _id: '65f000000000000000000005',
    id: '65f000000000000000000005',
    title: 'DevOps & Platform Engineer',
    company: 'InfraPulse Technologies',
    location: 'Remote',
    jobType: 'remote',
    experienceLevel: 'mid',
    description:
      'Automate cloud infrastructure, container orchestration, and CI/CD delivery pipelines across multi-region environments.',
    requirements:
      'Production experience with Docker, Kubernetes, AWS, Terraform, Linux, and CI/CD pipelines.',
    salaryMin: 1200000,
    salaryMax: 2000000,
    status: 'active',
    skills: [
      { name: 'Docker', isRequired: true },
      { name: 'Kubernetes', isRequired: true },
      { name: 'AWS', isRequired: true },
      { name: 'Terraform', isRequired: true },
      { name: 'Linux', isRequired: true },
      { name: 'CI/CD', isRequired: true },
      { name: 'Python', isRequired: false }
    ],
    createdAt: new Date(Date.now() - 4 * 86400000).toISOString()
  }
];

const isMongoConnected = () => mongoose.connection.readyState === 1;

/**
 * Helper to compute profile completion percentage
 */
const calculateProfileCompletion = (user) => {
  let points = 0;
  if (user.name) points += 20;
  if (user.email) points += 20;
  if (user.phone) points += 15;
  if (user.bio) points += 15;
  if (user.skills && user.skills.length > 0) points += 15;
  if (user.companyName || user.headline) points += 15;
  return `${Math.min(100, points)}%`;
};

/**
 * @desc Get candidate dashboard metrics and quick info
 * @route GET /api/candidate/dashboard
 */
const getDashboardOverview = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    let user = req.user;
    let resume = null;
    let analysis = null;
    let applicationsCount = 0;
    let shortlistedCount = 0;
    let jobs = [];

    if (isMongoConnected()) {
      const dbUser = await User.findById(userId).select('-password');
      if (dbUser) user = dbUser;

      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      if (resume) {
        analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
      }

      applicationsCount = await Application.countDocuments({ candidateId: userId });
      shortlistedCount = await Application.countDocuments({
        candidateId: userId,
        status: 'shortlisted'
      });
      const selectedCount = await Application.countDocuments({
        candidateId: userId,
        status: { $in: ['selected', 'hired'] }
      });
      const rejectedCount = await Application.countDocuments({
        candidateId: userId,
        status: 'rejected'
      });

      jobs = await Job.find({ status: 'active' });
      if (jobs.length === 0) {
        jobs = DEFAULT_JOBS;
      }
    } else {
      user = memoryProfiles.get(userId) || req.user;
      resume = memoryResumes.get(userId) || null;
      if (resume) {
        analysis = memoryAnalyses.get(resume._id || resume.id) || null;
      }
      const userApps = Array.from(memoryApplications.values()).filter(
        (app) => app.candidateId === userId
      );
      applicationsCount = userApps.length;
      shortlistedCount = userApps.filter((app) => app.status === 'shortlisted').length;
      var selectedCount = userApps.filter(
        (app) => app.status === 'selected' || app.status === 'hired'
      ).length;
      var rejectedCount = userApps.filter((app) => app.status === 'rejected').length;
      jobs = DEFAULT_JOBS;
    }

    // Rank jobs for candidate using extracted resume skills (or profile skills)
    const resumeSkills = Array.isArray(resume?.parsedData?.skills) ? resume.parsedData.skills : [];
    const profileSkills = Array.isArray(user?.skills) ? user.skills : [];
    const candidateSkills = resumeSkills.length > 0 ? resumeSkills : profileSkills;
    const matchedJobs = recommendJobsForCandidate({
      resumeSkills: candidateSkills,
      jobs,
      atsScore: analysis?.atsScore ?? null,
      resumeText: resume?.extractedText || '',
      experience: resume?.parsedData?.experience ?? null,
      minMatchedSkills: candidateSkills.length > 0 ? 1 : 0,
      limit: 3
    });

    return res.status(200).json({
      status: 'success',
      candidate: {
        id: userId,
        name: user.name,
        email: user.email,
        phone: user.phone || null,
        bio: user.bio || null,
        headline: user.headline || 'Full Stack & AI Enthusiast',
        role: user.role
      },
      metrics: {
        profileCompletion: calculateProfileCompletion(user),
        uploadedResumes: resume ? 1 : 0,
        appliedJobs: applicationsCount,
        shortlistedCount,
        selectedCount,
        rejectedCount,
        latestAtsScore: analysis ? analysis.atsScore : 0
      },
      activeResume: resume
        ? {
            id: resume._id || resume.id,
            fileName: resume.fileName,
            fileType: resume.fileType,
            uploadedAt: resume.createdAt,
            skillsExtracted: resume.parsedData?.skills || []
          }
        : null,
      topJobRecommendations: matchedJobs.slice(0, 3)
    });
  } catch (error) {
    console.error('Dashboard Overview Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve dashboard overview',
      error: error.message
    });
  }
};

/**
 * @desc Get candidate profile details
 * @route GET /api/candidate/profile
 */
const getProfile = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    let profile = null;

    if (isMongoConnected()) {
      profile = await User.findById(userId).select('-password');
    } else {
      profile = memoryProfiles.get(userId) || req.user;
    }

    return res.status(200).json({
      status: 'success',
      profile: {
        id: userId,
        name: profile.name,
        email: profile.email,
        phone: profile.phone || '',
        bio: profile.bio || '',
        headline: profile.headline || 'Software Engineer',
        skills: profile.skills || ['JavaScript', 'React.js', 'Node.js'],
        completion: calculateProfileCompletion(profile)
      }
    });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Failed to get profile',
      error: error.message
    });
  }
};

/**
 * @desc Update candidate profile details
 * @route PUT /api/candidate/profile
 */
const updateProfile = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const { name, phone, bio, headline, skills } = req.body;

    let updated = null;

    if (isMongoConnected()) {
      updated = await User.findByIdAndUpdate(
        userId,
        {
          ...(name && { name: name.trim() }),
          ...(phone !== undefined && { phone: String(phone).trim() }),
          ...(bio !== undefined && { bio: String(bio).trim() }),
          ...(headline !== undefined && { headline: String(headline).trim() }),
          ...(skills && { skills: Array.isArray(skills) ? skills : [skills] })
        },
        { new: true }
      ).select('-password');
    } else {
      const existing = memoryProfiles.get(userId) || req.user;
      updated = {
        ...existing,
        name: name ? name.trim() : existing.name,
        phone: phone !== undefined ? String(phone).trim() : existing.phone,
        bio: bio !== undefined ? String(bio).trim() : existing.bio,
        headline: headline !== undefined ? String(headline).trim() : existing.headline,
        skills: skills ? (Array.isArray(skills) ? skills : [skills]) : existing.skills
      };
      memoryProfiles.set(userId, updated);
    }

    return res.status(200).json({
      status: 'success',
      message: 'Profile updated successfully',
      profile: {
        id: userId,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        bio: updated.bio,
        headline: updated.headline,
        skills: updated.skills,
        completion: calculateProfileCompletion(updated)
      }
    });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update profile',
      error: error.message
    });
  }
};

/**
 * Helper to normalize file mimetype to Resume model schema enum
 */
const normalizeMimeType = (mimeType, originalName = '') => {
  const ext = path.extname(originalName).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (ext === '.doc') return 'application/msword';
  if (ext === '.txt') return 'text/plain';
  if (mimeType && mimeType.includes('pdf')) return 'application/pdf';
  if (mimeType && (mimeType.includes('word') || mimeType.includes('officedocument'))) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return mimeType || 'application/pdf';
};

/**
 * @desc Upload resume, store safely, send file path to AI service, and calculate ATS score
 * @route POST /api/candidate/resume/upload
 */
const uploadResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        status: 'fail',
        code: 'MISSING_FILE',
        message: 'No resume file uploaded. Please attach a PDF or DOCX file under field "resume".'
      });
    }

    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const file = req.file;
    const storedFilePath = path.resolve(file.path);
    const normalizedFileType = normalizeMimeType(file.mimetype, file.originalname);

    // Optional target job context if passed during upload
    const targetJobId = req.body?.jobId || null;
    let targetJob = null;
    if (targetJobId) {
      if (isMongoConnected() && mongoose.Types.ObjectId.isValid(targetJobId)) {
        targetJob = await Job.findById(targetJobId);
      } else {
        targetJob = DEFAULT_JOBS.find((j) => (j._id || j.id).toString() === targetJobId.toString()) || null;
      }
    }

    let parsedJobSkills = req.body?.jobSkills || req.body?.requiredSkills || null;
    if (typeof parsedJobSkills === 'string') {
      try {
        parsedJobSkills = JSON.parse(parsedJobSkills);
      } catch (e) {
        parsedJobSkills = parsedJobSkills.split(',').map((s) => s.trim()).filter(Boolean);
      }
    }

    // Send safely stored file path to AI service for parsing & ATS evaluation
    const aiResult = await aiService.sendResumeToAiService(storedFilePath, {
      fileName: file.originalname,
      fileType: normalizedFileType,
      fileSize: file.size,
      userId,
      jobId: targetJobId,
      jobRole: req.body?.jobRole || targetJob?.title || 'General Software Engineer',
      jobSkills: parsedJobSkills || (targetJob ? targetJob.skills : null),
      jobDescription: req.body?.jobDescription || targetJob?.description || '',
      jobRequirements: req.body?.jobRequirements || targetJob?.requirements || ''
    });

    const extractedText = aiResult.extractedText || '';
    if (!extractedText.trim()) {
      const emptyErr = new Error(
        'Could not extract readable text from the uploaded resume. Please upload a valid, non-empty PDF or DOCX file.'
      );
      emptyErr.status = 400;
      emptyErr.isClientError = true;
      emptyErr.code = 'EMPTY_RESUME_TEXT';
      throw emptyErr;
    }

    const parsedData = aiResult.parsedData || { skills: aiResult.matchedSkills || [] };

    let savedResume = null;
    let savedAnalysis = null;
    const effectiveMatchScore = aiResult.matchScore !== null && aiResult.matchScore !== undefined
      ? aiResult.matchScore
      : aiResult.atsScore;

    if (isMongoConnected()) {
      savedResume = await Resume.create({
        userId,
        fileName: file.originalname,
        filePath: file.path,
        fileType: normalizedFileType,
        fileSize: file.size,
        extractedText,
        parsedData
      });

      savedAnalysis = await ResumeAnalysis.create({
        resumeId: savedResume._id,
        jobId: targetJob?._id || (mongoose.Types.ObjectId.isValid(targetJobId) ? targetJobId : null),
        jobRole: req.body?.jobRole || targetJob?.title || 'General Software Engineer',
        matchScore: effectiveMatchScore,
        skillMatchPercentage: aiResult.skillMatchPercentage ?? null,
        atsScore: aiResult.atsScore,
        matchedSkills: aiResult.matchedSkills || parsedData.skills || [],
        missingSkills: aiResult.missingSkills || ['Cloud Infrastructure (AWS/GCP)', 'CI/CD Pipelines'],
        recommendations: aiResult.recommendations || [
          'Quantify accomplishments with measurable metrics (e.g., % improvement, users served).',
          'Include cloud deployments and containerization experience.'
        ],
        matchBreakdown: aiResult.matchBreakdown || null,
        rawAiResponse: aiResult.rawAiResponse
      });
    } else {
      const generatedResumeId = new mongoose.Types.ObjectId().toString();
      const generatedAnalysisId = new mongoose.Types.ObjectId().toString();

      savedResume = {
        _id: generatedResumeId,
        id: generatedResumeId,
        userId,
        fileName: file.originalname,
        filePath: file.path,
        fileType: normalizedFileType,
        fileSize: file.size,
        extractedText,
        parsedData,
        createdAt: new Date().toISOString()
      };
      memoryResumes.set(userId, savedResume);

      savedAnalysis = {
        _id: generatedAnalysisId,
        id: generatedAnalysisId,
        resumeId: generatedResumeId,
        jobId: targetJobId,
        jobRole: req.body?.jobRole || targetJob?.title || 'General Software Engineer',
        matchScore: effectiveMatchScore,
        skillMatchPercentage: aiResult.skillMatchPercentage ?? null,
        atsScore: aiResult.atsScore,
        matchedSkills: aiResult.matchedSkills || parsedData.skills || [],
        missingSkills: aiResult.missingSkills || ['Cloud Infrastructure (AWS/GCP)', 'CI/CD Pipelines'],
        recommendations: aiResult.recommendations || [
          'Quantify accomplishments with measurable metrics (e.g., % improvement, users served).',
          'Include cloud deployments and containerization experience.'
        ],
        matchBreakdown: aiResult.matchBreakdown || null,
        rawAiResponse: aiResult.rawAiResponse,
        createdAt: new Date().toISOString()
      };
      memoryAnalyses.set(generatedResumeId, savedAnalysis);
    }

    return res.status(201).json({
      status: 'success',
      message: 'Resume uploaded safely and processed by AI service',
      resume: {
        id: savedResume._id || savedResume.id,
        fileName: savedResume.fileName,
        filePath: savedResume.filePath,
        fileSize: savedResume.fileSize,
        fileType: savedResume.fileType,
        extractedSkills: parsedData.skills,
        contactInfo: parsedData.contactInfo,
        textSnippet: (extractedText.substring(0, 300) || '') + (extractedText.length > 300 ? '...' : '')
      },
      analysis: {
        id: savedAnalysis._id || savedAnalysis.id,
        atsScore: aiResult.atsScore,
        matchScore: effectiveMatchScore,
        skillMatchPercentage: aiResult.skillMatchPercentage ?? null,
        matchBreakdown: aiResult.matchBreakdown ?? null,
        rating: aiResult.rating,
        breakdown: aiResult.breakdown,
        matchedSkills: aiResult.matchedSkills || parsedData.skills || [],
        missingSkills: savedAnalysis.missingSkills,
        recommendations: savedAnalysis.recommendations
      },
      aiService: {
        status: aiResult.aiServiceStatus,
        serviceUrl: aiResult.serviceUrl,
        filePathSent: aiResult.filePathSent
      }
    });
  } catch (error) {
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (cleanupErr) {}
    }

    if (error && (error.status === 400 || error.isClientError)) {
      return res.status(400).json({
        status: 'fail',
        code: error.code || 'RESUME_PARSE_ERROR',
        message: error.message || 'Invalid or unreadable resume file.'
      });
    }

    console.error('Upload Resume Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to upload and parse resume',
      error: error.message
    });
  }
};

/**
 * @desc Get latest uploaded resume
 * @route GET /api/candidate/resume
 */
const getLatestResume = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    let resume = null;

    if (isMongoConnected()) {
      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
    } else {
      resume = memoryResumes.get(userId) || null;
    }

    if (!resume) {
      return res.status(404).json({
        status: 'fail',
        message: 'No resume found for this candidate. Please upload one first.'
      });
    }

    return res.status(200).json({
      status: 'success',
      resume: {
        id: resume._id || resume.id,
        fileName: resume.fileName,
        fileType: resume.fileType,
        fileSize: resume.fileSize,
        uploadedAt: resume.createdAt,
        skills: resume.parsedData?.skills || [],
        contactInfo: resume.parsedData?.contactInfo || {},
        extractedText: resume.extractedText
      }
    });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch resume',
      error: error.message
    });
  }
};

/**
 * @desc Get candidate resume analysis and ATS score breakdown
 * @route GET /api/candidate/resume/analysis
 */
const getResumeAnalysis = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    let resume = null;
    let analysis = null;

    if (isMongoConnected()) {
      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      if (resume) {
        analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
      }
    } else {
      resume = memoryResumes.get(userId) || null;
      if (resume) {
        analysis = memoryAnalyses.get(resume._id || resume.id) || null;
      }
    }

    if (!resume || !analysis) {
      return res.status(404).json({
        status: 'fail',
        message: 'No resume analysis available. Please upload your resume to generate analysis.'
      });
    }

    return res.status(200).json({
      status: 'success',
      analysis: {
        id: analysis._id || analysis.id,
        atsScore: analysis.atsScore,
        matchScore: analysis.matchScore,
        skillMatchPercentage: analysis.skillMatchPercentage ?? null,
        matchBreakdown: analysis.matchBreakdown ?? null,
        matchedSkills: analysis.matchedSkills || [],
        missingSkills: analysis.missingSkills || [],
        recommendations: analysis.recommendations || [],
        breakdown: analysis.rawAiResponse?.breakdown || {
          contactInfo: { score: 18, max: 20, feedback: 'Contact information present.' },
          skillsDensity: { score: 25, max: 30, feedback: 'Strong core skills.' },
          experienceAndImpact: { score: 20, max: 25, feedback: 'Solid project descriptions.' },
          structureAndFormat: { score: 22, max: 25, feedback: 'Clean standard structure.' }
        }
      }
    });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve resume analysis',
      error: error.message
    });
  }
};

/**
 * @desc Get recommended jobs ranked by match score with search, location, skill, experience filters
 * @route GET /api/candidate/jobs/recommended
 */
const getRecommendedJobs = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      search,
      q,
      location,
      skill,
      experienceLevel,
      experience,
      jobType,
      minOverlap,
      highOverlapOnly,
      includeAll
    } = req.query;

    const searchTerm = (search || q || '').trim().toLowerCase();
    const locFilter = (location || '').trim().toLowerCase();
    const expFilter = (experienceLevel || experience || '').trim().toLowerCase();
    const typeFilter = (jobType || '').trim().toLowerCase();
    const skillFilter = (skill || '').trim().toLowerCase();
    const parsedMinOverlap = Number(minOverlap);
    const minSkillMatchPercentage = Number.isFinite(parsedMinOverlap) && parsedMinOverlap > 0
      ? parsedMinOverlap
      : (highOverlapOnly === 'true' ? 50 : 0);
    const includeZeroOverlap = includeAll === 'true';

    let user = req.user;
    let resume = null;
    let analysis = null;
    let jobs = [];

    if (isMongoConnected()) {
      const dbUser = await User.findById(userId).select('-password');
      if (dbUser) user = dbUser;

      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      if (resume) {
        analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
      }
      jobs = await Job.find({ status: 'active' });
      if (jobs.length === 0) {
        jobs = DEFAULT_JOBS;
      }
    } else {
      user = memoryProfiles.get(userId) || req.user;
      resume = memoryResumes.get(userId) || null;
      if (resume) {
        analysis = memoryAnalyses.get(resume._id || resume.id) || null;
      }
      const { memoryRecruiterJobs } = require('./recruiterController');
      const customJobs = Array.from(memoryRecruiterJobs.values()).filter(
        (j) => (j.status || 'active') === 'active'
      );
      jobs = [...DEFAULT_JOBS];
      for (const cj of customJobs) {
        const cjId = (cj._id || cj.id).toString();
        if (!jobs.some((j) => (j._id || j.id).toString() === cjId)) {
          jobs.push(cj);
        }
      }
    }

    const resumeSkills = Array.isArray(resume?.parsedData?.skills) ? resume.parsedData.skills : [];
    const profileSkills = Array.isArray(user?.skills) ? user.skills : [];
    const candidateSkills = resumeSkills.length > 0 ? resumeSkills : profileSkills;
    const skillSource = resumeSkills.length > 0 ? 'resume' : (profileSkills.length > 0 ? 'profile' : 'none');

    // Recommend jobs with skill overlap via AI service (with local fallback)
    const recommendationResult = await aiService.recommendJobsWithAiService({
      resumeSkills: candidateSkills,
      jobs,
      atsScore: analysis?.atsScore ?? null,
      resumeText: resume?.extractedText || '',
      experience: resume?.parsedData?.experience ?? null,
      minSkillMatchPercentage,
      minMatchedSkills: candidateSkills.length > 0 && !includeZeroOverlap ? 1 : 0
    });

    const jobLookup = new Map(
      jobs.map((j) => [(j._id ? j._id.toString() : j.id).toString(), j])
    );

    let matchedJobs = (recommendationResult.jobs || []).map((matchResult) => {
      const jobIdStr = (matchResult.jobId || matchResult.id || '').toString();
      const job = matchResult.job && matchResult.job.title
        ? matchResult.job
        : (jobLookup.get(jobIdStr) || matchResult);
      const reqSkills = (job.skills || matchResult.requiredSkills || []).map((s) =>
        typeof s === 'string' ? s : s.name
      );

      return {
        id: jobIdStr,
        title: job.title || matchResult.jobTitle,
        company: job.company || matchResult.company,
        location: job.location,
        jobType: job.jobType,
        experienceLevel: job.experienceLevel,
        description: job.description,
        requirements: job.requirements,
        salaryMin: job.salaryMin,
        salaryMax: job.salaryMax,
        status: job.status || 'active',
        matchScore: matchResult.matchScore,
        matchRating: matchResult.matchRating,
        overlapTier: matchResult.overlapTier,
        matchReason: matchResult.matchReason,
        recommendationReasons: matchResult.recommendationReasons || [],
        requiredMatchedCount: matchResult.requiredMatchedCount ?? (matchResult.requiredMatchedSkills || []).length,
        requiredTotalCount: matchResult.requiredTotalCount ?? ((matchResult.requiredMatchedSkills || []).length + (matchResult.requiredMissingSkills || []).length),
        matchedSkillCount: matchResult.matchedSkillCount ?? (matchResult.matchedSkills || []).length,
        skillMatchPercentage: matchResult.skillMatchPercentage,
        weightedSkillMatchPercentage: matchResult.weightedSkillMatchPercentage,
        overallSkillCoveragePercentage: matchResult.overallSkillCoveragePercentage,
        matchedSkills: matchResult.matchedSkills,
        missingSkills: matchResult.missingSkills,
        requiredMatchedSkills: matchResult.requiredMatchedSkills,
        requiredMissingSkills: matchResult.requiredMissingSkills,
        preferredMatchedSkills: matchResult.preferredMatchedSkills,
        preferredMissingSkills: matchResult.preferredMissingSkills,
        matchBreakdown: matchResult.matchBreakdown,
        recommendations: matchResult.recommendations,
        requiredSkills: reqSkills,
        skills: job.skills || [],
        createdAt: job.createdAt
      };
    });

    // Apply query filters if provided
    if (searchTerm) {
      matchedJobs = matchedJobs.filter((job) => {
        return (
          (job.title || '').toLowerCase().includes(searchTerm) ||
          (job.company || '').toLowerCase().includes(searchTerm) ||
          (job.description || '').toLowerCase().includes(searchTerm) ||
          (job.requirements && job.requirements.toLowerCase().includes(searchTerm)) ||
          job.requiredSkills.some((s) => s.toLowerCase().includes(searchTerm))
        );
      });
    }

    if (locFilter && locFilter !== 'all') {
      if (locFilter === 'remote') {
        matchedJobs = matchedJobs.filter(
          (job) =>
            (job.location || '').toLowerCase().includes('remote') ||
            (job.jobType && job.jobType.toLowerCase() === 'remote')
        );
      } else {
        matchedJobs = matchedJobs.filter((job) =>
          (job.location || '').toLowerCase().includes(locFilter)
        );
      }
    }

    if (expFilter && expFilter !== 'all') {
      matchedJobs = matchedJobs.filter(
        (job) => (job.experienceLevel || '').toLowerCase() === expFilter
      );
    }

    if (typeFilter && typeFilter !== 'all') {
      matchedJobs = matchedJobs.filter(
        (job) => (job.jobType || '').toLowerCase() === typeFilter
      );
    }

    if (skillFilter) {
      matchedJobs = matchedJobs.filter((job) =>
        job.requiredSkills.some((s) => s.toLowerCase().includes(skillFilter))
      );
    }

    return res.status(200).json({
      status: 'success',
      source: recommendationResult.source,
      skillSource,
      candidateExtractedSkills: candidateSkills,
      totalJobs: matchedJobs.length,
      jobs: matchedJobs
    });
  } catch (error) {
    console.error('Recommended Jobs Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch recommended jobs',
      error: error.message
    });
  }
};

/**
 * @desc Apply for a job using active resume
 * @route POST /api/candidate/jobs/:jobId/apply
 */
const applyForJob = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const { jobId } = req.params;

    let resume = null;
    let job = null;

    if (isMongoConnected()) {
      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      job = await Job.findById(jobId);
    } else {
      resume = memoryResumes.get(userId) || null;
      job = DEFAULT_JOBS.find((j) => (j._id || j.id).toString() === jobId.toString());
      if (!job) {
        try {
          const { memoryRecruiterJobs } = require('./recruiterController');
          job = memoryRecruiterJobs?.get(jobId);
        } catch (e) {}
      }
    }

    if (!resume) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please upload a resume first before applying for jobs'
      });
    }

    if (!job) {
      return res.status(404).json({
        status: 'fail',
        message: 'Job posting not found'
      });
    }

    // Check duplicate application
    let existingApp = null;
    if (isMongoConnected()) {
      existingApp = await Application.findOne({ jobId, candidateId: userId });
    } else {
      existingApp = Array.from(memoryApplications.values()).find(
        (a) =>
          (a.jobId || '').toString() === jobId.toString() &&
          (a.candidateId || '').toString() === userId.toString()
      );
    }

    if (existingApp) {
      return res.status(400).json({
        status: 'fail',
        message: 'You have already applied for this job',
        application: existingApp
      });
    }

    // Calculate explainable match score
    let latestAnalysis = null;
    if (isMongoConnected()) {
      latestAnalysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
    } else {
      latestAnalysis = memoryAnalyses.get(resume._id || resume.id) || null;
    }

    const matchResult = matchResumeWithJob(resume.parsedData?.skills || [], job, {
      atsScore: latestAnalysis?.atsScore ?? null,
      extractedText: resume.extractedText || '',
      experience: resume.parsedData?.experience ?? null
    });

    let savedApp = null;
    if (isMongoConnected()) {
      savedApp = await Application.create({
        jobId,
        candidateId: userId,
        resumeId: resume._id,
        analysisId: latestAnalysis?._id || null,
        matchScore: matchResult.matchScore,
        skillMatchPercentage: matchResult.skillMatchPercentage,
        matchedSkills: matchResult.matchedSkills,
        missingSkills: matchResult.missingSkills,
        matchBreakdown: matchResult.matchBreakdown,
        status: 'applied',
        recruiterNotes: 'Application submitted via Candidate Dashboard.'
      });
    } else {
      const generatedAppId = new mongoose.Types.ObjectId().toString();
      savedApp = {
        _id: generatedAppId,
        id: generatedAppId,
        jobId: jobId.toString(),
        candidateId: userId.toString(),
        resumeId: (resume._id || resume.id).toString(),
        analysisId: latestAnalysis?._id || latestAnalysis?.id || null,
        matchScore: matchResult.matchScore,
        skillMatchPercentage: matchResult.skillMatchPercentage,
        matchedSkills: matchResult.matchedSkills,
        missingSkills: matchResult.missingSkills,
        matchBreakdown: matchResult.matchBreakdown,
        status: 'applied',
        recruiterNotes: 'Application submitted via Candidate Dashboard.',
        createdAt: new Date().toISOString()
      };
      memoryApplications.set(generatedAppId, savedApp);
    }

    return res.status(201).json({
      status: 'success',
      message: `Successfully applied for ${job.title} at ${job.company}`,
      application: {
        id: savedApp._id || savedApp.id,
        jobId,
        jobTitle: job.title,
        company: job.company,
        matchScore: matchResult.matchScore,
        skillMatchPercentage: matchResult.skillMatchPercentage,
        matchedSkills: matchResult.matchedSkills,
        missingSkills: matchResult.missingSkills,
        matchBreakdown: matchResult.matchBreakdown,
        status: savedApp.status,
        appliedAt: savedApp.createdAt
      }
    });
  } catch (error) {
    console.error('Apply Job Error:', error);
    if (error.code === 11000) {
      return res.status(400).json({
        status: 'fail',
        message: 'You have already applied for this job'
      });
    }
    return res.status(500).json({
      status: 'error',
      message: 'Failed to apply for job',
      error: error.message
    });
  }
};

/**
 * @desc Get all jobs applied by this candidate
 * @route GET /api/candidate/applications
 */
const getApplications = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    let list = [];

    const formatStatusLabel = (st) => {
      if (!st) return 'Applied';
      const s = st.toLowerCase();
      if (s === 'hired' || s === 'selected') return 'Selected';
      if (s === 'shortlisted') return 'Shortlisted';
      if (s === 'rejected') return 'Rejected';
      if (s === 'applied') return 'Applied';
      return s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ');
    };

    if (isMongoConnected()) {
      const apps = await Application.find({ candidateId: userId })
        .populate('jobId')
        .sort({ createdAt: -1 });

      list = apps.map((app) => {
        const canonicalStatus = app.status === 'hired' ? 'selected' : app.status;
        return {
          id: app._id.toString(),
          jobId: app.jobId?._id ? app.jobId._id.toString() : app.jobId,
          jobTitle: app.jobId?.title || 'Engineering Role',
          company: app.jobId?.company || 'Technology Company',
          location: app.jobId?.location || 'Remote',
          jobType: app.jobId?.jobType || 'Full-time',
          matchScore: app.matchScore,
          skillMatchPercentage: app.skillMatchPercentage ?? null,
          matchedSkills: app.matchedSkills || [],
          missingSkills: app.missingSkills || [],
          matchBreakdown: app.matchBreakdown || null,
          status: canonicalStatus,
          statusLabel: formatStatusLabel(app.status),
          recruiterNotes: app.recruiterNotes,
          appliedAt: app.createdAt
        };
      });
    } else {
      const userApps = Array.from(memoryApplications.values()).filter(
        (app) => (app.candidateId || '').toString() === userId.toString()
      );

      list = userApps.map((app) => {
        let job = DEFAULT_JOBS.find(
          (j) => (j._id || j.id).toString() === (app.jobId || '').toString()
        );
        if (!job) {
          try {
            const { memoryRecruiterJobs } = require('./recruiterController');
            job = memoryRecruiterJobs?.get(app.jobId);
          } catch (e) {}
        }
        if (!job) {
          job = {
            title: 'Software Developer',
            company: 'TechCorp Solutions',
            location: 'Remote',
            jobType: 'full-time'
          };
        }
        const canonicalStatus = app.status === 'hired' ? 'selected' : app.status;
        return {
          id: app._id || app.id,
          jobId: app.jobId,
          jobTitle: job.title,
          company: job.company,
          location: job.location,
          jobType: job.jobType,
          matchScore: app.matchScore,
          skillMatchPercentage: app.skillMatchPercentage ?? null,
          matchedSkills: app.matchedSkills || [],
          missingSkills: app.missingSkills || [],
          matchBreakdown: app.matchBreakdown || null,
          status: canonicalStatus,
          statusLabel: formatStatusLabel(app.status),
          recruiterNotes: app.recruiterNotes,
          appliedAt: app.createdAt
        };
      });
    }

    return res.status(200).json({
      status: 'success',
      totalApplications: list.length,
      applications: list
    });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch applied jobs',
      error: error.message
    });
  }
};

/**
 * @desc Get detailed status and step tracker for a single application
 * @route GET /api/candidate/applications/:id/status
 */
const getApplicationStatus = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const { id } = req.params;

    let app = null;
    let job = null;

    if (isMongoConnected()) {
      app = await Application.findOne({ _id: id, candidateId: userId }).populate('jobId');
      if (app) job = app.jobId;
    } else {
      app = memoryApplications.get(id);
      if (app && (app.candidateId || '').toString() === userId.toString()) {
        job = DEFAULT_JOBS.find((j) => (j._id || j.id).toString() === (app.jobId || '').toString());
        if (!job) {
          try {
            const { memoryRecruiterJobs } = require('./recruiterController');
            job = memoryRecruiterJobs?.get(app.jobId);
          } catch (e) {}
        }
      } else {
        app = null;
      }
    }

    if (!app) {
      return res.status(404).json({
        status: 'fail',
        message: 'Application not found'
      });
    }

    const canonicalStatus = app.status === 'hired' ? 'selected' : app.status;
    const isSelected = ['selected', 'hired'].includes(app.status);
    const isShortlisted = ['shortlisted', 'selected', 'hired'].includes(app.status);
    const isRejected = app.status === 'rejected';

    const stages = [
      {
        key: 'applied',
        label: 'Applied',
        description: 'Resume received and application registered in system',
        isComplete: true,
        date: app.createdAt
      },
      {
        key: 'shortlisted',
        label: 'Shortlisted',
        description: 'Candidate profile and AI match score shortlisted by recruiter',
        isComplete: isShortlisted,
        date: isShortlisted ? (app.updatedAt || app.createdAt) : null
      },
      {
        key: 'rejected',
        label: 'Rejected',
        description: isRejected
          ? 'Application not moving forward at this time'
          : 'Candidate screening not rejected',
        isComplete: isRejected,
        date: isRejected ? (app.updatedAt || app.createdAt) : null
      },
      {
        key: 'selected',
        label: 'Selected',
        description: isSelected
          ? 'Candidate selected for the position and offer extended'
          : 'Final candidate selection',
        isComplete: isSelected,
        date: isSelected ? (app.updatedAt || app.createdAt) : null
      }
    ];

    const formatStatusLabel = (st) => {
      if (!st) return 'Applied';
      const s = st.toLowerCase();
      if (s === 'hired' || s === 'selected') return 'Selected';
      if (s === 'shortlisted') return 'Shortlisted';
      if (s === 'rejected') return 'Rejected';
      if (s === 'applied') return 'Applied';
      return s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ');
    };

    return res.status(200).json({
      status: 'success',
      application: {
        id: app._id || app.id,
        jobTitle: job?.title || 'Software Role',
        company: job?.company || 'Hiring Company',
        matchScore: app.matchScore,
        skillMatchPercentage: app.skillMatchPercentage ?? null,
        matchedSkills: app.matchedSkills || [],
        missingSkills: app.missingSkills || [],
        matchBreakdown: app.matchBreakdown || null,
        currentStatus: canonicalStatus,
        statusLabel: formatStatusLabel(app.status),
        recruiterNotes: app.recruiterNotes || 'No notes provided yet.',
        stages,
        appliedAt: app.createdAt
      }
    });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch application status',
      error: error.message
    });
  }
};

/**
 * @desc Compare candidate resume skills against a specific job's required skills
 * @route POST /api/candidate/jobs/:jobId/compare
 */
const compareResumeWithJob = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const { jobId } = req.params;
    const { resumeSkills, resumeText } = req.body || {};

    let resume = null;
    let analysis = null;
    let job = null;

    if (isMongoConnected()) {
      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      if (resume) {
        analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
      }
      if (mongoose.Types.ObjectId.isValid(jobId)) {
        job = await Job.findById(jobId);
      }
    } else {
      resume = memoryResumes.get(userId) || null;
      if (resume) {
        analysis = memoryAnalyses.get(resume._id || resume.id) || null;
      }
      job = DEFAULT_JOBS.find((j) => (j._id || j.id).toString() === jobId.toString()) || null;
      if (!job) {
        try {
          const { memoryRecruiterJobs } = require('./recruiterController');
          job = memoryRecruiterJobs?.get(jobId) || null;
        } catch (e) {}
      }
    }

    if (!job) {
      return res.status(404).json({
        status: 'fail',
        message: 'Job posting not found'
      });
    }

    const effectiveSkills = Array.isArray(resumeSkills) && resumeSkills.length > 0
      ? resumeSkills
      : (resume?.parsedData?.skills || []);

    if (effectiveSkills.length === 0 && !resumeText && !resume?.extractedText) {
      return res.status(400).json({
        status: 'fail',
        message: 'No resume found and no resumeSkills or resumeText provided'
      });
    }

    const comparison = await aiService.compareSkillsWithAiService({
      resumeSkills: effectiveSkills,
      jobSkills: job.skills || null,
      jobTitle: job.title || '',
      jobDescription: job.description || '',
      jobRequirements: job.requirements || '',
      atsScore: analysis?.atsScore ?? null,
      resumeText: resumeText || resume?.extractedText || '',
      experience: resume?.parsedData?.experience ?? null
    });

    return res.status(200).json({
      status: 'success',
      comparison: {
        jobId: (job._id || job.id).toString(),
        jobTitle: job.title,
        company: job.company,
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
    console.error('Compare Resume With Job Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to compare resume skills with job',
      error: error.message
    });
  }
};

module.exports = {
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
  compareResumeWithJob,
  // Exported for in-memory fallback sharing
  memoryApplications,
  memoryResumes,
  memoryProfiles,
  DEFAULT_JOBS
};
