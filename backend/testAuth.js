const http = require('http');
require('dotenv').config();
const app = require('./index');
const db = require('./config/db');

const TEST_PORT = 5099;

// Helper to make HTTP requests
const request = (method, path, body = null, headers = {}) => {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const reqHeaders = {
      'Content-Type': 'application/json',
      ...headers
    };

    if (payload) {
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path,
        method,
        headers: reqHeaders
      },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = rawData ? JSON.parse(rawData) : {};
            resolve({ status: res.statusCode, body: parsed });
          } catch (e) {
            resolve({ status: res.statusCode, body: rawData });
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
};

async function runTests() {
  console.log('====================================================');
  console.log('Step 7 — Authentication & Route Protection Test Suite');
  console.log('====================================================\n');

  // Attempt database connection
  console.log('🔄 Initializing database connection...');
  await db.connectDB();

  // Start test server
  const server = app.listen(TEST_PORT);
  await new Promise((res) => setTimeout(res, 500));

  let passedTests = 0;
  let totalTests = 0;

  const assert = (condition, testName, detail = '') => {
    totalTests++;
    if (condition) {
      console.log(`✅ [PASS] Test ${totalTests}: ${testName}`);
      passedTests++;
    } else {
      console.error(`❌ [FAIL] Test ${totalTests}: ${testName}`);
      if (detail) console.error(`   Details: ${detail}`);
    }
  };

  try {
    const timestamp = Date.now();
    const candidateEmail = `candidate_${timestamp}@test.com`;
    const recruiterEmail = `recruiter_${timestamp}@test.com`;
    const password = 'SecretPassword123!';

    let candidateToken = '';
    let recruiterToken = '';

    // 1. Candidate Registration
    const regCandRes = await request('POST', '/api/auth/register', {
      name: 'Jane Candidate',
      email: candidateEmail,
      password: password,
      role: 'candidate',
      phone: '+1-555-0100'
    });

    assert(
      regCandRes.status === 201 &&
        regCandRes.body.token &&
        regCandRes.body.user &&
        regCandRes.body.user.role === 'candidate' &&
        !regCandRes.body.user.password,
      'Candidate Registration (POST /api/auth/register)',
      JSON.stringify(regCandRes.body)
    );
    candidateToken = regCandRes.body.token;

    // 2. Recruiter Registration
    const regRecRes = await request('POST', '/api/auth/register', {
      name: 'Bob Recruiter',
      email: recruiterEmail,
      password: password,
      role: 'recruiter',
      companyName: 'TechCorp Solutions'
    });

    assert(
      regRecRes.status === 201 &&
        regRecRes.body.token &&
        regRecRes.body.user &&
        regRecRes.body.user.role === 'recruiter' &&
        regRecRes.body.user.companyName === 'TechCorp Solutions',
      'Recruiter Registration (POST /api/auth/register)',
      JSON.stringify(regRecRes.body)
    );
    recruiterToken = regRecRes.body.token;

    // 3. Duplicate Registration Rejection
    const dupRes = await request('POST', '/api/auth/register', {
      name: 'Duplicate Jane',
      email: candidateEmail,
      password: password
    });

    assert(
      dupRes.status === 400 && dupRes.body.status === 'fail',
      'Duplicate Email Registration Rejection (400 Bad Request)',
      JSON.stringify(dupRes.body)
    );

    // 4. Candidate Login (Correct Password)
    const loginCandRes = await request('POST', '/api/auth/login', {
      email: candidateEmail,
      password: password
    });

    assert(
      loginCandRes.status === 200 &&
        loginCandRes.body.token &&
        loginCandRes.body.user &&
        loginCandRes.body.user.email === candidateEmail,
      'Candidate Login with Valid Credentials (POST /api/auth/login)',
      JSON.stringify(loginCandRes.body)
    );

    // 5. Candidate Login (Invalid Password)
    const badLoginRes = await request('POST', '/api/auth/login', {
      email: candidateEmail,
      password: 'WrongPassword456'
    });

    assert(
      badLoginRes.status === 401 && badLoginRes.body.status === 'fail',
      'Login with Wrong Password Rejection (401 Unauthorized)',
      JSON.stringify(badLoginRes.body)
    );

    // 6. Access /api/auth/me (Protected User Profile)
    const meRes = await request('GET', '/api/auth/me', null, {
      Authorization: `Bearer ${candidateToken}`
    });

    assert(
      meRes.status === 200 &&
        meRes.body.user &&
        meRes.body.user.email === candidateEmail,
      'Get Current User Profile (GET /api/auth/me)',
      JSON.stringify(meRes.body)
    );

    // 7. Candidate accesses Candidate Route (/api/candidate/dashboard) -> Expect 200
    const candAccessRes = await request(
      'GET',
      '/api/candidate/dashboard',
      null,
      {
        Authorization: `Bearer ${candidateToken}`
      }
    );

    assert(
      candAccessRes.status === 200 &&
        candAccessRes.body.status === 'success' &&
        candAccessRes.body.candidate.role === 'candidate',
      'Candidate Access to Candidate Dashboard (200 OK)',
      JSON.stringify(candAccessRes.body)
    );

    // 8. Candidate accesses Recruiter Route (/api/recruiter/dashboard) -> Expect 403 Forbidden
    const candForbiddenRes = await request(
      'GET',
      '/api/recruiter/dashboard',
      null,
      {
        Authorization: `Bearer ${candidateToken}`
      }
    );

    assert(
      candForbiddenRes.status === 403 &&
        candForbiddenRes.body.status === 'fail',
      'Candidate Blocked from Recruiter Dashboard (403 Forbidden)',
      JSON.stringify(candForbiddenRes.body)
    );

    // 9. Recruiter accesses Recruiter Route (/api/recruiter/dashboard) -> Expect 200
    const recAccessRes = await request(
      'GET',
      '/api/recruiter/dashboard',
      null,
      {
        Authorization: `Bearer ${recruiterToken}`
      }
    );

    assert(
      recAccessRes.status === 200 &&
        recAccessRes.body.status === 'success' &&
        recAccessRes.body.recruiter.role === 'recruiter',
      'Recruiter Access to Recruiter Dashboard (200 OK)',
      JSON.stringify(recAccessRes.body)
    );

    // 10. Recruiter accesses Candidate Route (/api/candidate/dashboard) -> Expect 403 Forbidden
    const recForbiddenRes = await request(
      'GET',
      '/api/candidate/dashboard',
      null,
      {
        Authorization: `Bearer ${recruiterToken}`
      }
    );

    assert(
      recForbiddenRes.status === 403 &&
        recForbiddenRes.body.status === 'fail',
      'Recruiter Blocked from Candidate Dashboard (403 Forbidden)',
      JSON.stringify(recForbiddenRes.body)
    );

    // 11. Access Protected Route with Missing Token -> Expect 401 Unauthorized
    const noTokenRes = await request('GET', '/api/candidate/dashboard');

    assert(
      noTokenRes.status === 401 && noTokenRes.body.status === 'fail',
      'Access Route Without Token (401 Unauthorized)',
      JSON.stringify(noTokenRes.body)
    );

    // 12. Access Protected Route with Invalid Token -> Expect 401 Unauthorized
    const invalidTokenRes = await request(
      'GET',
      '/api/candidate/dashboard',
      null,
      {
        Authorization: 'Bearer invalid.token.payload'
      }
    );

    assert(
      invalidTokenRes.status === 401 &&
        invalidTokenRes.body.status === 'fail',
      'Access Route With Malformed Token (401 Unauthorized)',
      JSON.stringify(invalidTokenRes.body)
    );

    console.log('\n====================================================');
    console.log(
      `Results: ${passedTests}/${totalTests} tests passed successfully!`
    );
    console.log('====================================================\n');

    server.close(() => {
      process.exit(passedTests === totalTests ? 0 : 1);
    });
  } catch (err) {
    console.error('Unexpected test error:', err);
    server.close(() => {
      process.exit(1);
    });
  }
}

runTests();
