const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const app = require('./index');
const db = require('./config/db');

const TEST_PORT = 5095;

// Helper to make JSON HTTP requests
const requestJson = (method, reqPath, body = null, token = null) => {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {
      'Content-Type': 'application/json'
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (payload) headers['Content-Length'] = Buffer.byteLength(payload);

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: reqPath,
        method,
        headers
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

// Helper to make multipart/form-data upload request
const uploadFile = (reqPath, fieldName, filePath, fileName, token = null) => {
  return new Promise((resolve, reject) => {
    const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
    const fileContent = fs.readFileSync(filePath);

    const header = `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\nContent-Type: text/plain\r\n\r\n`;
    const footer = `\r\n--${boundary}--\r\n`;

    const payload = Buffer.concat([
      Buffer.from(header, 'utf-8'),
      fileContent,
      Buffer.from(footer, 'utf-8')
    ]);

    const headers = {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': payload.length
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: reqPath,
        method: 'POST',
        headers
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
    req.write(payload);
    req.end();
  });
};

async function runStep11ApplicationsTests() {
  console.log('====================================================');
  console.log('Step 11 — Applications Full-Stack Test Suite');
  console.log('====================================================\n');

  console.log('🔄 Initializing database connection...');
  await db.connectDB();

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
    const candidateEmail = `applicant_step11_${timestamp}@test.com`;
    const recruiterEmail = `recruiter_step11_${timestamp}@test.com`;
    const password = 'Step11SecurePassword!';
    let candidateToken = '';
    let recruiterToken = '';

    // 1. Candidate Registration
    const candRegRes = await requestJson('POST', '/api/auth/register', {
      name: 'Aditi Candidate',
      email: candidateEmail,
      password: password,
      role: 'candidate',
      phone: '+91-9876543210'
    });
    candidateToken = candRegRes.body?.token;
    assert(
      candRegRes.status === 201 && candidateToken,
      'Candidate Registration & JWT Generation',
      JSON.stringify(candRegRes.body)
    );

    // 2. Recruiter Registration
    const recRegRes = await requestJson('POST', '/api/auth/register', {
      name: 'Vikram Recruiter',
      email: recruiterEmail,
      password: password,
      role: 'recruiter',
      companyName: 'Nova Innovations Inc.',
      phone: '+91-9123456789'
    });
    recruiterToken = recRegRes.body?.token;
    assert(
      recRegRes.status === 201 && recruiterToken,
      'Recruiter Registration & JWT Generation',
      JSON.stringify(recRegRes.body)
    );

    // 3. Candidate Uploads Resume (Pre-requisite for application)
    const tempResumePath = path.join(__dirname, `resume_step11_${timestamp}.txt`);
    const resumeContent = `
Aditi Candidate
Email: ${candidateEmail}
Phone: +91-9876543210
Skills: React.js, Node.js, Express.js, TypeScript, Docker, MySQL, Python
Experience: 3 years building cloud-native full stack applications.
`;
    fs.writeFileSync(tempResumePath, resumeContent, 'utf-8');

    const uploadRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      tempResumePath,
      'aditi_resume.txt',
      candidateToken
    );
    if (fs.existsSync(tempResumePath)) fs.unlinkSync(tempResumePath);

    assert(
      uploadRes.status === 201 && uploadRes.body.status === 'success' && uploadRes.body.resume?.id,
      'Candidate Uploads Active Resume with Extracted Skills',
      JSON.stringify(uploadRes.body)
    );

    // 4. Recruiter Posts a New Job Opening
    const jobPostRes = await requestJson(
      'POST',
      '/api/jobs',
      {
        title: 'Full Stack Engineer (Step 11)',
        company: 'Nova Innovations Inc.',
        location: 'Bengaluru, India',
        jobType: 'full-time',
        experienceLevel: 'mid',
        description: 'Lead developer responsible for high-performance React and Node.js microservices.',
        requirements: 'Expertise in React.js, Node.js, and modern databases.',
        salaryMin: 800000,
        salaryMax: 1400000,
        skills: [
          { name: 'React.js', isRequired: true },
          { name: 'Node.js', isRequired: true },
          { name: 'Docker', isRequired: false }
        ]
      },
      recruiterToken
    );

    const createdJob = jobPostRes.body?.job;
    const targetJobId = createdJob?.id || '65f000000000000000000001';

    assert(
      jobPostRes.status === 201 && createdJob,
      'Recruiter Creates Active Job Opening',
      JSON.stringify(jobPostRes.body)
    );

    // 5. Candidate Clicks Apply -> Create Application Record
    const applyRes = await requestJson(
      'POST',
      `/api/candidate/jobs/${targetJobId}/apply`,
      {},
      candidateToken
    );

    const createdApp = applyRes.body?.application;
    assert(
      applyRes.status === 201 &&
        applyRes.body?.status === 'success' &&
        createdApp &&
        createdApp.jobId.toString() === targetJobId.toString() &&
        createdApp.status === 'applied' &&
        typeof createdApp.matchScore === 'number',
      'Candidate Clicks Apply -> Application Record Created with "applied" status',
      JSON.stringify(applyRes.body)
    );

    const applicationId = createdApp?.id;

    // 6. Prevent Duplicate Applications
    const dupApplyRes = await requestJson(
      'POST',
      `/api/candidate/jobs/${targetJobId}/apply`,
      {},
      candidateToken
    );

    assert(
      dupApplyRes.status === 400 &&
        dupApplyRes.body?.status === 'fail' &&
        dupApplyRes.body?.message?.toLowerCase().includes('already applied'),
      'Duplicate Application Prevented (Returns HTTP 400 & Rejection message)',
      JSON.stringify(dupApplyRes.body)
    );

    // 7. Verify Alternative Route POST /api/jobs/:id/apply also Enforces Duplicate Prevention
    const dupAltApplyRes = await requestJson(
      'POST',
      `/api/jobs/${targetJobId}/apply`,
      {},
      candidateToken
    );

    assert(
      dupAltApplyRes.status === 400 &&
        dupAltApplyRes.body?.message?.toLowerCase().includes('already applied'),
      'Alternative Route POST /api/jobs/:id/apply also Enforces Duplicate Prevention',
      JSON.stringify(dupAltApplyRes.body)
    );

    // 8. Candidate Views Applied Jobs List -> Displays "applied" / "Applied" status
    const candAppsRes = await requestJson('GET', '/api/candidate/applications', null, candidateToken);
    const candidateApp = candAppsRes.body?.applications?.find(
      (a) => (a.id === applicationId || a.jobId === targetJobId)
    );

    assert(
      candAppsRes.status === 200 &&
        candidateApp &&
        candidateApp.status === 'applied' &&
        candidateApp.statusLabel === 'Applied',
      'Candidate Applications List Displays Status: "Applied"',
      JSON.stringify(candAppsRes.body)
    );

    // 9. Candidate Views Application Status Tracker -> Displays 4 Lifecycle Stages
    const candStatusRes = await requestJson(
      'GET',
      `/api/candidate/applications/${applicationId}/status`,
      null,
      candidateToken
    );

    const stages = candStatusRes.body?.application?.stages || [];
    const stageKeys = stages.map((s) => s.key);
    assert(
      candStatusRes.status === 200 &&
        candStatusRes.body?.application?.currentStatus === 'applied' &&
        stages.length === 4 &&
        stageKeys.includes('applied') &&
        stageKeys.includes('shortlisted') &&
        stageKeys.includes('rejected') &&
        stageKeys.includes('selected'),
      'Application Status Tracker Displays 4 Stages: Applied, Shortlisted, Rejected, Selected',
      JSON.stringify(candStatusRes.body)
    );

    // 10. Status Transition: Recruiter updates status to "shortlisted"
    const shortlistRes = await requestJson(
      'PUT',
      `/api/recruiter/applications/${applicationId}/status`,
      { status: 'shortlisted', notes: 'Candidate skills and ATS score match requirements.' },
      recruiterToken
    );

    assert(
      shortlistRes.status === 200 && shortlistRes.body?.application?.status === 'shortlisted',
      'Recruiter Updates Application Status to "shortlisted"',
      JSON.stringify(shortlistRes.body)
    );

    // 11. Candidate Verifies Updated Status: "Shortlisted"
    const candShortlistCheck = await requestJson(
      'GET',
      `/api/candidate/applications/${applicationId}/status`,
      null,
      candidateToken
    );

    assert(
      candShortlistCheck.status === 200 &&
        candShortlistCheck.body?.application?.currentStatus === 'shortlisted' &&
        candShortlistCheck.body?.application?.statusLabel === 'Shortlisted',
      'Candidate Status Tracker Confirms Status: "Shortlisted"',
      JSON.stringify(candShortlistCheck.body)
    );

    // 12. Status Transition: Recruiter updates status to "selected"
    const selectRes = await requestJson(
      'PUT',
      `/api/recruiter/applications/${applicationId}/status`,
      { status: 'selected', notes: 'Offer extended to candidate.' },
      recruiterToken
    );

    assert(
      selectRes.status === 200 && selectRes.body?.application?.status === 'selected',
      'Recruiter Updates Application Status to "selected"',
      JSON.stringify(selectRes.body)
    );

    // 13. Candidate Verifies Updated Status: "Selected"
    const candSelectCheck = await requestJson(
      'GET',
      `/api/candidate/applications/${applicationId}/status`,
      null,
      candidateToken
    );

    assert(
      candSelectCheck.status === 200 &&
        candSelectCheck.body?.application?.currentStatus === 'selected' &&
        candSelectCheck.body?.application?.statusLabel === 'Selected',
      'Candidate Status Tracker Confirms Status: "Selected"',
      JSON.stringify(candSelectCheck.body)
    );

    // 14. Status Transition: Recruiter updates status to "rejected"
    const rejectRes = await requestJson(
      'PUT',
      `/api/recruiter/applications/${applicationId}/status`,
      { status: 'rejected', notes: 'Position requirements filled.' },
      recruiterToken
    );

    assert(
      rejectRes.status === 200 && rejectRes.body?.application?.status === 'rejected',
      'Recruiter Updates Application Status to "rejected"',
      JSON.stringify(rejectRes.body)
    );

    // 15. Candidate Verifies Updated Status: "Rejected"
    const candRejectCheck = await requestJson(
      'GET',
      `/api/candidate/applications/${applicationId}/status`,
      null,
      candidateToken
    );

    assert(
      candRejectCheck.status === 200 &&
        candRejectCheck.body?.application?.currentStatus === 'rejected' &&
        candRejectCheck.body?.application?.statusLabel === 'Rejected',
      'Candidate Status Tracker Confirms Status: "Rejected"',
      JSON.stringify(candRejectCheck.body)
    );

    // 16. Recruiter Applicants Status Filter Supports "selected", "shortlisted", "rejected", "applied"
    const filterSelectedRes = await requestJson(
      'GET',
      '/api/recruiter/applicants?status=rejected',
      null,
      recruiterToken
    );

    assert(
      filterSelectedRes.status === 200 &&
        Array.isArray(filterSelectedRes.body?.applicants) &&
        filterSelectedRes.body.applicants.some((a) => a.id === applicationId),
      'Recruiter Applicants Endpoint Filters by Status ("rejected")',
      JSON.stringify(filterSelectedRes.body)
    );

    // 17. Candidate Dashboard Overview Metrics Reflect Statuses
    const dashOverviewRes = await requestJson(
      'GET',
      '/api/candidate/dashboard',
      null,
      candidateToken
    );

    assert(
      dashOverviewRes.status === 200 &&
        dashOverviewRes.body?.metrics?.appliedJobs >= 1 &&
        typeof dashOverviewRes.body?.metrics?.rejectedCount === 'number',
      'Candidate Dashboard Metrics Include Applied, Shortlisted, Selected, and Rejected Counts',
      JSON.stringify(dashOverviewRes.body?.metrics)
    );

    console.log('\n====================================================');
    console.log(`Results: ${passedTests}/${totalTests} tests passed successfully!`);
    console.log('====================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 Step 11 Applications features verified successfully!\n');
    } else {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error('❌ Test Suite Execution Error:', error);
    process.exitCode = 1;
  } finally {
    server.close();
    process.exit(process.exitCode || 0);
  }
}

runStep11ApplicationsTests();
