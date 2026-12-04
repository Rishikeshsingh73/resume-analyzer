const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

// Define and ensure secure upload directory
const UPLOAD_DIR = path.resolve(__dirname, '..', 'uploads', 'resumes');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Maximum file size in bytes (10MB default)
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE_BYTES, 10) || 10 * 1024 * 1024;

// Allowed file extensions & MIME types (PDF and DOCX primary, legacy doc/txt supported)
const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.doc', '.txt'];
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/plain',
  'application/octet-stream' // fallback MIME type used by some browser/multipart clients
];

/**
 * Configure safe disk storage:
 * - Prevents directory traversal attacks
 * - Sanitizes base filenames
 * - Prepends collision-resistant unique token & timestamp
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const rawExt = path.extname(file.originalname).toLowerCase();
    // Sanitize extension: only keep alphanumeric characters
    const ext = rawExt.replace(/[^a-z0-9.]/g, '');

    // Strip directory traversal and non-alphanumeric chars from basename
    const rawBase = path.basename(file.originalname, rawExt);
    const cleanBase = rawBase
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_{2,}/g, '_')
      .substring(0, 50) || 'resume';

    // Unique random token + timestamp to prevent collisions & overwrites
    const uniqueToken = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const safeFilename = `resume_${uniqueToken}_${cleanBase}${ext}`;

    cb(null, safeFilename);
  }
});

/**
 * File filter to strictly validate file type:
 * Accepts PDF and DOCX (and backward-compatible DOC / TXT)
 */
const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mimeType = (file.mimetype || '').toLowerCase();

  const isExtensionValid = ALLOWED_EXTENSIONS.includes(ext);
  const isMimeValid = ALLOWED_MIME_TYPES.includes(mimeType);

  if (!isExtensionValid) {
    const err = new Error(
      `Invalid file type "${ext}". Only PDF and DOCX files are allowed.`
    );
    err.code = 'INVALID_FILE_TYPE';
    return cb(err, false);
  }

  // Double check MIME if extension is PDF or DOCX
  if (ext === '.pdf' && mimeType && !mimeType.includes('pdf') && mimeType !== 'application/octet-stream') {
    const err = new Error('Invalid MIME type for PDF file.');
    err.code = 'INVALID_FILE_TYPE';
    return cb(err, false);
  }

  if (
    ext === '.docx' &&
    mimeType &&
    !mimeType.includes('officedocument') &&
    !mimeType.includes('word') &&
    !mimeType.includes('zip') &&
    mimeType !== 'application/octet-stream'
  ) {
    const err = new Error('Invalid MIME type for DOCX file.');
    err.code = 'INVALID_FILE_TYPE';
    return cb(err, false);
  }

  cb(null, true);
};

// Base Multer instance
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1
  }
});

/**
 * Express middleware wrapper around multer.single('resume')
 * Provides clean, consistent HTTP 400 JSON responses for:
 * - File size exceeding limit
 * - Invalid file type / extension / MIME
 * - Missing file
 * - Unexpected multipart fields
 */
const uploadResumeMiddleware = (req, res, next) => {
  const singleUpload = upload.single('resume');

  singleUpload(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          status: 'fail',
          code: 'LIMIT_FILE_SIZE',
          message: `File size exceeds maximum limit of ${Math.round(MAX_FILE_SIZE / (1024 * 1024))}MB. Please upload a smaller file.`
        });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
          status: 'fail',
          code: 'LIMIT_UNEXPECTED_FILE',
          message: 'Unexpected file field. File must be uploaded under the field name "resume".'
        });
      }
      return res.status(400).json({
        status: 'fail',
        code: err.code || 'UPLOAD_ERROR',
        message: `Upload error: ${err.message}`
      });
    } else if (err) {
      return res.status(400).json({
        status: 'fail',
        code: err.code || 'INVALID_FILE_TYPE',
        message: err.message || 'Invalid resume file.'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        status: 'fail',
        code: 'MISSING_FILE',
        message: 'No resume file uploaded. Please attach a PDF or DOCX file under field "resume".'
      });
    }

    next();
  });
};

module.exports = {
  upload,
  uploadResumeMiddleware,
  UPLOAD_DIR,
  MAX_FILE_SIZE,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES
};
