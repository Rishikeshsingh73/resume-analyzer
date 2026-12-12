require('dotenv').config();
const express = require('express');
const cors = require('cors');
const db = require('./config/db');

// Import route handlers
const authRoutes = require('./routes/authRoutes');
const candidateRoutes = require('./routes/candidateRoutes');
const recruiterRoutes = require('./routes/recruiterRoutes');
const jobRoutes = require('./routes/jobRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

const path = require('path');
const { getAiServiceUrl, checkAiServiceHealth } = require('./services/aiService');
const { getEmailProviderStatus } = require('./services/emailService');
const Company = require('./models/Company');

const isProductionStrictDb = () =>
  process.env.NODE_ENV === 'production' && process.env.ALLOW_LOCAL_FALLBACK !== 'true';

/**
 * Ensures production requests never silently write accounts or jobs to Render's
 * ephemeral container disk when MongoDB Atlas is disconnected.
 */
const ensureDatabaseReady = async (req, res, next) => {
  if (db.mongoose?.connection?.readyState === 1) {
    return next();
  }

  const connected = await db.ensureConnected();
  if (connected && db.mongoose?.connection?.readyState === 1) {
    return next();
  }

  if (isProductionStrictDb()) {
    return res.status(503).json({
      status: 'error',
      code: 'DATABASE_UNAVAILABLE',
      message:
        'Database connection is temporarily unavailable. Nothing was saved to prevent temporary data loss. Please ensure MongoDB Atlas Network Access (0.0.0.0/0) and MONGODB_URI are active, then try again.'
    });
  }

  return next();
};

// Trust reverse proxy headers in production (Render, Railway, etc.)
app.set('trust proxy', 1);

// Configurable CORS Middleware
const rawCorsOrigins = (process.env.CORS_ORIGIN || process.env.FRONTEND_URL || '*').trim();
const corsOptions =
  rawCorsOrigins === '*' || !rawCorsOrigins
    ? { origin: true, credentials: true }
    : (() => {
        const allowedOrigins = rawCorsOrigins
          .split(',')
          .map((o) => o.trim().replace(/\/+$/, ''))
          .filter(Boolean);
        return {
          origin: (origin, callback) => {
            if (!origin) return callback(null, true);
            const normalizedOrigin = origin.replace(/\/+$/, '');
            if (allowedOrigins.includes(normalizedOrigin)) {
              return callback(null, true);
            }
            return callback(new Error(`Origin ${origin} not allowed by CORS`));
          },
          credentials: true
        };
      })();

// Global Middleware
app.use(cors(corsOptions));
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
// Serve only public company logos statically; uploaded resumes are strictly protected behind authenticated endpoints
app.use('/uploads/logos', express.static(path.join(__dirname, 'uploads', 'logos')));
app.get('/uploads/logos/:filename', async (req, res) => {
  try {
    const safeName = path.basename(req.params.filename || '');
    if (!safeName || db.mongoose?.connection?.readyState !== 1) {
      return res.status(404).json({ status: 'fail', message: 'Logo not found' });
    }
    const company = await Company.findOne({ logo: `/uploads/logos/${safeName}` }).select(
      '+logoContentBase64 +logoMimeType'
    );
    if (!company || !company.logoContentBase64) {
      return res.status(404).json({ status: 'fail', message: 'Logo not found' });
    }
    const buffer = Buffer.from(company.logoContentBase64, 'base64');
    res.setHeader('Content-Type', company.logoMimeType || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).send(buffer);
  } catch (err) {
    return res.status(404).json({ status: 'fail', message: 'Logo not found' });
  }
});

// Root Status Route
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'success',
    service: 'resume-analyzer-backend',
    health: '/api/health'
  });
});

// Health Check Route
app.get('/api/health', async (req, res) => {
  const mongoose = db.mongoose;
  if (mongoose?.connection?.readyState !== 1) {
    await db.ensureConnected();
  }
  const dbState = mongoose?.connection?.readyState === 1 ? 'connected' : 'disconnected';
  const persistenceMode =
    dbState === 'connected'
      ? 'mongodb'
      : isProductionStrictDb()
      ? 'unavailable'
      : 'local_json_fallback';

  const payload = {
    status: 'success',
    message: 'Resume Analyzer Backend API is running',
    environment: process.env.NODE_ENV || 'development',
    database: dbState,
    persistenceMode,
    databaseError: dbState === 'connected' ? null : db.getLastError(),
    aiServiceUrl: getAiServiceUrl(),
    emailService: getEmailProviderStatus(),
    timestamp: new Date().toISOString()
  };

  if (req.query.deep === 'true') {
    payload.aiService = await checkAiServiceHealth();
  }

  res.status(200).json(payload);
});

// API Routes (guarded against silent ephemeral data loss in production)
app.use('/api/auth', ensureDatabaseReady, authRoutes);
app.use('/api/candidate', ensureDatabaseReady, candidateRoutes);
app.use('/api/recruiter', ensureDatabaseReady, recruiterRoutes);
app.use('/api/jobs', ensureDatabaseReady, jobRoutes);

// Global 404 handler
app.use((req, res) => {
  res.status(404).json({
    status: 'fail',
    message: `Cannot find ${req.originalUrl} on this server`
  });
});

// Global error handler
app.use((err, req, res, next) => {
  const statusCode = err.status || err.statusCode || 500;
  if (statusCode >= 500) {
    console.error('Unhandled Application Error:', err);
  }
  res.status(statusCode).json({
    status: statusCode >= 400 && statusCode < 500 ? 'fail' : 'error',
    message: err.message || 'Internal Server Error'
  });
});

// Start Express server and connect to database
if (require.main === module) {
  app.listen(PORT, async () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('Connecting to database...');
    const connected = await db.connectDB();
    if (!connected) {
      db.startReconnectLoop(30000);
    }
  });
}

module.exports = app;
