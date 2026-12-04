const fs = require('fs');
const path = require('path');
const {
  extractSkills,
  extractEducation,
  extractExperience,
  extractResumeEntities,
  SKILLS_DICTIONARY,
  CANONICAL_SKILLS
} = require('./skillExtractor');

/**
 * Remove unprintable control characters, null bytes, zero-width characters,
 * and private-use font glyphs from resume text.
 */
const removeUnnecessaryCharacters = (text) => {
  if (!text || typeof text !== 'string') return '';

  return (
    text
      // Normalize unicode characters to standard decomposed/composition form
      .normalize('NFKC')
      // Remove zero-width characters, BOM, directional marks
      .replace(/[\u200B-\u200D\uFEFF\u200E\u200F\u00AD]/g, '')
      // Remove non-printable ASCII control characters (excluding \t, \n, \r)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g, '')
      // Remove Private Use Area characters
      .replace(/[\uE000-\uF8FF]/g, '')
  );
};

/**
 * Standardize unicode quotation marks, hyphens, and decorative bullets.
 */
const normalizeUnicodeCharacters = (text) => {
  if (!text || typeof text !== 'string') return '';

  const bulletChars = '[\\u2022\\u2023\\u2043\\u25cf\\u25aa\\u25ab\\u25cb\\u25e6\\u25b8\\u25ba\\u2713\\u2714\\u2605\\uf0b7\\uf0a7\\u2044]';

  return (
    text
      // Standardize single quotes / apostrophes
      .replace(/[\u2018\u2019\u201A\u201B\u00B4`]/g, "'")
      // Standardize double quotes
      .replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB]/g, '"')
      // Standardize hyphens, en/em dashes, minus
      .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, '-')
      // Standardize ellipsis
      .replace(/…/g, '...')
      // Standardize line-starting bullets to "- "
      .replace(new RegExp(`^\\s*${bulletChars}\\s*`, 'gm'), '- ')
      // Standardize stray bullets inline to " | "
      .replace(new RegExp(`\\s*${bulletChars}\\s*`, 'g'), ' | ')
  );
};

/**
 * Normalize whitespace:
 * - Convert \r\n, \r, and \f to \n
 * - Convert tabs \t to single space
 * - Collapse multiple horizontal spaces to a single space
 * - Trim line boundaries
 * - Collapse 3+ consecutive newlines to 2 (clean paragraph breaks)
 * - Trim overall document
 */
const normalizeWhitespace = (text) => {
  if (!text || typeof text !== 'string') return '';

  return (
    text
      .replace(/\r\n|\r|\f/g, '\n')
      .replace(/\t/g, ' ')
      .replace(/[^\S\r\n]+/g, ' ')
      .split('\n')
      .map((line) => line.trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
};

/**
 * Full clean and normalize pipeline for resume text
 */
const cleanResumeText = (text) => {
  if (!text || typeof text !== 'string') return '';
  let cleaned = removeUnnecessaryCharacters(text);
  cleaned = normalizeUnicodeCharacters(cleaned);
  // Strip pdf-parse and document page marker artifacts (e.g. "-- 1 of 1 --")
  cleaned = cleaned.replace(/--\s*\d+\s+of\s+\d+\s*--/gi, '');
  return normalizeWhitespace(cleaned);
};

/**
 * Extract plain text from PDF buffer or file path using pdf-parse or fallback
 */
const extractTextFromPdf = async (source) => {
  let buffer;
  if (Buffer.isBuffer(source)) {
    buffer = source;
  } else if (typeof source === 'string') {
    if (!fs.existsSync(source)) {
      throw new Error(`PDF file not found at: ${source}`);
    }
    buffer = fs.readFileSync(source);
  } else {
    throw new TypeError('extractTextFromPdf requires a Buffer or file path string');
  }

  let text = '';
  try {
    const pdfParseModule = require('pdf-parse');
    if (typeof pdfParseModule === 'function') {
      const data = await pdfParseModule(buffer);
      text = data.text || '';
    } else if (pdfParseModule.PDFParse) {
      const parser = new pdfParseModule.PDFParse({ data: buffer });
      const textResult = await parser.getText();
      if (typeof parser.destroy === 'function') {
        await parser.destroy();
      }
      text = textResult?.text || (typeof textResult === 'string' ? textResult : '');
    }
  } catch (err) {
    // Fallback: extract readable ascii strings from buffer
    const raw = buffer.toString('utf-8');
    text = raw.replace(/[^\x20-\x7E\n\r\t]/g, ' ');
  }

  if (!text) {
    const raw = buffer.toString('utf-8');
    text = raw.replace(/[^\x20-\x7E\n\r\t]/g, ' ');
  }

  return cleanResumeText(text);
};

/**
 * Extract plain text from DOCX using mammoth or fallback
 */
const extractTextFromDocx = async (source) => {
  let text = '';
  try {
    const mammoth = require('mammoth');
    let result;
    if (Buffer.isBuffer(source)) {
      result = await mammoth.extractRawText({ buffer: source });
    } else if (typeof source === 'string') {
      if (!fs.existsSync(source)) {
        throw new Error(`DOCX file not found at: ${source}`);
      }
      result = await mammoth.extractRawText({ path: source });
    }
    text = result?.value || '';
  } catch (err) {
    let buffer;
    if (Buffer.isBuffer(source)) {
      buffer = source;
    } else if (typeof source === 'string' && fs.existsSync(source)) {
      buffer = fs.readFileSync(source);
    }
    if (buffer) {
      text = buffer.toString('utf-8').replace(/[^\x20-\x7E\n\r\t]/g, ' ');
    }
  }

  return cleanResumeText(text);
};

/**
 * Extract text from file depending on extension/mimetype
 */
const extractTextFromFile = async (filePath, mimeType) => {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found at path: ${filePath}`);
  }

  const lowerPath = filePath.toLowerCase();
  const buffer = fs.readFileSync(filePath);

  if (mimeType === 'application/pdf' || lowerPath.endsWith('.pdf')) {
    return await extractTextFromPdf(buffer);
  }

  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mimeType === 'application/msword' ||
    lowerPath.endsWith('.docx') ||
    lowerPath.endsWith('.doc')
  ) {
    return await extractTextFromDocx(filePath);
  }

  // Plain text or fallback
  const raw = buffer.toString('utf-8');
  return cleanResumeText(raw);
};

/**
 * Parse contact information from resume text
 */
const extractContactInfo = (text) => {
  const emailRegex = /([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/i;
  const emailMatch = text.match(emailRegex);
  const detectedEmail = emailMatch ? emailMatch[1].toLowerCase() : null;

  // Mask out email before finding phone number so timestamps/digits in email aren't captured
  const textWithoutEmail = detectedEmail ? text.replace(detectedEmail, '') : text;
  const phoneRegex = /(?:phone|tel|mobile|cell)?[:\s]*(\+?[0-9]{1,3}[-.\s]?(?:\([0-9]{2,4}\)[-.\s]?)?[0-9]{3,5}[-.\s]?[0-9]{3,5})/i;
  const phoneMatch = textWithoutEmail.match(phoneRegex);

  const linkedinRegex = /(?:linkedin\.com\/in\/[\w-]+)/i;
  const githubRegex = /(?:github\.com\/[\w-]+)/i;

  const linkedinMatch = text.match(linkedinRegex);
  const githubMatch = text.match(githubRegex);

  return {
    email: detectedEmail,
    phone: phoneMatch ? phoneMatch[1].trim() : null,
    linkedin: linkedinMatch ? `https://${linkedinMatch[0]}` : null,
    github: githubMatch ? `https://${githubMatch[0]}` : null
  };
};

/**
 * Extract summary, experience, and education sections from text
 */
const extractSections = (text) => {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const sections = {
    summary: '',
    experience: [],
    education: []
  };

  let currentSection = 'summary';

  lines.forEach((line) => {
    const lower = line.toLowerCase();
    if (/^(work\s+experience|experience|employment|work\s+history)/i.test(lower)) {
      currentSection = 'experience';
      return;
    }
    if (/^(education|academic|qualifications|degrees)/i.test(lower)) {
      currentSection = 'education';
      return;
    }
    if (/^(skills|technical\s+skills|core\s+competencies)/i.test(lower)) {
      currentSection = 'skills';
      return;
    }

    if (currentSection === 'experience' && line.length > 5) {
      sections.experience.push(line);
    } else if (currentSection === 'education' && line.length > 5) {
      sections.education.push(line);
    } else if (currentSection === 'summary' && !sections.summary && line.length > 20) {
      sections.summary = line;
    }
  });

  return sections;
};

/**
 * Full resume parsing workflow
 */
const parseResume = async (filePath, mimeType) => {
  const extractedText = await extractTextFromFile(filePath, mimeType);
  const contactInfo = extractContactInfo(extractedText);
  const entities = extractResumeEntities(extractedText);
  const sections = extractSections(extractedText);

  const education = entities.education.length > 0 ? entities.education : sections.education.slice(0, 5);
  const experience = entities.experience.length > 0 ? entities.experience : sections.experience.slice(0, 10);

  return {
    extractedText,
    parsedData: {
      contactInfo,
      skills: entities.skills,
      education,
      experience
    }
  };
};

module.exports = {
  extractTextFromFile,
  extractTextFromPdf,
  extractTextFromDocx,
  cleanResumeText,
  normalizeWhitespace,
  normalizeUnicodeCharacters,
  removeUnnecessaryCharacters,
  extractContactInfo,
  extractSkills,
  extractEducation,
  extractExperience,
  extractResumeEntities,
  extractSections,
  parseResume,
  SKILLS_DICTIONARY,
  CANONICAL_SKILLS
};

