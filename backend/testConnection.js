require('dotenv').config();
const db = require('./config/db');

async function testConnection() {
  console.log('==================================================');
  console.log('Testing MongoDB Atlas Database Connection');
  console.log('==================================================');
  const uri = process.env.MONGODB_URI || '';
  const maskedUri = uri.replace(/(mongodb(?:\+srv)?:\/\/[^:]+:)([^@]+)(@.+)/, '$1******$3');
  console.log(`MONGODB_URI: ${maskedUri || '(not configured)'}`);
  console.log('--------------------------------------------------\n');

  const success = await db.testConnection();

  if (success) {
    console.log('\n🎉 MongoDB Atlas connection verified successfully!');
    process.exit(0);
  } else {
    console.log('\n⚠️ Connection could not be established.');
    console.log('Troubleshooting tips:');
    console.log('1. Verify your network connection and MongoDB Atlas credentials in backend/.env.');
    console.log('2. Ensure your current public IP is whitelisted in MongoDB Atlas Network Access (or set to 0.0.0.0/0).');
    process.exit(1);
  }
}

testConnection();
