const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const app = require('./index');
const db = require('./config/db');

const TEST_PORT = 5089;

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

async function runRecruiterTests() {
  console.log('====================================================');
  console.log('Step 9 — Recruiter Dashboard Full-Stack Test Suite');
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
    const recruiterEmail = `recruiter_${timestamp}@techcorp.com`;
    const candidateEmail = `applicant_${timestamp}@test.com`;
    const password = 'Password123!';
    let recruiterToken = '';
    let candidateToken = '';

    // 1. Recruiter Registration
    const recRegRes = await requestJson('POST', '/api/auth/register', {
      name: 'Sarah Connor',
      email: recruiterEmail,
      password: password,
      role: 'recruiter',
      companyName: 'Cyberdyne Systems',
      phone: '+1-555-0199'
    });

    recruiterToken = recRegRes.body?.token;
    assert(
      recRegRes.status === 201 && recruiterToken && recRegRes.body?.user?.role === 'recruiter',
      'Recruiter Registration and JWT Token Retrieval',
      JSON.stringify(recRegRes.body)
    );

    // 2. Candidate Registration for RBAC Verification
    const candRegRes = await requestJson('POST', '/api/auth/register', {
      name: 'John Connor',
      email: candidateEmail,
      password: password,
      role: 'candidate',
      phone: '+1-555-0123'
    });

    candidateToken = candRegRes.body?.token;
    assert(
      candRegRes.status === 201 && candidateToken,
      'Candidate Registration for RBAC Verification',
      JSON.stringify(candRegRes.body)
    );

    // 3. RBAC Enforcement (Candidate blocked from Recruiter Dashboard)
    const rbacRes = await requestJson('GET', '/api/recruiter/dashboard', null, candidateToken);
    assert(
      rbacRes.status === 403,
      'RBAC: Candidate Access Forbidden on Recruiter Routes (403)',
      JSON.stringify(rbacRes.body)
    );

    // 4. Recruiter Dashboard Overview
    const dashRes = await requestJson('GET', '/api/recruiter/dashboard', null, recruiterToken);
    assert(
      dashRes.status === 200 &&
        dashRes.body.status === 'success' &&
        dashRes.body.recruiter &&
        dashRes.body.metrics,
      'Get Recruiter Dashboard Overview & Metrics',
      JSON.stringify(dashRes.body)
    );

    // 5. Get Company Profile
    const profileRes = await requestJson('GET', '/api/recruiter/profile', null, recruiterToken);
    assert(
      profileRes.status === 200 &&
        profileRes.body.status === 'success' &&
        profileRes.body.profile.companyName === 'Cyberdyne Systems',
      'Retrieve Recruiter & Company Profile',
      JSON.stringify(profileRes.body)
    );

    // 6. Update Company Profile
    const updateProfileRes = await requestJson(
      'PUT',
      '/api/recruiter/profile',
      {
        companyName: 'Cyberdyne AI Innovations',
        companyWebsite: 'https://cyberdyne-ai.example.com',
        industry: 'Artificial Intelligence & Robotics',
        companySize: '250-500 employees',
        location: 'San Francisco, CA',
        bio: 'Pioneering cutting-edge autonomous AI systems and software architectures.'
      },
      recruiterToken
    );

    assert(
      updateProfileRes.status === 200 &&
        updateProfileRes.body.profile.companyName === 'Cyberdyne AI Innovations' &&
        updateProfileRes.body.profile.industry === 'Artificial Intelligence & Robotics',
      'Update Company Profile Details & Employer Branding',
      JSON.stringify(updateProfileRes.body)
    );

    // 7. Create Job Posting
    const createJobRes = await requestJson(
      'POST',
      '/api/recruiter/jobs',
      {
        title: 'Senior Cloud AI Architect',
        company: 'Cyberdyne AI Innovations',
        location: 'San Francisco, CA (Hybrid)',
        jobType: 'full-time',
        experienceLevel: 'senior',
        description:
          'Seeking a Senior Cloud AI Architect to build scalable distributed AI microservices.',
        requirements:
          'Deep expertise in Python, Node.js, React, Docker, and Cloud Native Architectures.',
        salaryMin: 140000,
        salaryMax: 190000,
        status: 'active',
        skills: [
          { name: 'Python', isRequired: true, importanceWeight: 1.0 },
          { name: 'Node.js', isRequired: true, importanceWeight: 1.0 },
          { name: 'React.js', isRequired: true, importanceWeight: 0.8 },
          { name: 'Docker', isRequired: true, importanceWeight: 0.9 },
          { name: 'AWS', isRequired: false, importanceWeight: 0.7 }
        ]
      },
      recruiterToken
    );

    const createdJob = createJobRes.body?.job;
    const createdJobId = createdJob?.id || createdJob?._id;
    assert(
      createJobRes.status === 201 &&
        createdJob &&
        createdJob.title === 'Senior Cloud AI Architect' &&
        createdJobId,
      'Create New Job Posting with Skills & Requirements',
      JSON.stringify(createJobRes.body)
    );

    // 8. Get Recruiter Jobs List
    const jobsListRes = await requestJson('GET', '/api/recruiter/jobs', null, recruiterToken);
    assert(
      jobsListRes.status === 200 &&
        Array.isArray(jobsListRes.body.jobs) &&
        jobsListRes.body.jobs.some((j) => j.id === createdJobId),
      'Retrieve Recruiter Jobs List Containing Newly Created Job',
      JSON.stringify(jobsListRes.body)
    );

    // 9. Update Job Details
    const updateJobRes = await requestJson(
      'PUT',
      `/api/recruiter/jobs/${createdJobId}`,
      {
        salaryMax: 210000,
        location: 'Remote (US & Global)'
      },
      recruiterToken
    );

    assert(
      updateJobRes.status === 200 &&
        updateJobRes.body.job.salaryMax === 210000 &&
        updateJobRes.body.job.location.includes('Remote'),
      'Update Existing Job Details',
      JSON.stringify(updateJobRes.body)
    );

    // 10. Candidate Uploads Resume & Applies to this Job
    const tempResumePath = path.join(__dirname, `recruiter_test_resume_${timestamp}.txt`);
    const resumeContent = `
John Connor
Email: ${candidateEmail}
Phone: +1-555-0123

Summary:
Senior Cloud and Full Stack Developer with 5+ years building distributed Python and Node.js microservices.

Skills:
Python, Node.js, Express.js, React.js, Docker, Kubernetes, AWS, MySQL, Git

Experience:
Lead Software Engineer at TechWorld (2021-Present)
- Architected Dockerized microservices serving 1M+ requests daily with Python and Node.js.
- Deployed scalable React web apps and AWS infrastructure.
`;
    fs.writeFileSync(tempResumePath, resumeContent, 'utf-8');

    // Upload resume as candidate
    const uploadRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      tempResumePath,
      'john_connor_resume.txt',
      candidateToken
    );

    // Clean up temporary resume file
    if (fs.existsSync(tempResumePath)) {
      fs.unlinkSync(tempResumePath);
    }

    assert(
      uploadRes.status === 201 && uploadRes.body.resume,
      'Candidate Uploads Resume for Job Application',
      JSON.stringify(uploadRes.body)
    );

    // Candidate applies for the newly created job
    const applyRes = await requestJson(
      'POST',
      `/api/candidate/jobs/${createdJobId}/apply`,
      {},
      candidateToken
    );

    const applicationId = applyRes.body?.application?.id || applyRes.body?.application?._id;
    assert(
      applyRes.status === 201 && applicationId,
      'Candidate Submits Application for Recruiter Job',
      JSON.stringify(applyRes.body)
    );

    // 11. Recruiter Views Applicants and AI Match Score
    const applicantsRes = await requestJson(
      'GET',
      `/api/recruiter/jobs/${createdJobId}/applicants`,
      null,
      recruiterToken
    );

    const candidateApp = (applicantsRes.body?.applicants || []).find(
      (a) => a.id === applicationId || a.applicationId === applicationId || a.candidateEmail === candidateEmail
    );

    assert(
      applicantsRes.status === 200 &&
        candidateApp &&
        candidateApp.matchScore >= 70 &&
        Array.isArray(candidateApp.matchedSkills) &&
        candidateApp.matchedSkills.includes('Python'),
      'Recruiter Views Applicants with AI Match Score & Matched Skills',
      JSON.stringify(applicantsRes.body)
    );

    // 12. Shortlist Candidate
    const shortlistRes = await requestJson(
      'PUT',
      `/api/recruiter/applications/${applicationId}/status`,
      {
        status: 'shortlisted',
        notes: 'Top candidate with strong Python, Node, and Docker expertise. Schedule technical interview.'
      },
      recruiterToken
    );

    assert(
      shortlistRes.status === 200 &&
        shortlistRes.body.application.status === 'shortlisted' &&
        shortlistRes.body.application.recruiterNotes.includes('Top candidate'),
      'Recruiter Shortlists Candidate with Feedback Notes',
      JSON.stringify(shortlistRes.body)
    );

    // 13. Candidate Checks Status and Confirms Shortlisted
    const candStatusRes = await requestJson(
      'GET',
      `/api/candidate/applications/${applicationId}/status`,
      null,
      candidateToken
    );

    assert(
      candStatusRes.status === 200 &&
        candStatusRes.body.application.currentStatus === 'shortlisted',
      'Candidate Portal Reflects Recruiter Shortlisted Decision',
      JSON.stringify(candStatusRes.body)
    );

    // 14. Reject Candidate
    const rejectRes = await requestJson(
      'PUT',
      `/api/recruiter/applications/${applicationId}/status`,
      {
        status: 'rejected',
        notes: 'Position closed or candidate withdrew.'
      },
      recruiterToken
    );

    assert(
      rejectRes.status === 200 &&
        rejectRes.body.application.status === 'rejected' &&
        rejectRes.body.application.recruiterNotes.includes('Position closed'),
      'Recruiter Rejects Candidate with Recruiter Feedback',
      JSON.stringify(rejectRes.body)
    );

    // 15. Delete Job Posting
    const deleteJobRes = await requestJson(
      'DELETE',
      `/api/recruiter/jobs/${createdJobId}`,
      null,
      recruiterToken
    );

    assert(
      deleteJobRes.status === 200 && deleteJobRes.body.status === 'success',
      'Recruiter Deletes Job Posting and Associated Applications',
      JSON.stringify(deleteJobRes.body)
    );

    console.log('\n====================================================');
    console.log(`Results: ${passedTests}/${totalTests} tests passed successfully!`);
    console.log('====================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 Step 9 Recruiter Backend features verified successfully!\n');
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

runRecruiterTests();
