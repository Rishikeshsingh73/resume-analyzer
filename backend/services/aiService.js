const path = require('path');
const fs = require('fs');
const { parseResume, extractResumeEntities, cleanResumeText, extractTextFromFile } = require('../utils/resumeParser');
const {
  calculateAtsScore,
  compareResumeWithJobSkills,
  recommendJobsForCandidate
} = require('../utils/atsAnalyzer');

// Configurable AI Service URL (e.g., Python FastAPI microservice)
const normalizeServiceUrl = (url) => {
  let normalized = (url || 'http://127.0.0.1:8000').trim().replace(/\/+$/, '');
  if (normalized && !/^https?:\/\//i.test(normalized)) {
    const hostWithoutPort = normalized.split('/')[0].split(':')[0];
    const isLocalOrInternal =
      hostWithoutPort === 'localhost' ||
      hostWithoutPort === '127.0.0.1' ||
      hostWithoutPort.includes('.internal') ||
      !hostWithoutPort.includes('.');
    normalized = `${isLocalOrInternal ? 'http' : 'https'}://${normalized}`;
  }
  return normalized;
};
let aiServiceUrl = normalizeServiceUrl(process.env.AI_SERVICE_URL);
const DEFAULT_TIMEOUT_MS = parseInt(process.env.AI_SERVICE_TIMEOUT_MS, 10) || 15000;

/**
 * Get currently configured AI service base URL
 */
const getAiServiceUrl = () => aiServiceUrl;

/**
 * Override AI service URL (useful in testing with mock servers)
 */
const setAiServiceUrl = (url) => {
  aiServiceUrl = normalizeServiceUrl(url);
};

/**
 * Health check for external AI service
 */
const checkAiServiceHealth = async () => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(`${aiServiceUrl}/health`, {
      method: 'GET',
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    return {
      alive: res.ok,
      status: res.status,
      url: aiServiceUrl
    };
  } catch (err) {
    return {
      alive: false,
      url: aiServiceUrl,
      error: err.message
    };
  }
};

/**
 * Send the safely stored resume file path to the AI service for parsing and ATS scoring.
 * 
 * Flow:
 * 1. Verify safe local file existence.
 * 2. Send structured request with absolute file path & metadata to AI service.
 * 3. If AI service is online, consume AI service response.
 * 4. If AI service is offline/unreachable, gracefully fall back to local parser and ATS analyzer.
 *
 * @param {string} filePath - Absolute or relative file path of the stored resume
 * @param {object} metadata - Information such as fileName, fileType, fileSize, userId
 * @returns {Promise<object>} Parsed data, ATS score, and AI recommendations
 */
const sendResumeToAiService = async (filePath, metadata = {}) => {
  if (!filePath) {
    throw new Error('File path is required to send to AI service');
  }

  const absolutePath = path.resolve(filePath);
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Resume file not found at path: ${absolutePath}`);
  }

  const fileBuffer = fs.readFileSync(absolutePath);
  const payload = {
    filePath: absolutePath,
    fileContentBase64: fileBuffer.toString('base64'),
    fileName: metadata.fileName || path.basename(absolutePath),
    fileType: metadata.fileType || 'application/pdf',
    fileSize: metadata.fileSize || fileBuffer.length,
    candidateId: metadata.userId || metadata.candidateId || null,
    jobRole: metadata.jobRole || 'General Software Engineer',
    jobId: metadata.jobId || null,
    jobSkills: metadata.jobSkills || metadata.requiredSkills || undefined,
    jobDescription: metadata.jobDescription || undefined,
    jobRequirements: metadata.jobRequirements || undefined,
    timestamp: new Date().toISOString()
  };

  // Attempt to call external AI service
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    // Try primary endpoint /api/ai/analyze-resume or fallback /analyze
    let response = await fetch(`${aiServiceUrl}/api/ai/analyze-resume`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (response.status === 404) {
      // Try alternate endpoint
      response = await fetch(`${aiServiceUrl}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    }

    clearTimeout(timeoutId);

    if (response.ok) {
      const result = await response.json();
      const aiData = result.data || result;

      return {
        success: true,
        aiServiceStatus: 'connected',
        serviceUrl: aiServiceUrl,
        filePathSent: absolutePath,
        atsScore: aiData.atsScore || 75,
        rating: aiData.rating || (aiData.atsScore >= 80 ? 'Excellent' : 'Good'),
        breakdown: aiData.breakdown || {},
        matchedSkills: aiData.matchedSkills || [],
        missingSkills: aiData.missingSkills || [],
        skillMatchPercentage: aiData.skillMatchPercentage ?? null,
        matchScore: aiData.matchScore ?? null,
        matchBreakdown: aiData.matchBreakdown ?? null,
        recommendations: aiData.recommendations || [],
        extractedText: aiData.extractedText || '',
        parsedData: aiData.parsedData || {
          skills: aiData.matchedSkills || [],
          contactInfo: aiData.contactInfo || {}
        },
        rawAiResponse: result
      };
    }
    if (!response.ok) {
      let detail = `AI service responded with status ${response.status}`;
      try {
        const errBody = await response.json();
        detail = errBody.detail || errBody.message || detail;
      } catch (e) {}

      const serviceError = new Error(detail);
      serviceError.status = response.status;
      if (response.status === 400 || response.status === 422) {
        serviceError.status = 400;
        serviceError.isClientError = true;
        serviceError.code = 'INVALID_RESUME_FILE';
      }
      throw serviceError;
    }
  } catch (err) {
    if (err && err.isClientError) {
      throw err;
    }

    // Graceful fallback to internal parser and ATS engine
    console.warn(
      `[AI Service Notice] AI service at ${aiServiceUrl} unavailable (${err.message}). Using local analyzer fallback.`
    );

    const { extractedText, parsedData } = await parseResume(
      absolutePath,
      metadata.fileType || 'application/pdf'
    );
    const atsReport = calculateAtsScore(extractedText, parsedData);

    const hasJobContext = Boolean(
      (metadata.jobSkills && metadata.jobSkills.length > 0) ||
      (metadata.requiredSkills && metadata.requiredSkills.length > 0) ||
      metadata.jobDescription ||
      metadata.jobRequirements
    );

    let matchedSkills = parsedData.skills;
    let missingSkills = ['Cloud Infrastructure (AWS/GCP)', 'CI/CD Pipelines'];
    let skillMatchPercentage = null;
    let matchScore = null;
    let matchBreakdown = null;
    let recommendations = [
      'Quantify accomplishments with measurable metrics (e.g., % improvement, users served).',
      'Include cloud deployments and containerization experience.',
      atsReport.breakdown.experienceAndImpact.feedback
    ];

    if (hasJobContext) {
      const comparison = compareResumeWithJobSkills({
        resumeSkills: parsedData.skills,
        jobSkills: metadata.jobSkills || metadata.requiredSkills || null,
        jobTitle: metadata.jobRole || '',
        jobDescription: metadata.jobDescription || '',
        jobRequirements: metadata.jobRequirements || '',
        atsScore: atsReport.atsScore,
        resumeText: extractedText,
        experience: parsedData.experience || null
      });
      matchedSkills = comparison.matchedSkills;
      missingSkills = comparison.missingSkills;
      skillMatchPercentage = comparison.skillMatchPercentage;
      matchScore = comparison.matchScore;
      matchBreakdown = comparison.matchBreakdown;
      recommendations = comparison.recommendations;
    }

    return {
      success: true,
      aiServiceStatus: 'fallback',
      serviceUrl: aiServiceUrl,
      filePathSent: absolutePath,
      atsScore: atsReport.atsScore,
      rating: atsReport.rating,
      breakdown: atsReport.breakdown,
      matchedSkills,
      missingSkills,
      skillMatchPercentage,
      matchScore,
      matchBreakdown,
      recommendations,
      extractedText,
      parsedData,
      rawAiResponse: {
        fallback: true,
        reason: err.message,
        localAtsReport: atsReport,
        filePathSent: absolutePath
      }
    };
  }
};

/**
 * Extract technical/professional skills, education, and experience from resume file or raw text.
 * Calls external AI microservice endpoint /api/ai/extract-skills if available,
 * or gracefully falls back to local NLP/regex extractor.
 * 
 * Returns structured JSON:
 * {
 *   skills: ["Python", "SQL", "React"],
 *   education: ["B.Tech"],
 *   experience: []
 * }
 */
const extractSkillsFromResume = async (filePathOrText, metadata = {}) => {
  if (!filePathOrText) {
    throw new Error('filePath or text content is required for skill extraction');
  }

  const isFilePath = typeof filePathOrText === 'string' && fs.existsSync(filePathOrText);
  let payload = {};

  if (isFilePath) {
    const absolutePath = path.resolve(filePathOrText);
    payload = {
      filePath: absolutePath,
      fileContentBase64: fs.readFileSync(absolutePath).toString('base64'),
      fileName: metadata.fileName || path.basename(absolutePath),
      fileType: metadata.fileType || (absolutePath.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf')
    };
  } else {
    payload = {
      rawText: typeof filePathOrText === 'string' ? filePathOrText : String(filePathOrText)
    };
  }

  // Attempt to call external AI microservice
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    let response = await fetch(`${aiServiceUrl}/api/ai/extract-skills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (response.status === 404) {
      response = await fetch(`${aiServiceUrl}/extract-skills`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    }

    clearTimeout(timeoutId);

    if (response.ok) {
      const result = await response.json();
      const data = result.data || result;
      return {
        success: true,
        source: 'ai-service',
        skills: data.skills || [],
        education: data.education || [],
        experience: data.experience || []
      };
    }
  } catch (err) {
    // Microservice offline, fall through to local fallback
  }

  // Local fallback extractor
  let text = '';
  if (isFilePath) {
    text = await extractTextFromFile(filePathOrText, metadata.fileType);
  } else {
    text = cleanResumeText(filePathOrText);
  }

  const entities = extractResumeEntities(text);

  return {
    success: true,
    source: 'local-fallback',
    skills: entities.skills,
    education: entities.education,
    experience: entities.experience
  };
};

/**
 * Compare resume skills against required job skills via AI microservice
 * (or local explainable matcher fallback if microservice is offline).
 */
const compareSkillsWithAiService = async ({
  resumeSkills = [],
  jobSkills = null,
  requiredSkills = null,
  jobTitle = '',
  jobDescription = '',
  jobRequirements = '',
  atsScore = null,
  resumeText = '',
  experience = null,
  filePath = null,
  fileType = null
} = {}) => {
  const resolvedFilePath = filePath ? path.resolve(filePath) : undefined;
  const payload = {
    resumeSkills,
    jobSkills: jobSkills || requiredSkills || undefined,
    requiredSkills: requiredSkills || jobSkills || undefined,
    jobTitle,
    jobDescription,
    jobRequirements,
    atsScore,
    rawText: resumeText || undefined,
    filePath: resolvedFilePath,
    fileContentBase64: resolvedFilePath && fs.existsSync(resolvedFilePath) ? fs.readFileSync(resolvedFilePath).toString('base64') : undefined,
    fileName: resolvedFilePath ? path.basename(resolvedFilePath) : undefined,
    fileType: fileType || undefined
  };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    let response = await fetch(`${aiServiceUrl}/api/ai/match-skills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (response.status === 404) {
      response = await fetch(`${aiServiceUrl}/match`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    }

    clearTimeout(timeoutId);

    if (response.ok) {
      const result = await response.json();
      const data = result.data || result;
      return {
        success: true,
        source: 'ai-service',
        ...data
      };
    }
  } catch (err) {
    // Microservice offline, fall through to local explainable matcher
  }

  let effectiveText = resumeText;
  let effectiveSkills = resumeSkills;
  let effectiveAts = atsScore;

  if ((!effectiveSkills || effectiveSkills.length === 0) && filePath && fs.existsSync(filePath)) {
    const parsed = await parseResume(path.resolve(filePath), fileType || 'application/pdf');
    effectiveText = parsed.extractedText;
    effectiveSkills = parsed.parsedData.skills;
    if (effectiveAts === null || effectiveAts === undefined) {
      effectiveAts = calculateAtsScore(effectiveText, parsed.parsedData).atsScore;
    }
  }

  const localComparison = compareResumeWithJobSkills({
    resumeSkills: effectiveSkills,
    jobSkills: jobSkills || requiredSkills,
    jobTitle,
    jobDescription,
    jobRequirements,
    atsScore: effectiveAts,
    resumeText: effectiveText,
    experience
  });

  return {
    success: true,
    source: 'local-fallback',
    ...localComparison
  };
};

/**
 * Recommend jobs with high skill overlap using AI microservice (/api/ai/recommend-jobs)
 * or local recommendation fallback when microservice is offline.
 */
const recommendJobsWithAiService = async ({
  resumeSkills = [],
  jobs = [],
  atsScore = null,
  resumeText = '',
  experience = null,
  minSkillMatchPercentage = 0,
  minMatchedSkills = 1,
  limit = null
} = {}) => {
  const plainJobs = (Array.isArray(jobs) ? jobs : []).map((job) => {
    const j = typeof job?.toObject === 'function' ? job.toObject() : job;
    return {
      id: (j._id || j.id || '').toString(),
      title: j.title || '',
      company: j.company || '',
      location: j.location || '',
      jobType: j.jobType || 'full-time',
      experienceLevel: j.experienceLevel || 'entry',
      description: j.description || '',
      requirements: j.requirements || '',
      status: j.status || 'active',
      skills: Array.isArray(j.skills)
        ? j.skills.map((s) =>
            typeof s === 'string'
              ? { name: s, isRequired: true, importanceWeight: 1.0 }
              : {
                  name: s.name || s.skill || '',
                  isRequired: s.isRequired !== false,
                  importanceWeight: typeof s.importanceWeight === 'number' ? s.importanceWeight : 1.0
                }
          )
        : []
    };
  });

  const payload = {
    resumeSkills,
    jobs: plainJobs,
    atsScore,
    rawText: resumeText || undefined,
    minSkillMatchPercentage,
    minMatchedSkills,
    limit
  };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    let response = await fetch(`${aiServiceUrl}/api/ai/recommend-jobs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (response.status === 404) {
      response = await fetch(`${aiServiceUrl}/recommend-jobs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    }

    clearTimeout(timeoutId);

    if (response.ok) {
      const result = await response.json();
      const data = result.data || result;
      const originalJobMap = new Map(
        (Array.isArray(jobs) ? jobs : []).map((j) => [(j._id || j.id || '').toString(), j])
      );
      const merged = (data.jobs || []).map((rec) => ({
        job: originalJobMap.get((rec.jobId || rec.id || '').toString()) || rec,
        ...rec
      }));
      return {
        success: true,
        source: 'ai-service',
        extractedSkills: data.extractedSkills || resumeSkills,
        jobs: merged
      };
    }
  } catch (err) {
    // Microservice offline, fall through to local recommender
  }

  const localRecommended = recommendJobsForCandidate({
    resumeSkills,
    jobs,
    atsScore,
    resumeText,
    experience,
    minSkillMatchPercentage,
    minMatchedSkills,
    limit
  });

  return {
    success: true,
    source: 'local-fallback',
    extractedSkills: resumeSkills,
    jobs: localRecommended
  };
};

module.exports = {
  sendResumeToAiService,
  extractSkillsFromResume,
  compareSkillsWithAiService,
  recommendJobsWithAiService,
  checkAiServiceHealth,
  getAiServiceUrl,
  setAiServiceUrl
};
