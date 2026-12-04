/**
 * ATS (Applicant Tracking System) and Job Matching Analyzer
 */

const { extractSkills, CANONICAL_SKILLS } = require('./skillExtractor');

const ACTION_VERBS = [
  'built', 'developed', 'architected', 'led', 'designed', 'created', 'implemented',
  'optimized', 'engineered', 'launched', 'improved', 'scaled', 'delivered', 'managed',
  'reduced', 'increased', 'integrated', 'orchestrated', 'automated'
];

const SKILL_COMPARISON_ALIASES = {
  js: 'javascript',
  javascript: 'javascript',
  ecmascript: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  py: 'python',
  python: 'python',
  python3: 'python',
  react: 'react',
  'react.js': 'react',
  reactjs: 'react',
  'react js': 'react',
  next: 'next.js',
  'next.js': 'next.js',
  nextjs: 'next.js',
  'next js': 'next.js',
  vue: 'vue.js',
  'vue.js': 'vue.js',
  vuejs: 'vue.js',
  'vue js': 'vue.js',
  angular: 'angular',
  angularjs: 'angular',
  node: 'node.js',
  'node.js': 'node.js',
  nodejs: 'node.js',
  'node js': 'node.js',
  express: 'express.js',
  'express.js': 'express.js',
  expressjs: 'express.js',
  'express js': 'express.js',
  tailwind: 'tailwind css',
  'tailwind css': 'tailwind css',
  tailwindcss: 'tailwind css',
  postgres: 'postgresql',
  postgresql: 'postgresql',
  mongo: 'mongodb',
  mongodb: 'mongodb',
  k8s: 'kubernetes',
  kubernetes: 'kubernetes',
  aws: 'aws',
  'amazon web services': 'aws',
  gcp: 'gcp',
  'google cloud': 'gcp',
  'google cloud platform': 'gcp',
  azure: 'azure',
  'microsoft azure': 'azure',
  'ci/cd': 'ci/cd',
  cicd: 'ci/cd',
  'ci cd': 'ci/cd',
  rest: 'restful apis',
  'rest api': 'restful apis',
  'rest apis': 'restful apis',
  restful: 'restful apis',
  'restful api': 'restful apis',
  'restful apis': 'restful apis',
  cpp: 'c++',
  'c++': 'c++',
  csharp: 'c#',
  'c#': 'c#',
  '.net': '.net',
  dotnet: '.net',
  'dot net': '.net',
  golang: 'go',
  go: 'go',
  spring: 'spring boot',
  'spring boot': 'spring boot',
  springboot: 'spring boot',
  rails: 'ruby on rails',
  'ruby on rails': 'ruby on rails',
  ml: 'machine learning',
  'machine learning': 'machine learning',
  ai: 'ai',
  'artificial intelligence': 'ai',
  nlp: 'nlp',
  'natural language processing': 'nlp',
  llm: 'llms',
  llms: 'llms',
  'large language models': 'llms',
  genai: 'generative ai',
  'generative ai': 'generative ai',
  sklearn: 'scikit-learn',
  'scikit-learn': 'scikit-learn',
  huggingface: 'hugging face',
  'hugging face': 'hugging face',
  oop: 'oop',
  'object-oriented programming': 'oop',
  tdd: 'tdd',
  'test-driven development': 'tdd',
  shell: 'shell scripting',
  'shell scripting': 'shell scripting',
  html5: 'html',
  html: 'html',
  css3: 'css',
  css: 'css',
  'html/css': 'html/css'
};

const roundPct = (val) => {
  const rounded = Math.round(Number(val) * 100) / 100;
  return Number.isInteger(rounded) ? rounded : rounded;
};

/**
 * Normalize a skill string into a Set of canonical comparison keys.
 * Prevents false positives (e.g., 'java' vs 'javascript') while unifying aliases.
 */
const normalizeSkillKeys = (skillName) => {
  if (!skillName || typeof skillName !== 'string') return new Set();
  const cleaned = skillName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return new Set();

  const keys = new Set();
  if (SKILL_COMPARISON_ALIASES[cleaned]) {
    const canonical = SKILL_COMPARISON_ALIASES[cleaned];
    keys.add(canonical);
    if (canonical === 'html/css') {
      keys.add('html');
      keys.add('css');
    }
  } else if (CANONICAL_SKILLS[cleaned]) {
    const mapped = CANONICAL_SKILLS[cleaned].toLowerCase();
    keys.add(SKILL_COMPARISON_ALIASES[mapped] || mapped);
  } else {
    keys.add(cleaned);
  }

  if (cleaned.includes('/') && cleaned !== 'ci/cd') {
    cleaned.split('/').forEach((part) => {
      const p = part.trim();
      if (p) {
        keys.add(SKILL_COMPARISON_ALIASES[p] || p);
      }
    });
  }

  return keys;
};

/**
 * Calculate ATS Compatibility Score and category metrics
 */
const calculateAtsScore = (extractedText, parsedData) => {
  const text = (extractedText || '').toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  let totalScore = 0;
  const breakdown = {
    contactInfo: { score: 0, max: 20, feedback: '' },
    skillsDensity: { score: 0, max: 30, feedback: '' },
    experienceAndImpact: { score: 0, max: 25, feedback: '' },
    structureAndFormat: { score: 0, max: 25, feedback: '' }
  };

  // 1. Contact Info (Max 20)
  const { contactInfo } = parsedData;
  let contactScore = 0;
  if (contactInfo.email) contactScore += 8;
  if (contactInfo.phone) contactScore += 6;
  if (contactInfo.linkedin || contactInfo.github) contactScore += 6;
  breakdown.contactInfo.score = contactScore;
  breakdown.contactInfo.feedback =
    contactScore >= 18
      ? 'Comprehensive contact details identified.'
      : 'Include LinkedIn, GitHub, phone, and professional email.';
  totalScore += contactScore;

  // 2. Skills Density (Max 30)
  const skillsCount = (parsedData.skills || []).length;
  let skillScore = 0;
  if (skillsCount >= 10) skillScore = 30;
  else if (skillsCount >= 6) skillScore = 24;
  else if (skillsCount >= 3) skillScore = 18;
  else if (skillsCount >= 1) skillScore = 10;
  else skillScore = 5;

  breakdown.skillsDensity.score = skillScore;
  breakdown.skillsDensity.feedback =
    skillsCount >= 8
      ? `Strong skill profile (${skillsCount} keywords identified).`
      : 'Add more relevant industry tools and technical skills to your skills section.';
  totalScore += skillScore;

  // 3. Experience and Impact (Max 25)
  let impactScore = 10;
  // Check action verbs
  let verbsFound = 0;
  ACTION_VERBS.forEach((verb) => {
    if (text.includes(verb)) verbsFound++;
  });
  impactScore += Math.min(10, verbsFound * 2);

  // Check quantified impact (percentages, numbers)
  const hasNumbers = /\b\d+(\.\d+)?%|\b\d+\+\s*(users|clients|projects|years|team)/i.test(text);
  if (hasNumbers) impactScore += 5;

  breakdown.experienceAndImpact.score = Math.min(25, impactScore);
  breakdown.experienceAndImpact.feedback =
    impactScore >= 20
      ? 'Strong use of action-oriented verbs and quantified achievements.'
      : 'Start bullet points with strong action verbs (e.g. Architected, Scaled) and include quantifiable metrics.';
  totalScore += breakdown.experienceAndImpact.score;

  // 4. Structure & Length (Max 25)
  let structureScore = 15;
  if (wordCount >= 200 && wordCount <= 1200) {
    structureScore += 10;
  } else if (wordCount > 50) {
    structureScore += 5;
  }
  breakdown.structureAndFormat.score = structureScore;
  breakdown.structureAndFormat.feedback =
    wordCount >= 250
      ? 'Optimal resume length for standard ATS screeners.'
      : 'Resume content appears concise. Expand upon key projects and responsibilities.';
  totalScore += structureScore;

  // Rating label
  let rating = 'Needs Work';
  if (totalScore >= 85) rating = 'Excellent';
  else if (totalScore >= 70) rating = 'Good';
  else if (totalScore >= 55) rating = 'Average';

  return {
    atsScore: Math.min(100, Math.round(totalScore)),
    rating,
    wordCount,
    breakdown
  };
};

/**
 * Normalize job skills from explicit skills array or extract from job text
 */
const normalizeJobSkills = (jobSkills = null, jobTitle = '', jobDescription = '', jobRequirements = '') => {
  const rawItems = [];

  if (Array.isArray(jobSkills) && jobSkills.length > 0) {
    jobSkills.forEach((item) => {
      if (typeof item === 'string') {
        const name = item.trim();
        if (name) {
          rawItems.push({ name, isRequired: true, importanceWeight: 1.0 });
        }
      } else if (item && typeof item === 'object') {
        const name = String(item.name || item.skill || '').trim();
        if (name) {
          const parsedWeight = Number(item.importanceWeight);
          rawItems.push({
            name,
            isRequired: item.isRequired !== false,
            importanceWeight: Number.isFinite(parsedWeight) && parsedWeight > 0 ? parsedWeight : 1.0
          });
        }
      }
    });
  }

  if (rawItems.length === 0) {
    const combinedText = [jobTitle, jobDescription, jobRequirements].filter(Boolean).join(' ').trim();
    if (combinedText) {
      extractSkills(combinedText).forEach((skillName) => {
        rawItems.push({ name: skillName, isRequired: true, importanceWeight: 1.0 });
      });
    }
  }

  // Deduplicate by primary normalized key
  const deduped = new Map();
  rawItems.forEach((item) => {
    const keys = normalizeSkillKeys(item.name);
    const primaryKey = keys.size > 0 ? Array.from(keys).sort()[0] : item.name.toLowerCase();
    const existing = deduped.get(primaryKey);
    if (!existing) {
      deduped.set(primaryKey, { ...item, _keys: keys });
    } else {
      existing.isRequired = existing.isRequired || item.isRequired;
      existing.importanceWeight = Math.max(existing.importanceWeight, item.importanceWeight);
    }
  });

  return Array.from(deduped.values());
};

/**
 * Compare candidate resume skills against required/preferred job skills and compute:
 * - matchedSkills
 * - missingSkills
 * - skillMatchPercentage (required skills match %)
 * - matchScore (overall explainable 0-100 match score)
 * - matchBreakdown (transparent weighted component breakdown)
 */
const compareResumeWithJobSkills = ({
  resumeSkills = [],
  jobSkills = null,
  jobTitle = '',
  jobDescription = '',
  jobRequirements = '',
  atsScore = null,
  resumeText = '',
  experience = null
} = {}) => {
  const candSkillsInput = Array.isArray(resumeSkills) && resumeSkills.length > 0
    ? resumeSkills
    : (resumeText ? extractSkills(resumeText) : []);

  const candidateEntries = [];
  const candidateAllKeys = new Set();
  candSkillsInput.forEach((rawSkill) => {
    const label = String(rawSkill || '').trim();
    if (!label) return;
    const keys = normalizeSkillKeys(label);
    candidateEntries.push({ label, keys });
    keys.forEach((k) => candidateAllKeys.add(k));
  });

  const normalizedJobSkills = normalizeJobSkills(jobSkills, jobTitle, jobDescription, jobRequirements);
  const requiredItems = normalizedJobSkills.filter((s) => s.isRequired);
  const preferredItems = normalizedJobSkills.filter((s) => !s.isRequired);
  const primaryItems = requiredItems.length > 0 ? requiredItems : preferredItems;

  const matchedSkills = [];
  const requiredMatchedSkills = [];
  const missingRequiredSkills = [];
  const preferredMatchedSkills = [];
  const missingPreferredSkills = [];
  const matchedSkillDetails = [];
  const missingSkillDetails = [];

  let reqMatchedWeight = 0;
  let reqTotalWeight = 0;
  let prefMatchedWeight = 0;
  let prefTotalWeight = 0;

  normalizedJobSkills.forEach((item) => {
    let matchedCandLabel = null;
    let matchType = null;

    for (const cand of candidateEntries) {
      let hasIntersection = false;
      for (const k of item._keys) {
        if (cand.keys.has(k)) {
          hasIntersection = true;
          break;
        }
      }
      if (hasIntersection) {
        matchedCandLabel = cand.label;
        matchType = cand.label.trim().toLowerCase() === item.name.toLowerCase() ? 'exact' : 'alias';
        break;
      }
    }

    const weight = item.importanceWeight;
    if (item.isRequired) {
      reqTotalWeight += weight;
    } else {
      prefTotalWeight += weight;
    }

    if (matchedCandLabel) {
      matchedSkills.push(item.name);
      if (item.isRequired) {
        requiredMatchedSkills.push(item.name);
        reqMatchedWeight += weight;
      } else {
        preferredMatchedSkills.push(item.name);
        prefMatchedWeight += weight;
      }
      matchedSkillDetails.push({
        skill: item.name,
        matchedWith: matchedCandLabel,
        isRequired: item.isRequired,
        importanceWeight: weight,
        matchType
      });
    } else {
      if (item.isRequired) {
        missingRequiredSkills.push(item.name);
      } else {
        missingPreferredSkills.push(item.name);
      }
      missingSkillDetails.push({
        skill: item.name,
        isRequired: item.isRequired,
        importanceWeight: weight
      });
    }
  });

  const missingSkills = [...missingRequiredSkills, ...missingPreferredSkills];

  let skillMatchPercentage = 0;
  if (requiredItems.length > 0) {
    skillMatchPercentage = roundPct((requiredMatchedSkills.length / requiredItems.length) * 100);
  } else if (preferredItems.length > 0) {
    skillMatchPercentage = roundPct((preferredMatchedSkills.length / preferredItems.length) * 100);
  }

  const totalJobSkills = normalizedJobSkills.length;
  const overallSkillCoveragePercentage = totalJobSkills > 0
    ? roundPct((matchedSkills.length / totalJobSkills) * 100)
    : 0;

  const totalWeightedAll = reqTotalWeight + prefTotalWeight * 0.5;
  const matchedWeightedAll = reqMatchedWeight + prefMatchedWeight * 0.5;
  const weightedSkillMatchPercentage = totalWeightedAll > 0
    ? roundPct((matchedWeightedAll / totalWeightedAll) * 100)
    : 0;

  // Explainable Multi-Factor Scoring Model (Normalized to 0 - 100)
  const activeFactors = [];

  if (requiredItems.length > 0) {
    activeFactors.push({
      key: 'requiredSkills',
      label: 'Required Skills Match',
      baseWeight: 60,
      rawPct: reqTotalWeight > 0 ? (reqMatchedWeight / reqTotalWeight) * 100 : 0,
      details: `Matched ${requiredMatchedSkills.length} of ${requiredItems.length} required job skills (${skillMatchPercentage}%).`
    });
  }

  if (preferredItems.length > 0) {
    activeFactors.push({
      key: 'preferredSkills',
      label: 'Preferred / Bonus Skills',
      baseWeight: requiredItems.length > 0 ? 15 : 75,
      rawPct: prefTotalWeight > 0 ? (prefMatchedWeight / prefTotalWeight) * 100 : 0,
      details: `Matched ${preferredMatchedSkills.length} of ${preferredItems.length} preferred/optional skills.`
    });
  }

  const jobContextText = [jobTitle, jobDescription, jobRequirements].filter(Boolean).join(' ').trim();
  if (jobContextText) {
    const jobContextSkills = extractSkills(jobContextText);
    const stopWords = new Set([
      'and', 'the', 'for', 'with', 'that', 'this', 'from', 'are', 'you', 'will',
      'our', 'your', 'have', 'has', 'into', 'using', 'build', 'work', 'team',
      'role', 'seeking', 'looking', 'strong', 'experience', 'proficiency', 'modern'
    ]);
    const tokenMatches = (`${jobTitle} ${jobRequirements}`.toLowerCase().match(/[a-z0-9#+.]{3,}/g) || []);
    const titleTokens = Array.from(new Set(tokenMatches.filter((t) => !stopWords.has(t)))).sort().slice(0, 12);

    const resumeLower = (resumeText || '').toLowerCase();
    let contextHits = 0;
    let contextTotal = 0;

    if (jobContextSkills.length > 0) {
      contextTotal += jobContextSkills.length;
      jobContextSkills.forEach((js) => {
        const jsKeys = normalizeSkillKeys(js);
        let hit = false;
        for (const k of jsKeys) {
          if (candidateAllKeys.has(k)) {
            hit = true;
            break;
          }
        }
        if (!hit && resumeLower && resumeLower.includes(js.toLowerCase())) {
          hit = true;
        }
        if (hit) contextHits++;
      });
    }

    if (resumeLower && titleTokens.length > 0) {
      contextTotal += titleTokens.length;
      titleTokens.forEach((tok) => {
        const inCand = candidateAllKeys.has(tok) || Array.from(candidateAllKeys).some((ck) => ck.includes(tok));
        const inResume = resumeLower.includes(tok);
        if (inCand || inResume) {
          contextHits++;
        }
      });
    }

    if (Array.isArray(experience)) {
      contextTotal += 1;
      if (experience.length > 0) contextHits++;
    }

    const contextRawPct = contextTotal > 0 ? (contextHits / contextTotal) * 100 : overallSkillCoveragePercentage;
    activeFactors.push({
      key: 'roleAndKeywordAlignment',
      label: 'Role & Keyword Alignment',
      baseWeight: 15,
      rawPct: Math.min(100, contextRawPct),
      details: contextTotal > 0
        ? `Aligned ${contextHits} of ${contextTotal} role, requirement, and domain context signals.`
        : 'Evaluated role keyword alignment from job profile.'
    });
  }

  if (atsScore !== null && atsScore !== undefined && Number.isFinite(Number(atsScore))) {
    const clampedAts = Math.max(0, Math.min(100, Number(atsScore)));
    activeFactors.push({
      key: 'resumeAtsQuality',
      label: 'Resume ATS Readiness',
      baseWeight: 10,
      rawPct: clampedAts,
      details: `Resume ATS readiness score is ${roundPct(clampedAts)}/100.`
    });
  }

  const totalBaseWeight = activeFactors.reduce((acc, f) => acc + f.baseWeight, 0);
  const components = [];
  let rawTotalScore = 0;

  if (totalBaseWeight > 0) {
    activeFactors.forEach((f) => {
      const normWeight = (f.baseWeight / totalBaseWeight) * 100;
      const earned = (f.rawPct / 100) * normWeight;
      rawTotalScore += earned;
      components.push({
        key: f.key,
        label: f.label,
        score: Math.round(earned * 10) / 10,
        maxScore: Math.round(normWeight * 10) / 10,
        weightPercentage: Math.round(normWeight * 10) / 10,
        rawPercentage: roundPct(f.rawPct),
        details: f.details
      });
    });
  }

  const matchScore = Math.max(0, Math.min(100, Math.round(rawTotalScore)));

  let matchRating = 'Low Match';
  if (matchScore >= 85) matchRating = 'Excellent Match';
  else if (matchScore >= 70) matchRating = 'Strong Match';
  else if (matchScore >= 55) matchRating = 'Good Match';
  else if (matchScore >= 35) matchRating = 'Partial Match';

  let summary = 'No job skills were specified for comparison.';
  if (totalJobSkills > 0) {
    const denomCount = requiredItems.length > 0 ? requiredItems.length : primaryItems.length;
    summary = `Overall match score of ${matchScore}/100 (${matchRating}): matched ${requiredMatchedSkills.length}/${denomCount} required skills (${skillMatchPercentage}% skill match).`;
    if (missingRequiredSkills.length > 0) {
      summary += ` Missing required: ${missingRequiredSkills.slice(0, 5).join(', ')}.`;
    }
  }

  // Human-readable recommendation reasons explaining skill overlap
  const recommendationReasons = [];
  let matchReason = 'Evaluated based on role and keyword alignment.';

  if (requiredItems.length > 0) {
    matchReason = `Matches ${requiredMatchedSkills.length} of ${requiredItems.length} required skills.`;
    recommendationReasons.push(matchReason);
    if (preferredMatchedSkills.length > 0) {
      recommendationReasons.push(
        `Also matches ${preferredMatchedSkills.length} of ${preferredItems.length} preferred skills (${preferredMatchedSkills.slice(0, 3).join(', ')}).`
      );
    }
    if (requiredMatchedSkills.length > 0) {
      recommendationReasons.push(
        `Overlapping required skills (${skillMatchPercentage}%): ${requiredMatchedSkills.slice(0, 5).join(', ')}.`
      );
    }
    if (missingRequiredSkills.length > 0 && missingRequiredSkills.length <= 2 && requiredMatchedSkills.length > 0) {
      const skillWord = missingRequiredSkills.length === 1 ? 'skill' : 'skills';
      recommendationReasons.push(
        `Only missing ${missingRequiredSkills.length} required ${skillWord}: ${missingRequiredSkills.join(', ')}.`
      );
    }
  } else if (preferredItems.length > 0) {
    matchReason = `Matches ${preferredMatchedSkills.length} of ${preferredItems.length} listed skills.`;
    recommendationReasons.push(matchReason);
    if (preferredMatchedSkills.length > 0) {
      recommendationReasons.push(
        `Overlapping skills (${skillMatchPercentage}%): ${preferredMatchedSkills.slice(0, 5).join(', ')}.`
      );
    }
  } else {
    recommendationReasons.push(matchReason);
  }

  let overlapTier = 'Low';
  if (matchedSkills.length === 0) {
    overlapTier = 'None';
  } else if (skillMatchPercentage >= 60) {
    overlapTier = 'High';
  } else if (skillMatchPercentage >= 35) {
    overlapTier = 'Moderate';
  }

  const recommendations = [];
  if (missingRequiredSkills.length > 0) {
    recommendations.push(
      `Prioritize acquiring or highlighting required skills: ${missingRequiredSkills.slice(0, 4).join(', ')}.`
    );
  }
  if (missingPreferredSkills.length > 0) {
    recommendations.push(
      `Add preferred bonus skills to strengthen competitiveness: ${missingPreferredSkills.slice(0, 3).join(', ')}.`
    );
  }
  if (jobTitle) {
    recommendations.push(
      `Tailor project bullet points to demonstrate direct impact relevant to "${jobTitle}".`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push('Strong alignment across all required skills; emphasize measurable project outcomes.');
  }

  const matchBreakdown = {
    overallScore: matchScore,
    rating: matchRating,
    overlapTier,
    matchReason,
    recommendationReasons,
    skillMatchPercentage,
    weightedSkillMatchPercentage,
    overallSkillCoveragePercentage,
    counts: {
      totalJobSkills,
      requiredSkillsTotal: requiredItems.length,
      requiredSkillsMatched: requiredMatchedSkills.length,
      requiredSkillsMissing: missingRequiredSkills.length,
      preferredSkillsTotal: preferredItems.length,
      preferredSkillsMatched: preferredMatchedSkills.length,
      preferredSkillsMissing: missingPreferredSkills.length,
      candidateSkillsTotal: candidateEntries.length,
      matchedSkillsTotal: matchedSkills.length
    },
    requiredMatchedSkills,
    requiredMissingSkills: missingRequiredSkills,
    preferredMatchedSkills,
    preferredMissingSkills: missingPreferredSkills,
    matchedSkillDetails,
    missingSkillDetails,
    components,
    summary
  };

  return {
    jobTitle: jobTitle || null,
    matchedSkills,
    missingSkills,
    requiredMatchedSkills,
    requiredMissingSkills: missingRequiredSkills,
    preferredMatchedSkills,
    preferredMissingSkills: missingPreferredSkills,
    requiredMatchedCount: requiredMatchedSkills.length,
    requiredTotalCount: requiredItems.length,
    matchedSkillCount: matchedSkills.length,
    overlapTier,
    matchReason,
    recommendationReasons,
    skillMatchPercentage,
    weightedSkillMatchPercentage,
    overallSkillCoveragePercentage,
    matchScore,
    matchRating,
    matchBreakdown,
    recommendations
  };
};

/**
 * Match a candidate's resume skills against a job's requirements
 */
const matchResumeWithJob = (candidateSkills = [], job = {}, options = {}) => {
  const safeJob = job || {};
  const comparison = compareResumeWithJobSkills({
    resumeSkills: candidateSkills,
    jobSkills: Array.isArray(safeJob.skills) && safeJob.skills.length > 0 ? safeJob.skills : null,
    jobTitle: safeJob.title || '',
    jobDescription: safeJob.description || '',
    jobRequirements: safeJob.requirements || '',
    atsScore: options.atsScore ?? null,
    resumeText: options.resumeText || options.extractedText || '',
    experience: options.experience ?? null
  });

  return {
    jobId: safeJob._id || safeJob.id,
    jobTitle: safeJob.title,
    company: safeJob.company,
    matchScore: comparison.matchScore,
    matchRating: comparison.matchRating,
    overlapTier: comparison.overlapTier,
    matchReason: comparison.matchReason,
    recommendationReasons: comparison.recommendationReasons,
    requiredMatchedCount: comparison.requiredMatchedCount,
    requiredTotalCount: comparison.requiredTotalCount,
    matchedSkillCount: comparison.matchedSkillCount,
    skillMatchPercentage: comparison.skillMatchPercentage,
    weightedSkillMatchPercentage: comparison.weightedSkillMatchPercentage,
    overallSkillCoveragePercentage: comparison.overallSkillCoveragePercentage,
    matchedSkills: comparison.matchedSkills,
    missingSkills: comparison.missingSkills,
    requiredMatchedSkills: comparison.requiredMatchedSkills,
    requiredMissingSkills: comparison.requiredMissingSkills,
    preferredMatchedSkills: comparison.preferredMatchedSkills,
    preferredMissingSkills: comparison.preferredMissingSkills,
    matchBreakdown: comparison.matchBreakdown,
    recommendations: comparison.recommendations
  };
};

/**
 * Recommend jobs with high skill overlap for a candidate based on extracted skills.
 * Ranks primarily by skill overlap (skillMatchPercentage, matched count, matchScore)
 * and attaches human-readable reasons such as "Matches 5 of 6 required skills.".
 */
const recommendJobsForCandidate = ({
  resumeSkills = [],
  jobs = [],
  atsScore = null,
  resumeText = '',
  experience = null,
  minSkillMatchPercentage = 0,
  minMatchedSkills = 1,
  limit = null
} = {}) => {
  if (!Array.isArray(jobs) || jobs.length === 0) {
    return [];
  }

  const candSkills = Array.isArray(resumeSkills) && resumeSkills.length > 0
    ? resumeSkills
    : (resumeText ? extractSkills(resumeText) : []);
  const hasCandidateSkills = candSkills.length > 0;

  const evaluated = [];

  for (const job of jobs) {
    if (!job || typeof job !== 'object') continue;
    if ((job.status || 'active').toLowerCase() !== 'active') continue;

    const matchResult = matchResumeWithJob(candSkills, job, {
      atsScore,
      extractedText: resumeText,
      experience
    });

    if (hasCandidateSkills) {
      if (matchResult.matchedSkillCount < Math.max(0, Number(minMatchedSkills) || 0)) {
        continue;
      }
      if (matchResult.skillMatchPercentage < (Number(minSkillMatchPercentage) || 0)) {
        continue;
      }
    } else {
      matchResult.matchReason = 'Upload your resume to compute skill overlap.';
      matchResult.recommendationReasons = ['Upload your resume to see personalized skill overlap.'];
    }

    evaluated.push({
      job,
      ...matchResult
    });
  }

  evaluated.sort((a, b) => {
    if (b.skillMatchPercentage !== a.skillMatchPercentage) {
      return b.skillMatchPercentage - a.skillMatchPercentage;
    }
    if (b.requiredMatchedCount !== a.requiredMatchedCount) {
      return b.requiredMatchedCount - a.requiredMatchedCount;
    }
    if (b.matchedSkillCount !== a.matchedSkillCount) {
      return b.matchedSkillCount - a.matchedSkillCount;
    }
    return (b.matchScore || 0) - (a.matchScore || 0);
  });

  return limit && limit > 0 ? evaluated.slice(0, limit) : evaluated;
};

module.exports = {
  calculateAtsScore,
  matchResumeWithJob,
  compareResumeWithJobSkills,
  recommendJobsForCandidate,
  normalizeSkillKeys,
  normalizeJobSkills,
  ACTION_VERBS
};
