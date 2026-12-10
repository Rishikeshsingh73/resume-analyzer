const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const app = require('./index');
const db = require('./config/db');

const TEST_PORT = 5088;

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

async function runCandidateTests() {
  console.log('====================================================');
  console.log('Step 8 — Candidate Dashboard Full-Stack Test Suite');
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
    const candidateEmail = `candidate_dash_${timestamp}@test.com`;
    const password = 'CandidateSecret123!';
    let token = '';

    // 1. Candidate Registration & Auth Token
    const regRes = await requestJson('POST', '/api/auth/register', {
      name: 'Rishi Candidate',
      email: candidateEmail,
      password: password,
      role: 'candidate',
      phone: '+91-9876543210'
    });

    token = regRes.body?.token;
    assert(
      regRes.status === 201 && token,
      'Candidate Registration and Token Retrieval',
      JSON.stringify(regRes.body)
    );

    // 2. Candidate Dashboard Initial Overview
    const dashRes = await requestJson('GET', '/api/candidate/dashboard', null, token);
    assert(
      dashRes.status === 200 &&
        dashRes.body.status === 'success' &&
        dashRes.body.candidate &&
        dashRes.body.metrics,
      'Get Candidate Dashboard Initial Overview',
      JSON.stringify(dashRes.body)
    );

    // 3. Get Profile
    const profileRes = await requestJson('GET', '/api/candidate/profile', null, token);
    assert(
      profileRes.status === 200 &&
        profileRes.body.profile.name === 'Rishi Candidate' &&
        profileRes.body.profile.email === candidateEmail,
      'Get Candidate Profile Details',
      JSON.stringify(profileRes.body)
    );

    // 4. Update Profile
    const updateRes = await requestJson(
      'PUT',
      '/api/candidate/profile',
      {
        headline: 'Senior Full Stack & AI Engineer',
        bio: 'Passionate software engineer building resilient web and AI architectures.',
        phone: '+91-9988776655',
        skills: ['React.js', 'Node.js', 'Express.js', 'TypeScript', 'MongoDB', 'Python']
      },
      token
    );
    assert(
      updateRes.status === 200 &&
        updateRes.body.profile.headline === 'Senior Full Stack & AI Engineer' &&
        updateRes.body.profile.skills.includes('TypeScript'),
      'Update Candidate Profile Details & Skills',
      JSON.stringify(updateRes.body)
    );

    // 5. Resume Upload & Text Extraction
    // Create temporary sample resume file
    const sampleResumePath = path.join(__dirname, `sample_resume_${timestamp}.txt`);
    const resumeTextContent = `
Rishi Candidate
Email: ${candidateEmail}
Phone: +91-9988776655
LinkedIn: linkedin.com/in/rishicandidate
GitHub: github.com/rishicandidate

Professional Summary:
Passionate Full Stack Developer with 4+ years of experience building modern scalable web applications, RESTful APIs, and intelligent data systems.

Work Experience:
Senior Full Stack Developer at TechSolutions (2022 - Present)
- Architected and delivered high-traffic React and Node.js microservices serving 500,000+ active users.
- Optimized MySQL and MongoDB query performance, decreasing response latency by 35%.
- Implemented automated CI/CD deployment pipelines using Docker and GitHub Actions.

Technical Skills:
JavaScript, TypeScript, React.js, Node.js, Express.js, Python, FastAPI, MongoDB, MySQL, Git, Docker, RESTful APIs

Education:
Bachelor of Science in Computer Science, 2022
`;
    fs.writeFileSync(sampleResumePath, resumeTextContent, 'utf-8');

    const uploadRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      sampleResumePath,
      'rishi_resume.txt',
      token
    );

    assert(
      uploadRes.status === 201 &&
        uploadRes.body.status === 'success' &&
        uploadRes.body.resume &&
        uploadRes.body.analysis,
      'Resume Upload, Text Extraction, and ATS Analysis',
      JSON.stringify(uploadRes.body)
    );

    // Clean up temp file
    if (fs.existsSync(sampleResumePath)) {
      fs.unlinkSync(sampleResumePath);
    }

    // 6. Get Latest Resume
    const getResumeRes = await requestJson('GET', '/api/candidate/resume', null, token);
    assert(
      getResumeRes.status === 200 &&
        getResumeRes.body.resume.fileName === 'rishi_resume.txt' &&
        getResumeRes.body.resume.skills.includes('React.js'),
      'Retrieve Active Candidate Resume & Extracted Skills',
      JSON.stringify(getResumeRes.body)
    );

    // 7. Get Resume Analysis & ATS Score Breakdown
    const analysisRes = await requestJson('GET', '/api/candidate/resume/analysis', null, token);
    assert(
      analysisRes.status === 200 &&
        analysisRes.body.analysis.atsScore > 50 &&
        Array.isArray(analysisRes.body.analysis.matchedSkills) &&
        Array.isArray(analysisRes.body.analysis.recommendations),
      'Retrieve Resume ATS Score & Recommendations',
      JSON.stringify(analysisRes.body)
    );

    // 8. Seed a real active job via a recruiter account & fetch Available Jobs with Match Scores
    const recReg = await requestJson('POST', '/api/auth/register', {
      name: 'Test Recruiter',
      email: `rec_cand_test_${timestamp}@test.com`,
      password: password,
      role: 'recruiter',
      companyName: 'RealDB Corp'
    });
    const recToken = recReg.body?.token;
    await requestJson(
      'POST',
      '/api/recruiter/jobs',
      {
        title: 'Full Stack Web Developer',
        location: 'Bengaluru, India',
        description: 'Build scalable web apps using React.js, Node.js, Express.js, Python, and Docker.',
        qualification: 'B.Tech / B.S. in Computer Science',
        experience: '2-5 years',
        skills: ['React.js', 'Node.js', 'Express.js', 'Python', 'Docker']
      },
      recToken
    );

    const recJobsRes = await requestJson('GET', '/api/candidate/jobs/recommended', null, token);
    const jobsList = recJobsRes.body?.jobs || [];
    assert(
      recJobsRes.status === 200 &&
        jobsList.length > 0 &&
        jobsList[0].matchScore >= 50,
      'Fetch Recommended Jobs Ranked by Match Percentage',
      JSON.stringify(recJobsRes.body)
    );

    const targetJob = jobsList[0];
    const targetJobId = targetJob.id;

    // 9. Apply For Job
    const applyRes = await requestJson(
      'POST',
      `/api/candidate/jobs/${targetJobId}/apply`,
      {},
      token
    );
    assert(
      applyRes.status === 201 &&
        applyRes.body.status === 'success' &&
        applyRes.body.application &&
        applyRes.body.application.status === 'pending',
      'Submit Job Application with Active Resume & Match Score',
      JSON.stringify(applyRes.body)
    );

    const createdAppId = applyRes.body.application.id;

    // 10. Duplicate Application Prevention
    const dupApplyRes = await requestJson(
      'POST',
      `/api/candidate/jobs/${targetJobId}/apply`,
      {},
      token
    );
    assert(
      dupApplyRes.status === 400 && dupApplyRes.body.status === 'fail',
      'Prevent Duplicate Job Applications for Same Job',
      JSON.stringify(dupApplyRes.body)
    );

    // 11. Get Applied Jobs List
    const appsListRes = await requestJson('GET', '/api/candidate/applications', null, token);
    assert(
      appsListRes.status === 200 &&
        appsListRes.body.applications &&
        appsListRes.body.applications.some((app) => (app.id === createdAppId || app.jobId === targetJobId)),
      'Get Applied Jobs List for Candidate',
      JSON.stringify(appsListRes.body)
    );

    // 12. Application Status Tracker
    const statusRes = await requestJson(
      'GET',
      `/api/candidate/applications/${createdAppId}/status`,
      null,
      token
    );
    assert(
      statusRes.status === 200 &&
        statusRes.body.application &&
        Array.isArray(statusRes.body.application.stages) &&
        statusRes.body.application.stages.length >= 3,
      'Application Status Tracker & Multi-Stage Timeline',
      JSON.stringify(statusRes.body)
    );

    console.log('\n====================================================');
    console.log(`Results: ${passedTests}/${totalTests} tests passed successfully!`);
    console.log('====================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 Step 8 Candidate Backend features verified successfully!\n');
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

runCandidateTests();
