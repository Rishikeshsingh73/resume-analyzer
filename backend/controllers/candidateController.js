const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../models/User');
const Company = require('../models/Company');
const Resume = require('../models/Resume');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const Job = require('../models/Job');
const Application = require('../models/Application');
const localStore = require('../utils/localStore');
const { UPLOAD_DIR } = require('../middleware/uploadMiddleware');
const {
  matchResumeWithJob,
  recommendJobsForCandidate
} = require('../utils/atsAnalyzer');
const aiService = require('../services/aiService');

const isMongoConnected = () => mongoose.connection.readyState === 1;

const formatStatusLabel = (st) => {
  if (!st) return 'Pending';
  const s = String(st).toLowerCase();
  if (s === 'pending') return 'Pending';
  if (s === 'shortlisted') return 'Shortlisted';
  if (s === 'rejected') return 'Rejected';
  if (s === 'hired' || s === 'selected') return 'Selected';
  if (s === 'applied') return 'Applied';
  return s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ');
};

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
 * Resolve company metadata map for a list of jobs
 */
const loadCompaniesForJobs = async (jobs) => {
  const companyMapById = new Map();
  const companyMapByRecruiter = new Map();

  if (isMongoConnected()) {
    const companyIds = jobs
      .map((j) => j.companyId?._id || j.companyId)
      .filter((id) => id && mongoose.Types.ObjectId.isValid(id));
    const recruiterIds = jobs
      .map((j) => j.recruiterId?._id || j.recruiterId)
      .filter((id) => id && mongoose.Types.ObjectId.isValid(id));

    const companies = await Company.find({
      $or: [
        ...(companyIds.length ? [{ _id: { $in: companyIds } }] : []),
        ...(recruiterIds.length ? [{ recruiterId: { $in: recruiterIds } }] : [])
      ]
    });
    companies.forEach((c) => {
      companyMapById.set(c._id.toString(), c);
      if (c.recruiterId) companyMapByRecruiter.set(c.recruiterId.toString(), c);
    });
  } else {
    const companies = localStore.findAll('companies');
    companies.forEach((c) => {
      companyMapById.set(localStore.getId(c), c);
      if (c.recruiterId) companyMapByRecruiter.set(String(c.recruiterId), c);
    });
  }

  return { companyMapById, companyMapByRecruiter };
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
    let pendingCount = 0;
    let shortlistedCount = 0;
    let selectedCount = 0;
    let rejectedCount = 0;
    let jobs = [];

    if (isMongoConnected()) {
      const dbUser = await User.findById(userId).select('-password');
      if (dbUser) user = dbUser;

      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      if (resume) {
        analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
      }

      applicationsCount = await Application.countDocuments({ candidateId: userId });
      pendingCount = await Application.countDocuments({
        candidateId: userId,
        status: { $in: ['pending', 'applied', 'under_review'] }
      });
      shortlistedCount = await Application.countDocuments({
        candidateId: userId,
        status: 'shortlisted'
      });
      selectedCount = await Application.countDocuments({
        candidateId: userId,
        status: { $in: ['selected', 'hired'] }
      });
      rejectedCount = await Application.countDocuments({
        candidateId: userId,
        status: 'rejected'
      });

      jobs = await Job.find({ status: 'active' }).sort({ createdAt: -1 });
    } else {
      user = localStore.findOne('users', (u) => localStore.getId(u) === userId) || req.user;
      const userResumes = localStore
        .findAll('resumes', (r) => String(r.userId) === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      resume = userResumes[0] || null;

      if (resume) {
        const resumeId = localStore.getId(resume);
        const analyses = localStore
          .findAll('analyses', (a) => String(a.resumeId) === resumeId)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        analysis = analyses[0] || null;
      }

      const userApps = localStore.findAll('applications', (app) => String(app.candidateId) === userId);
      applicationsCount = userApps.length;
      pendingCount = userApps.filter((app) => ['pending', 'applied', 'under_review'].includes(app.status)).length;
      shortlistedCount = userApps.filter((app) => app.status === 'shortlisted').length;
      selectedCount = userApps.filter((app) => app.status === 'selected' || app.status === 'hired').length;
      rejectedCount = userApps.filter((app) => app.status === 'rejected').length;

      jobs = localStore
        .findAll('jobs', (j) => (j.status || 'active') === 'active')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    const { companyMapById, companyMapByRecruiter } = await loadCompaniesForJobs(jobs);

    const resumeSkills = Array.isArray(resume?.parsedData?.skills) ? resume.parsedData.skills : [];
    const profileSkills = Array.isArray(user?.skills) ? user.skills : [];
    const candidateSkills = resumeSkills.length > 0 ? resumeSkills : profileSkills;
    const matchedJobs = recommendJobsForCandidate({
      resumeSkills: candidateSkills,
      jobs,
      atsScore: analysis?.atsScore ?? null,
      resumeText: resume?.extractedText || '',
      experience: resume?.parsedData?.experience ?? null,
      minMatchedSkills: 0,
      limit: 3
    }).map((rec) => {
      const j = rec.job || {};
      const cid = j.companyId ? String(j.companyId._id || j.companyId) : '';
      const rid = j.recruiterId ? String(j.recruiterId._id || j.recruiterId) : '';
      const comp = (cid && companyMapById.get(cid)) || (rid && companyMapByRecruiter.get(rid)) || null;
      return {
        ...rec,
        company: comp?.name || rec.company || j.company,
        companyLogo: comp?.logo || null
      };
    });

    return res.status(200).json({
      status: 'success',
      candidate: {
        id: userId,
        name: user.name,
        email: user.email,
        phone: user.phone || null,
        bio: user.bio || null,
        headline: user.headline || 'Candidate Profile',
        role: user.role
      },
      metrics: {
        profileCompletion: calculateProfileCompletion(user),
        uploadedResumes: resume ? 1 : 0,
        appliedJobs: applicationsCount,
        pendingCount,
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
            skillsExtracted: resume.parsedData?.skills || [],
            educationExtracted: resume.parsedData?.education || [],
            experienceExtracted: resume.parsedData?.experience || []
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
      profile = localStore.findOne('users', (u) => localStore.getId(u) === userId) || req.user;
    }

    return res.status(200).json({
      status: 'success',
      profile: {
        id: userId,
        name: profile.name,
        email: profile.email,
        phone: profile.phone || '',
        bio: profile.bio || '',
        headline: profile.headline || '',
        skills: profile.skills || [],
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
      updated = localStore.updateOne(
        'users',
        (u) => localStore.getId(u) === userId,
        (existing) => ({
          name: name ? name.trim() : existing.name,
          phone: phone !== undefined ? String(phone).trim() : existing.phone,
          bio: bio !== undefined ? String(bio).trim() : existing.bio,
          headline: headline !== undefined ? String(headline).trim() : existing.headline,
          skills: skills ? (Array.isArray(skills) ? skills : [skills]) : existing.skills
        })
      );
      if (!updated) {
        updated = localStore.insertOne('users', {
          _id: userId,
          id: userId,
          name: name ? name.trim() : req.user.name,
          email: req.user.email,
          role: req.user.role,
          phone: phone !== undefined ? String(phone).trim() : req.user.phone,
          bio: bio !== undefined ? String(bio).trim() : req.user.bio,
          headline: headline !== undefined ? String(headline).trim() : req.user.headline,
          skills: skills ? (Array.isArray(skills) ? skills : [skills]) : []
        });
      }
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
        skills: updated.skills || [],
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
 * @desc Upload resume, store safely, send file path to AI service, and extract skills/education/experience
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

    const targetJobId = req.body?.jobId || null;
    let targetJob = null;
    if (targetJobId) {
      if (isMongoConnected() && mongoose.Types.ObjectId.isValid(targetJobId)) {
        targetJob = await Job.findById(targetJobId);
      } else {
        targetJob = localStore.findOne('jobs', (j) => localStore.getId(j) === String(targetJobId));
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

    const rawParsed = aiResult.parsedData || {};
    const parsedData = {
      skills: Array.isArray(rawParsed.skills) ? rawParsed.skills : (aiResult.matchedSkills || []),
      education: Array.isArray(rawParsed.education) ? rawParsed.education : [],
      experience: Array.isArray(rawParsed.experience) ? rawParsed.experience : [],
      contactInfo: rawParsed.contactInfo || {}
    };

    let savedResume = null;
    let savedAnalysis = null;
    const effectiveMatchScore = aiResult.matchScore !== null && aiResult.matchScore !== undefined
      ? aiResult.matchScore
      : aiResult.atsScore;
    const fileContentBase64 =
      file.size <= 10 * 1024 * 1024 && fs.existsSync(storedFilePath)
        ? fs.readFileSync(storedFilePath).toString('base64')
        : null;

    if (isMongoConnected()) {
      savedResume = await Resume.create({
        userId,
        fileName: file.originalname,
        filePath: file.path,
        fileType: normalizedFileType,
        fileSize: file.size,
        fileContentBase64,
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
        missingSkills: aiResult.missingSkills || [],
        recommendations: aiResult.recommendations || [],
        matchBreakdown: aiResult.matchBreakdown || null,
        rawAiResponse: aiResult.rawAiResponse
      });
    } else {
      const generatedResumeId = new mongoose.Types.ObjectId().toString();
      const generatedAnalysisId = new mongoose.Types.ObjectId().toString();

      savedResume = localStore.insertOne('resumes', {
        _id: generatedResumeId,
        id: generatedResumeId,
        userId,
        fileName: file.originalname,
        filePath: file.path,
        fileType: normalizedFileType,
        fileSize: file.size,
        fileContentBase64,
        extractedText,
        parsedData
      });

      savedAnalysis = localStore.insertOne('analyses', {
        _id: generatedAnalysisId,
        id: generatedAnalysisId,
        resumeId: generatedResumeId,
        jobId: targetJobId,
        jobRole: req.body?.jobRole || targetJob?.title || 'General Software Engineer',
        matchScore: effectiveMatchScore,
        skillMatchPercentage: aiResult.skillMatchPercentage ?? null,
        atsScore: aiResult.atsScore,
        matchedSkills: aiResult.matchedSkills || parsedData.skills || [],
        missingSkills: aiResult.missingSkills || [],
        recommendations: aiResult.recommendations || [],
        matchBreakdown: aiResult.matchBreakdown || null,
        rawAiResponse: aiResult.rawAiResponse
      });
    }

    const resumeId = (savedResume._id || savedResume.id).toString();

    return res.status(201).json({
      status: 'success',
      message: 'Resume uploaded safely and processed by AI service',
      resume: {
        id: resumeId,
        fileName: savedResume.fileName,
        filePath: savedResume.filePath,
        fileSize: savedResume.fileSize,
        fileType: savedResume.fileType,
        uploadedAt: savedResume.createdAt,
        skills: parsedData.skills,
        extractedSkills: parsedData.skills,
        education: parsedData.education,
        experience: parsedData.experience,
        contactInfo: parsedData.contactInfo,
        downloadUrl: `/api/candidate/resume/${resumeId}/download`,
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
      const userResumes = localStore
        .findAll('resumes', (r) => String(r.userId) === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      resume = userResumes[0] || null;
    }

    if (!resume) {
      return res.status(404).json({
        status: 'fail',
        message: 'No resume found for this candidate. Please upload one first.'
      });
    }

    const resumeId = (resume._id || resume.id).toString();

    return res.status(200).json({
      status: 'success',
      resume: {
        id: resumeId,
        fileName: resume.fileName,
        fileType: resume.fileType,
        fileSize: resume.fileSize,
        uploadedAt: resume.createdAt,
        skills: resume.parsedData?.skills || [],
        education: resume.parsedData?.education || [],
        experience: resume.parsedData?.experience || [],
        contactInfo: resume.parsedData?.contactInfo || {},
        downloadUrl: `/api/candidate/resume/${resumeId}/download`,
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
 * @desc Securely download candidate's own uploaded resume
 * @route GET /api/candidate/resume/:id/download
 * @route GET /api/candidate/resume/download
 */
const downloadMyResume = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const { id } = req.params;

    let resume = null;
    if (isMongoConnected()) {
      if (id) {
        if (!mongoose.Types.ObjectId.isValid(id)) {
          return res.status(404).json({ status: 'fail', message: 'Resume not found' });
        }
        resume = await Resume.findById(id);
      } else {
        resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      }
    } else {
      if (id) {
        resume = localStore.findOne('resumes', (r) => localStore.getId(r) === String(id));
      } else {
        const userResumes = localStore
          .findAll('resumes', (r) => String(r.userId) === userId)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        resume = userResumes[0] || null;
      }
    }

    if (!resume) {
      return res.status(404).json({ status: 'fail', message: 'Resume not found' });
    }

    const ownerId = resume.userId?._id ? resume.userId._id.toString() : String(resume.userId);
    if (req.user.role !== 'admin' && ownerId !== userId) {
      return res.status(403).json({
        status: 'fail',
        message: 'Forbidden: You are not authorized to access this resume'
      });
    }

    const resolvedPath = resume.filePath ? path.resolve(resume.filePath) : '';
    const hasDiskFile = Boolean(resolvedPath && resolvedPath.startsWith(UPLOAD_DIR) && fs.existsSync(resolvedPath));

    res.setHeader('Content-Type', resume.fileType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(resume.fileName || 'resume.pdf')}"`);

    if (hasDiskFile) {
      return res.sendFile(resolvedPath);
    }

    let fallbackBase64 = resume.fileContentBase64 || null;
    if (!fallbackBase64 && isMongoConnected() && resume._id) {
      const fullDoc = await Resume.findById(resume._id).select('+fileContentBase64');
      fallbackBase64 = fullDoc?.fileContentBase64 || null;
    }

    if (fallbackBase64) {
      return res.send(Buffer.from(fallbackBase64, 'base64'));
    }

    return res.status(404).json({ status: 'fail', message: 'Resume file not found on server' });
  } catch (error) {
    return res.status(500).json({
      status: 'error',
      message: 'Failed to download resume',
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
      const userResumes = localStore
        .findAll('resumes', (r) => String(r.userId) === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      resume = userResumes[0] || null;
      if (resume) {
        const resumeId = localStore.getId(resume);
        const analyses = localStore
          .findAll('analyses', (a) => String(a.resumeId) === resumeId)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        analysis = analyses[0] || null;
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
        skills: resume.parsedData?.skills || [],
        education: resume.parsedData?.education || [],
        experience: resume.parsedData?.experience || [],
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
 * @desc Get all active jobs ("Available Jobs") ranked by match score with company details
 * @route GET /api/candidate/jobs/recommended
 */
const getRecommendedJobs = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const {
      search,
      q,
      company,
      companyId,
      location,
      skill,
      experienceLevel,
      experience,
      jobType,
      minOverlap,
      highOverlapOnly
    } = req.query;

    const searchTerm = (search || q || '').trim().toLowerCase();
    const compactSearchTerm = searchTerm.replace(/\s+/g, '');
    const companyFilter = (company || '').trim().toLowerCase();
    const companyIdFilter = (companyId || '').trim();
    const locFilter = (location || '').trim().toLowerCase();
    const expFilter = (experienceLevel || experience || '').trim().toLowerCase();
    const typeFilter = (jobType || '').trim().toLowerCase();
    const skillFilter = (skill || '').trim().toLowerCase();
    const parsedMinOverlap = Number(minOverlap);
    const minSkillMatchPercentage = Number.isFinite(parsedMinOverlap) && parsedMinOverlap > 0
      ? parsedMinOverlap
      : (highOverlapOnly === 'true' ? 50 : 0);

    let user = req.user;
    let resume = null;
    let analysis = null;
    let jobs = [];
    let userApplications = [];

    if (isMongoConnected()) {
      const dbUser = await User.findById(userId).select('-password');
      if (dbUser) user = dbUser;

      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      if (resume) {
        analysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
      }
      jobs = await Job.find({ status: 'active' }).sort({ createdAt: -1 });
      userApplications = await Application.find({ candidateId: userId }).select('jobId status');
    } else {
      user = localStore.findOne('users', (u) => localStore.getId(u) === userId) || req.user;
      const userResumes = localStore
        .findAll('resumes', (r) => String(r.userId) === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      resume = userResumes[0] || null;
      if (resume) {
        const resumeId = localStore.getId(resume);
        const analyses = localStore
          .findAll('analyses', (a) => String(a.resumeId) === resumeId)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        analysis = analyses[0] || null;
      }
      jobs = localStore
        .findAll('jobs', (j) => (j.status || 'active') === 'active')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      userApplications = localStore.findAll('applications', (a) => String(a.candidateId) === userId);
    }

    const appliedMap = new Map();
    userApplications.forEach((app) => {
      const jid = app.jobId?._id ? app.jobId._id.toString() : String(app.jobId);
      appliedMap.set(jid, app.status);
    });

    const { companyMapById, companyMapByRecruiter } = await loadCompaniesForJobs(jobs);

    const resumeSkills = Array.isArray(resume?.parsedData?.skills) ? resume.parsedData.skills : [];
    const profileSkills = Array.isArray(user?.skills) ? user.skills : [];
    const candidateSkills = resumeSkills.length > 0 ? resumeSkills : profileSkills;
    const skillSource = resumeSkills.length > 0 ? 'resume' : (profileSkills.length > 0 ? 'profile' : 'none');

    // Always include all active jobs (minMatchedSkills: 0) unless user explicitly filters by minOverlap
    const recommendationResult = await aiService.recommendJobsWithAiService({
      resumeSkills: candidateSkills,
      jobs,
      atsScore: analysis?.atsScore ?? null,
      resumeText: resume?.extractedText || '',
      experience: resume?.parsedData?.experience ?? null,
      minSkillMatchPercentage,
      minMatchedSkills: 0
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

      const cid = job.companyId ? String(job.companyId._id || job.companyId) : '';
      const rid = job.recruiterId ? String(job.recruiterId._id || job.recruiterId) : '';
      const companyDoc = (cid && companyMapById.get(cid)) || (rid && companyMapByRecruiter.get(rid)) || null;

      return {
        id: jobIdStr,
        recruiterId: rid || null,
        companyId: companyDoc ? (companyDoc._id || companyDoc.id).toString() : (cid || null),
        title: job.title || matchResult.jobTitle,
        company: companyDoc?.name || job.company || matchResult.company,
        companyLogo: companyDoc?.logo || null,
        companyDescription: companyDoc?.description || '',
        companyWebsite: companyDoc?.website || '',
        companyIndustry: companyDoc?.industry || '',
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
        status: job.status || 'active',
        hasApplied: appliedMap.has(jobIdStr),
        applicationStatus: appliedMap.get(jobIdStr) || null,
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

    // Collect all available companies across active jobs so the UI Company Name dropdown stays complete even while filtered
    const availableCompaniesMap = new Map();
    matchedJobs.forEach((job) => {
      const cName = (job.company || '').trim();
      if (!cName) return;
      const key = cName.toLowerCase();
      if (!availableCompaniesMap.has(key)) {
        availableCompaniesMap.set(key, {
          id: job.companyId || null,
          name: cName,
          logo: job.companyLogo || null,
          jobsCount: 1
        });
      } else {
        availableCompaniesMap.get(key).jobsCount += 1;
      }
    });
    const availableCompanies = Array.from(availableCompaniesMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    if (companyIdFilter && companyIdFilter !== 'all') {
      matchedJobs = matchedJobs.filter(
        (job) => String(job.companyId || '') === companyIdFilter
      );
    }

    if (companyFilter && companyFilter !== 'all') {
      const compactCompanyFilter = companyFilter.replace(/\s+/g, '');
      matchedJobs = matchedJobs.filter((job) => {
        const jComp = (job.company || '').toLowerCase();
        return (
          jComp.includes(companyFilter) ||
          (compactCompanyFilter && jComp.replace(/\s+/g, '').includes(compactCompanyFilter))
        );
      });
    }

    if (searchTerm) {
      matchedJobs = matchedJobs.filter((job) => {
        const jComp = (job.company || '').toLowerCase();
        const jTitle = (job.title || '').toLowerCase();
        return (
          jTitle.includes(searchTerm) ||
          jComp.includes(searchTerm) ||
          (compactSearchTerm && jComp.replace(/\s+/g, '').includes(compactSearchTerm)) ||
          (compactSearchTerm && jTitle.replace(/\s+/g, '').includes(compactSearchTerm)) ||
          (job.description || '').toLowerCase().includes(searchTerm) ||
          (job.qualification || '').toLowerCase().includes(searchTerm) ||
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
      hasResume: Boolean(resume),
      candidateExtractedSkills: candidateSkills,
      companies: availableCompanies,
      totalJobs: matchedJobs.length,
      jobs: matchedJobs
    });
  } catch (error) {
    console.error('Recommended Jobs Error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to fetch available jobs',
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

    if (req.user.role !== 'candidate' && req.user.role !== 'admin') {
      return res.status(403).json({
        status: 'fail',
        message: 'Forbidden: Only authenticated candidates can apply for jobs'
      });
    }

    let resume = null;
    let job = null;

    if (isMongoConnected()) {
      resume = await Resume.findOne({ userId }).sort({ createdAt: -1 });
      if (mongoose.Types.ObjectId.isValid(jobId)) {
        job = await Job.findById(jobId);
      }
    } else {
      const userResumes = localStore
        .findAll('resumes', (r) => String(r.userId) === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      resume = userResumes[0] || null;
      job = localStore.findOne('jobs', (j) => localStore.getId(j) === String(jobId));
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

    if ((job.status || 'active') !== 'active') {
      return res.status(400).json({
        status: 'fail',
        message: 'This job posting is no longer accepting applications'
      });
    }

    let existingApp = null;
    if (isMongoConnected()) {
      existingApp = await Application.findOne({ jobId, candidateId: userId });
    } else {
      existingApp = localStore.findOne(
        'applications',
        (a) => String(a.jobId) === String(jobId) && String(a.candidateId) === String(userId)
      );
    }

    if (existingApp) {
      return res.status(400).json({
        status: 'fail',
        message: 'You have already applied for this job',
        application: existingApp
      });
    }

    let latestAnalysis = null;
    const resumeId = (resume._id || resume.id).toString();
    if (isMongoConnected()) {
      latestAnalysis = await ResumeAnalysis.findOne({ resumeId: resume._id }).sort({ createdAt: -1 });
    } else {
      const analyses = localStore
        .findAll('analyses', (a) => String(a.resumeId) === resumeId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      latestAnalysis = analyses[0] || null;
    }

    const matchResult = matchResumeWithJob(resume.parsedData?.skills || [], job, {
      atsScore: latestAnalysis?.atsScore ?? null,
      extractedText: resume.extractedText || '',
      experience: resume.parsedData?.experience ?? null
    });

    const recruiterId = job.recruiterId?._id ? job.recruiterId._id.toString() : String(job.recruiterId);
    const companyId = job.companyId?._id ? job.companyId._id.toString() : (job.companyId ? String(job.companyId) : null);

    let savedApp = null;
    if (isMongoConnected()) {
      savedApp = await Application.create({
        jobId,
        recruiterId,
        companyId,
        candidateId: userId,
        resumeId: resume._id,
        analysisId: latestAnalysis?._id || null,
        matchScore: matchResult.matchScore,
        skillMatchPercentage: matchResult.skillMatchPercentage,
        matchedSkills: matchResult.matchedSkills,
        missingSkills: matchResult.missingSkills,
        matchBreakdown: matchResult.matchBreakdown,
        status: 'pending',
        recruiterNotes: ''
      });
    } else {
      const generatedAppId = new mongoose.Types.ObjectId().toString();
      savedApp = localStore.insertOne('applications', {
        _id: generatedAppId,
        id: generatedAppId,
        jobId: String(jobId),
        recruiterId,
        companyId,
        candidateId: String(userId),
        resumeId,
        analysisId: latestAnalysis?._id || latestAnalysis?.id || null,
        matchScore: matchResult.matchScore,
        skillMatchPercentage: matchResult.skillMatchPercentage,
        matchedSkills: matchResult.matchedSkills,
        missingSkills: matchResult.missingSkills,
        matchBreakdown: matchResult.matchBreakdown,
        status: 'pending',
        recruiterNotes: ''
      });
    }

    return res.status(201).json({
      status: 'success',
      message: 'Application Submitted Successfully',
      application: {
        id: (savedApp._id || savedApp.id).toString(),
        jobId: String(jobId),
        recruiterId,
        companyId,
        candidateId: String(userId),
        resumeId,
        jobTitle: job.title,
        company: job.company,
        matchScore: matchResult.matchScore,
        skillMatchPercentage: matchResult.skillMatchPercentage,
        matchedSkills: matchResult.matchedSkills,
        missingSkills: matchResult.missingSkills,
        matchBreakdown: matchResult.matchBreakdown,
        status: savedApp.status,
        statusLabel: formatStatusLabel(savedApp.status),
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
 * @desc Get all jobs applied by this candidate ("My Applications")
 * @route GET /api/candidate/applications
 */
const getApplications = async (req, res) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    let list = [];

    if (isMongoConnected()) {
      const apps = await Application.find({ candidateId: userId })
        .populate('jobId')
        .populate('companyId')
        .sort({ createdAt: -1 });

      const jobsList = apps.map((a) => a.jobId).filter(Boolean);
      const { companyMapById, companyMapByRecruiter } = await loadCompaniesForJobs(jobsList);

      list = apps.map((app) => {
        const canonicalStatus = app.status === 'hired' ? 'selected' : app.status;
        const job = app.jobId || {};
        const cid = app.companyId?._id ? app.companyId._id.toString() : (job.companyId ? String(job.companyId) : '');
        const rid = job.recruiterId ? String(job.recruiterId) : '';
        const comp = app.companyId?.name ? app.companyId : ((cid && companyMapById.get(cid)) || (rid && companyMapByRecruiter.get(rid)) || null);

        return {
          id: app._id.toString(),
          jobId: job._id ? job._id.toString() : String(app.jobId),
          jobTitle: job.title || 'Job Opening',
          company: comp?.name || job.company || 'Company',
          companyLogo: comp?.logo || null,
          location: job.location || '',
          jobType: job.jobType || 'full-time',
          matchScore: app.matchScore,
          skillMatchPercentage: app.skillMatchPercentage ?? null,
          matchedSkills: app.matchedSkills || [],
          missingSkills: app.missingSkills || [],
          matchBreakdown: app.matchBreakdown || null,
          status: canonicalStatus,
          statusLabel: formatStatusLabel(app.status),
          recruiterNotes: app.recruiterNotes || '',
          appliedAt: app.createdAt,
          updatedAt: app.updatedAt
        };
      });
    } else {
      const userApps = localStore
        .findAll('applications', (app) => String(app.candidateId) === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      const jobs = localStore.findAll('jobs');
      const { companyMapById, companyMapByRecruiter } = await loadCompaniesForJobs(jobs);

      list = userApps.map((app) => {
        const job = jobs.find((j) => localStore.getId(j) === String(app.jobId)) || {};
        const cid = app.companyId ? String(app.companyId) : (job.companyId ? String(job.companyId) : '');
        const rid = app.recruiterId ? String(app.recruiterId) : (job.recruiterId ? String(job.recruiterId) : '');
        const comp = (cid && companyMapById.get(cid)) || (rid && companyMapByRecruiter.get(rid)) || null;
        const canonicalStatus = app.status === 'hired' ? 'selected' : app.status;

        return {
          id: localStore.getId(app),
          jobId: String(app.jobId),
          jobTitle: job.title || 'Job Opening',
          company: comp?.name || job.company || 'Company',
          companyLogo: comp?.logo || null,
          location: job.location || '',
          jobType: job.jobType || 'full-time',
          matchScore: app.matchScore,
          skillMatchPercentage: app.skillMatchPercentage ?? null,
          matchedSkills: app.matchedSkills || [],
          missingSkills: app.missingSkills || [],
          matchBreakdown: app.matchBreakdown || null,
          status: canonicalStatus,
          statusLabel: formatStatusLabel(app.status),
          recruiterNotes: app.recruiterNotes || '',
          appliedAt: app.createdAt,
          updatedAt: app.updatedAt || app.createdAt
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
    let comp = null;

    if (isMongoConnected()) {
      if (mongoose.Types.ObjectId.isValid(id)) {
        app = await Application.findOne({ _id: id, candidateId: userId })
          .populate('jobId')
          .populate('companyId');
        if (app) {
          job = app.jobId;
          comp = app.companyId;
        }
      }
    } else {
      const candidateApp = localStore.findOne(
        'applications',
        (a) => localStore.getId(a) === String(id) && String(a.candidateId) === userId
      );
      if (candidateApp) {
        app = candidateApp;
        job = localStore.findOne('jobs', (j) => localStore.getId(j) === String(app.jobId));
        const cid = app.companyId || job?.companyId;
        const rid = app.recruiterId || job?.recruiterId;
        comp =
          (cid && localStore.findOne('companies', (c) => localStore.getId(c) === String(cid))) ||
          (rid && localStore.findOne('companies', (c) => String(c.recruiterId) === String(rid))) ||
          null;
      }
    }

    if (!app) {
      return res.status(404).json({
        status: 'fail',
        message: 'Application not found'
      });
    }

    const canonicalStatus = app.status === 'hired' ? 'selected' : app.status;
    const isShortlisted = ['shortlisted', 'selected', 'hired'].includes(app.status);
    const isRejected = app.status === 'rejected';
    const isPending = ['pending', 'applied', 'under_review'].includes(app.status);

    const stages = [
      {
        key: 'pending',
        label: 'Pending',
        description: 'Application submitted with resume and AI match score; awaiting recruiter review',
        isComplete: true,
        date: app.createdAt
      },
      {
        key: 'shortlisted',
        label: 'Shortlisted',
        description: isShortlisted
          ? 'Candidate shortlisted by the recruiter'
          : 'Awaiting recruiter shortlisting decision',
        isComplete: isShortlisted,
        date: isShortlisted ? (app.updatedAt || app.createdAt) : null
      },
      {
        key: 'rejected',
        label: 'Rejected',
        description: isRejected
          ? 'Application not moving forward at this time'
          : isPending
          ? 'Under review'
          : 'Not rejected',
        isComplete: isRejected,
        date: isRejected ? (app.updatedAt || app.createdAt) : null
      }
    ];

    return res.status(200).json({
      status: 'success',
      application: {
        id: (app._id || app.id).toString(),
        jobTitle: job?.title || 'Job Opening',
        company: comp?.name || job?.company || 'Company',
        companyLogo: comp?.logo || null,
        matchScore: app.matchScore,
        skillMatchPercentage: app.skillMatchPercentage ?? null,
        matchedSkills: app.matchedSkills || [],
        missingSkills: app.missingSkills || [],
        matchBreakdown: app.matchBreakdown || null,
        currentStatus: canonicalStatus,
        statusLabel: formatStatusLabel(app.status),
        recruiterNotes: app.recruiterNotes || 'No notes provided yet.',
        stages,
        appliedAt: app.createdAt,
        updatedAt: app.updatedAt || app.createdAt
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
      const userResumes = localStore
        .findAll('resumes', (r) => String(r.userId) === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      resume = userResumes[0] || null;
      if (resume) {
        const resumeId = localStore.getId(resume);
        const analyses = localStore
          .findAll('analyses', (a) => String(a.resumeId) === resumeId)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        analysis = analyses[0] || null;
      }
      job = localStore.findOne('jobs', (j) => localStore.getId(j) === String(jobId));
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
  downloadMyResume,
  getResumeAnalysis,
  getRecommendedJobs,
  applyForJob,
  getApplications,
  getApplicationStatus,
  compareResumeWithJob
};
