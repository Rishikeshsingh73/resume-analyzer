const http = require('http');
require('dotenv').config();
process.env.OTP_RESEND_COOLDOWN_SECONDS = '0';

const app = require('./index');
const db = require('./config/db');
const emailService = require('./services/emailService');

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
  console.log('Authentication, Gmail OTP Verification & RBAC Tests');
  console.log('====================================================\n');

  // Capture outgoing OTP emails via mock Nodemailer transporter
  const sentEmails = [];
  emailService.setTransporterForTesting({
    sendMail: async (mailOptions) => {
      const otpMatch = String(mailOptions.text || '').match(/\b(\d{6})\b/);
      sentEmails.push({
        to: mailOptions.to,
        subject: mailOptions.subject,
        otp: otpMatch ? otpMatch[1] : null
      });
      return { messageId: `test-msg-${Date.now()}` };
    }
  });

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
    const candidateEmail = `candidate_${timestamp}@gmail.com`;
    const recruiterEmail = `recruiter_${timestamp}@gmail.com`;
    const password = 'SecretPassword123!';

    let candidateToken = '';
    let recruiterToken = '';

    // 1. Direct /api/auth/register without OTP must be rejected
    const directRegRes = await request('POST', '/api/auth/register', {
      name: 'Bypass User',
      email: candidateEmail,
      password,
      role: 'candidate'
    });

    assert(
      directRegRes.status === 400 && directRegRes.body.code === 'OTP_REQUIRED',
      'Direct registration without OTP is rejected (400 OTP_REQUIRED)',
      JSON.stringify(directRegRes.body)
    );

    // 2. Candidate Send OTP
    const sendCandOtpRes = await request('POST', '/api/auth/register/send-otp', {
      name: 'Jane Candidate',
      email: candidateEmail,
      password,
      role: 'candidate',
      phone: '+1-555-0100'
    });
    const candSent = sentEmails.find((m) => m.to === candidateEmail);

    assert(
      sendCandOtpRes.status === 200 && Boolean(candSent && candSent.otp),
      'Candidate Send OTP dispatches 6-digit OTP email (POST /api/auth/register/send-otp)',
      JSON.stringify(sendCandOtpRes.body)
    );

    // 3. Account must NOT exist before OTP verification
    const prematureLogin = await request('POST', '/api/auth/login', {
      email: candidateEmail,
      password
    });

    assert(
      prematureLogin.status === 401,
      'Candidate account is NOT created before OTP verification (login returns 401)',
      JSON.stringify(prematureLogin.body)
    );

    // 4. Wrong OTP rejected
    const wrongOtp = candSent.otp === '000000' ? '111111' : '000000';
    const badOtpRes = await request('POST', '/api/auth/register/verify-otp', {
      email: candidateEmail,
      otp: wrongOtp
    });

    assert(
      badOtpRes.status === 400 && badOtpRes.body.code === 'INVALID_OTP',
      'Incorrect OTP rejected with 400 INVALID_OTP',
      JSON.stringify(badOtpRes.body)
    );

    // 5. Candidate Verify OTP -> Account Created
    const verifyCandRes = await request('POST', '/api/auth/register/verify-otp', {
      email: candidateEmail,
      otp: candSent.otp
    });

    assert(
      verifyCandRes.status === 201 &&
        verifyCandRes.body.token &&
        verifyCandRes.body.user &&
        verifyCandRes.body.user.role === 'candidate' &&
        verifyCandRes.body.user.emailVerified === true &&
        !verifyCandRes.body.user.password,
      'Candidate OTP Verification creates account & returns JWT (POST /api/auth/register/verify-otp)',
      JSON.stringify(verifyCandRes.body)
    );
    candidateToken = verifyCandRes.body.token;

    // 6. Recruiter Send OTP + Resend OTP + Verify OTP
    const sendRecOtpRes = await request('POST', '/api/auth/register/send-otp', {
      name: 'Bob Recruiter',
      email: recruiterEmail,
      password,
      role: 'recruiter',
      companyName: 'TechCorp Solutions'
    });

    const resendRecOtpRes = await request('POST', '/api/auth/register/resend-otp', {
      email: recruiterEmail
    });
    const recSentList = sentEmails.filter((m) => m.to === recruiterEmail);
    const latestRecOtp = recSentList[recSentList.length - 1]?.otp;

    const verifyRecRes = await request('POST', '/api/auth/register/verify-otp', {
      email: recruiterEmail,
      otp: latestRecOtp
    });

    assert(
      sendRecOtpRes.status === 200 &&
        resendRecOtpRes.status === 200 &&
        verifyRecRes.status === 201 &&
        verifyRecRes.body.token &&
        verifyRecRes.body.user &&
        verifyRecRes.body.user.role === 'recruiter' &&
        verifyRecRes.body.user.companyName === 'TechCorp Solutions' &&
        verifyRecRes.body.user.emailVerified === true,
      'Recruiter Send, Resend & Verify OTP creates Recruiter + Company (201)',
      JSON.stringify(verifyRecRes.body)
    );
    recruiterToken = verifyRecRes.body.token;

    // 7. Duplicate Registration Rejection on send-otp
    const dupRes = await request('POST', '/api/auth/register/send-otp', {
      name: 'Duplicate Jane',
      email: candidateEmail,
      password
    });

    assert(
      dupRes.status === 400 && dupRes.body.status === 'fail',
      'Duplicate Email Registration Rejection on send-otp (400 Bad Request)',
      JSON.stringify(dupRes.body)
    );

    // 8. Candidate Login (Correct Password)
    const loginCandRes = await request('POST', '/api/auth/login', {
      email: candidateEmail,
      password
    });

    assert(
      loginCandRes.status === 200 &&
        loginCandRes.body.token &&
        loginCandRes.body.user &&
        loginCandRes.body.user.email === candidateEmail,
      'Candidate Login with Valid Credentials (POST /api/auth/login)',
      JSON.stringify(loginCandRes.body)
    );

    // 9. Candidate Login (Invalid Password)
    const badLoginRes = await request('POST', '/api/auth/login', {
      email: candidateEmail,
      password: 'WrongPassword456'
    });

    assert(
      badLoginRes.status === 401 && badLoginRes.body.status === 'fail',
      'Login with Wrong Password Rejection (401 Unauthorized)',
      JSON.stringify(badLoginRes.body)
    );

    // 10. Access /api/auth/me (Protected User Profile)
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

    // 11. Candidate accesses Candidate Route (/api/candidate/dashboard) -> Expect 200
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

    // 12. Candidate accesses Recruiter Route (/api/recruiter/dashboard) -> Expect 403 Forbidden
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

    // 13. Recruiter accesses Recruiter Route (/api/recruiter/dashboard) -> Expect 200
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

    // 14. Recruiter accesses Candidate Route (/api/candidate/dashboard) -> Expect 403 Forbidden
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

    // 15. Access Protected Route with Missing Token -> Expect 401 Unauthorized
    const noTokenRes = await request('GET', '/api/candidate/dashboard');

    assert(
      noTokenRes.status === 401 && noTokenRes.body.status === 'fail',
      'Access Route Without Token (401 Unauthorized)',
      JSON.stringify(noTokenRes.body)
    );

    // 16. Access Protected Route with Invalid Token -> Expect 401 Unauthorized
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

    // 17. Provider Selection: Development prefers Gmail SMTP, Production prefers Brevo HTTP API
    emailService.setTransporterForTesting(null);
    const origNodeEnv = process.env.NODE_ENV;
    const origBrevoKey = process.env.BREVO_API_KEY;
    const origBrevoSender = process.env.BREVO_SENDER_EMAIL;
    const origFetch = global.fetch;

    try {
      process.env.BREVO_API_KEY = 'xkeysib-test-secret-key-do-not-expose';
      process.env.BREVO_SENDER_EMAIL = 'verified@gmail.com';

      process.env.NODE_ENV = 'development';
      const devStatus = emailService.getEmailProviderStatus();

      process.env.NODE_ENV = 'production';
      const prodStatus = emailService.getEmailProviderStatus();

      assert(
        prodStatus.configured &&
          prodStatus.provider === 'brevo-https' &&
          (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD || devStatus.provider === 'gmail-smtp'),
        'Email provider selects Brevo HTTP API in production and Gmail SMTP in local dev',
        JSON.stringify({ devStatus, prodStatus })
      );

      // 18. Production Brevo HTTP API dispatches both Candidate and Recruiter OTP emails
      const brevoCalls = [];
      global.fetch = async (url, opts) => {
        brevoCalls.push({ url, headers: opts.headers, body: JSON.parse(opts.body) });
        return {
          ok: true,
          status: 201,
          json: async () => ({ messageId: '<brevo-test-id@smtp-relay.mailin.fr>' })
        };
      };

      const brevoCandRes = await emailService.sendRegistrationOtpEmail({
        to: 'cand_prod@gmail.com',
        name: 'Prod Candidate',
        role: 'candidate',
        otp: '123456'
      });
      const brevoRecRes = await emailService.sendRegistrationOtpEmail({
        to: 'rec_prod@gmail.com',
        name: 'Prod Recruiter',
        role: 'recruiter',
        otp: '654321'
      });

      assert(
        brevoCandRes.provider === 'brevo-https' &&
          brevoRecRes.provider === 'brevo-https' &&
          brevoCalls.length === 2 &&
          brevoCalls[0].url === 'https://api.brevo.com/v3/smtp/email' &&
          brevoCalls[0].headers['api-key'] === 'xkeysib-test-secret-key-do-not-expose' &&
          brevoCalls[0].body.sender.email === 'verified@gmail.com' &&
          brevoCalls[0].body.textContent.includes('123456') &&
          brevoCalls[1].body.textContent.includes('654321'),
        'Production Brevo HTTP API sends both Candidate & Recruiter OTP emails over HTTPS',
        JSON.stringify({ brevoCandRes, brevoRecRes })
      );

      // 19. Brevo 401 error never exposes BREVO_API_KEY
      global.fetch = async () => ({
        ok: false,
        status: 401,
        json: async () => ({ code: 'unauthorized', message: 'Key not found' })
      });

      let caughtErr = null;
      try {
        await emailService.sendRegistrationOtpEmail({
          to: 'fail@gmail.com',
          name: 'Fail User',
          role: 'candidate',
          otp: '999999'
        });
      } catch (e) {
        caughtErr = e;
      }

      assert(
        Boolean(caughtErr) &&
          caughtErr.code === 'EMAIL_AUTH_FAILED' &&
          !caughtErr.message.includes('xkeysib-test-secret-key-do-not-expose'),
        'Brevo auth error returns safe message without exposing API key',
        caughtErr ? caughtErr.message : 'No error thrown'
      );
    } finally {
      global.fetch = origFetch;
      if (origNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = origNodeEnv;
      if (origBrevoKey === undefined) delete process.env.BREVO_API_KEY;
      else process.env.BREVO_API_KEY = origBrevoKey;
      if (origBrevoSender === undefined) delete process.env.BREVO_SENDER_EMAIL;
      else process.env.BREVO_SENDER_EMAIL = origBrevoSender;
    }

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
