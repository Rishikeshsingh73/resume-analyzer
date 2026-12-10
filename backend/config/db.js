const mongoose = require('mongoose');
require('dotenv').config();

let isConnected = false;

/**
 * Connect to MongoDB Atlas database
 */
const connectDB = async () => {
  if (isConnected && mongoose.connection.readyState === 1) {
    return true;
  }

  const configuredUri = (process.env.MONGODB_URI || '').trim();
  if (process.env.NODE_ENV === 'production' && !configuredUri) {
    console.error('❌ [Database] MONGODB_URI is not set in production environment.');
    return false;
  }

  const mongoUri = configuredUri || 'mongodb://localhost:27017/resume_analyzer';

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000
    });

    isConnected = true;
    const host = conn.connection.host || 'Atlas Cluster';
    const dbName = conn.connection.name || 'resume_analyzer';
    console.log(`✅ MongoDB Atlas Connected: ${host} (Database: "${dbName}")`);
    return true;
  } catch (error) {
    isConnected = false;
    console.error(`❌ MongoDB Connection Error: ${error.message}`);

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
  }
};

const testConnection = async () => {
  return await connectDB();
};

module.exports = {
  connectDB,
  testConnection,
  mongoose
};
