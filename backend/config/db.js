const mongoose = require('mongoose');
require('dotenv').config();

let isConnected = false;
let connectionPromise = null;
let lastAttemptAt = 0;
let lastErrorMessage = null;
let listenersAttached = false;
let reconnectTimer = null;

const RECONNECT_RETRY_INTERVAL_MS = 15000;

const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    isConnected = true;
    lastErrorMessage = null;
  });

  mongoose.connection.on('reconnected', () => {
    isConnected = true;
    lastErrorMessage = null;
    console.log('✅ MongoDB Atlas Reconnected');
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    console.warn('⚠️ MongoDB disconnected.');
  });

  mongoose.connection.on('error', (err) => {
    isConnected = false;
    lastErrorMessage = err?.message || 'MongoDB connection error';
  });
};

const sanitizeErrorMessage = (err) => {
  if (!err || !err.message) return 'Unknown database error';
  return String(err.message).replace(/(mongodb(?:\+srv)?:\/\/[^:]+:)([^@]+)(@)/gi, '$1******$3');
};

/**
 * Connect to MongoDB Atlas database
 */
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    lastErrorMessage = null;
    return true;
  }

  if (connectionPromise) {
    return await connectionPromise;
  }

  attachConnectionListeners();

  const configuredUri = (process.env.MONGODB_URI || '').trim();
  if (process.env.NODE_ENV === 'production' && !configuredUri) {
    lastErrorMessage = 'MONGODB_URI is not set in production environment.';
    console.error(`❌ [Database] ${lastErrorMessage}`);
    return false;
  }

  const mongoUri = configuredUri || 'mongodb://localhost:27017/resume_analyzer';
  lastAttemptAt = Date.now();

  connectionPromise = (async () => {
    try {
      const conn = await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 10000
      });

      isConnected = true;
      lastErrorMessage = null;
      const host = conn.connection.host || 'Atlas Cluster';
      const dbName = conn.connection.name || 'resume_analyzer';
      console.log(`✅ MongoDB Atlas Connected: ${host} (Database: "${dbName}")`);
      return true;
    } catch (error) {
      isConnected = false;
      lastErrorMessage = sanitizeErrorMessage(error);
      console.error(`❌ MongoDB Connection Error: ${lastErrorMessage}`);

      if (
        error.message &&
        (error.message.includes('whitelist') ||
          error.message.includes('ReplicaSetNoPrimary') ||
          error.message.includes('Could not connect to any servers'))
      ) {
        console.error(
          '\n💡 Hint: Your IP may not be whitelisted on MongoDB Atlas.'
        );
        console.error(
          '   1. Go to https://cloud.mongodb.com -> Network Access'
        );
        console.error(
          '   2. Click "Add IP Address" -> Add your current IP or allow "0.0.0.0/0" for development.'
        );
        console.error(
          '   3. Save and wait 1-2 minutes for changes to apply.\n'
        );
      }
      return false;
    } finally {
      connectionPromise = null;
    }
  })();

  return await connectionPromise;
};

/**
 * Attempt reconnection on demand with cooldown so requests recover automatically
 * once Atlas becomes reachable without requiring a server restart.
 */
const ensureConnected = async ({ minRetryIntervalMs = RECONNECT_RETRY_INTERVAL_MS } = {}) => {
  if (mongoose.connection.readyState === 1) {
    return true;
  }
  if (connectionPromise) {
    return await connectionPromise;
  }
  if (Date.now() - lastAttemptAt < minRetryIntervalMs) {
    return false;
  }
  return await connectDB();
};

/**
 * Start a non-blocking background reconnect loop for long-running server processes.
 */
const startReconnectLoop = (intervalMs = 30000) => {
  if (reconnectTimer) return;
  reconnectTimer = setInterval(async () => {
    if (mongoose.connection.readyState !== 1) {
      await ensureConnected({ minRetryIntervalMs: intervalMs - 1000 });
    }
  }, intervalMs);
  if (typeof reconnectTimer.unref === 'function') {
    reconnectTimer.unref();
  }
};

const getLastError = () => lastErrorMessage;

const testConnection = async () => {
  return await connectDB();
};

module.exports = {
  connectDB,
  ensureConnected,
  startReconnectLoop,
  getLastError,
  testConnection,
  mongoose
};
