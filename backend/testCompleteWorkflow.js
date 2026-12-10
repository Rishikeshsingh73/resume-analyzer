const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const app = require('./index');
const db = require('./config/db');
const localStore = require('./utils/localStore');

const TEST_PORT = 5098;

const requestRaw = (port, method, reqPath, body = null, token = null, headersExtra = {}) => {
  return new Promise((resolve, reject) => {
    const payload = body !== null && !Buffer.isBuffer(body) ? JSON.stringify(body) : body;
    const headers = { ...headersExtra };
    if (!headers['Content-Type'] && payload !== null && !Buffer.isBuffer(payload)) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (payload !== null) headers['Content-Length'] = Buffer.byteLength(payload);

    const req = http.request(
      { hostname: '127.0.0.1', port, path: reqPath, method, headers },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const text = buf.toString('utf-8');
          let parsed = text;
          try {
            parsed = text ? JSON.parse(text) : {};
          } catch (e) {}
          resolve({ status: res.statusCode, headers: res.headers, body: parsed, buffer: buf });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
};

const uploadMultipart = (port, method, reqPath, fieldName, fileBuffer, fileName, mimeType, token = null) => {
  const boundary = '----WorkflowTestBoundary' + Math.random().toString(36).slice(2);
  const parts = [
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
      'utf-8'
    ),
    fileBuffer,
    Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8')
  ];
  const payload = Buffer.concat(parts);
  return requestRaw(port, method, reqPath, payload, token, {
    'Content-Type': `multipart/form-data; boundary=${boundary}`
  });
};

async function runCompleteWorkflowTest() {
  console.log('\n==============================================================');
  console.log('Complete End-to-End Workflow & Security Verification Suite');
  console.log('==============================================================\n');

  const hadDbFile = fs.existsSync(localStore.DB_FILE);
  const originalDbBackup = hadDbFile ? fs.readFileSync(localStore.DB_FILE, 'utf-8') : null;

  if (!db.mongoose || db.mongoose.connection.readyState !== 1) {
    await db.connectDB();
  }
  const mongoLive = db.mongoose?.connection?.readyState === 1;
  if (!mongoLive) {
    // Start with a clean database.json for deterministic no-dummy-data verification
    localStore.writeState({
      users: [],
      companies: [],
      jobs: [],
      resumes: [],
      analyses: [],
      applications: []
    });
  }

  const server = app.listen(TEST_PORT);
  await new Promise((r) => setTimeout(r, 300));

  let passed = 0;
  let total = 0;
  const createdFiles = [];

  const assert = (cond, name, detail = '') => {
    total++;
    if (cond) {
      passed++;
      console.log(`✅ [PASS] Test ${total}: ${name}`);
    } else {
      console.error(`❌ [FAIL] Test ${total}: ${name}`);
      if (detail) console.error(`   Details: ${detail}`);
    }
  };

  try {
    const ts = Date.now();
    const password = 'SecurePassword123!';

    // 1. Verify NO hardcoded companies or dummy jobs exist initially
    const initialJobs = await requestRaw(TEST_PORT, 'GET', '/api/jobs');
    assert(
      initialJobs.status === 200 && Array.isArray(initialJobs.body.jobs) && (mongoLive || initialJobs.body.jobs.length === 0),
      'No hardcoded dummy companies or jobs exist in clean database',
      JSON.stringify(initialJobs.body)
    );

    // 2. Register Recruiter 1, Recruiter 2, Candidate 1, Candidate 2
    const rec1Reg = await requestRaw(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Elena Vance',
      email: `elena_${ts}@orbitai.test`,
      password,
      role: 'recruiter',
      companyName: 'OrbitAI Labs'
    });
    const rec1Token = rec1Reg.body?.token;

    const rec2Reg = await requestRaw(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Marcus Sterling',
      email: `marcus_${ts}@nexacloud.test`,
      password,
      role: 'recruiter',
      companyName: 'NexaCloud Corp'
    });
    const rec2Token = rec2Reg.body?.token;

    const cand1Reg = await requestRaw(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Priya Nair',
      email: `priya_${ts}@candidate.test`,
      password,
      role: 'candidate'
    });
    const cand1Token = cand1Reg.body?.token;

    const cand2Reg = await requestRaw(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Rohan Verma',
      email: `rohan_${ts}@candidate.test`,
      password,
      role: 'candidate'
    });
    const cand2Token = cand2Reg.body?.token;

    assert(
      rec1Token && rec2Token && cand1Token && cand2Token,
      'Recruiter and Candidate accounts registered with JWT tokens'
    );

    // 3. Recruiter 1 uploads company logo and updates company name & description
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
    const logoRes = await uploadMultipart(
      TEST_PORT,
      'POST',
      '/api/recruiter/company/logo',
      'logo',
      tinyPng,
      'orbit_logo.png',
      'image/png',
      rec1Token
    );
    const logoUrl = logoRes.body?.logoUrl;
    if (logoUrl) {
      createdFiles.push(path.join(__dirname, logoUrl.replace(/^\/+/, '')));
    }
    assert(
      logoRes.status === 200 && logoUrl && logoUrl.startsWith('/uploads/logos/'),
      'Recruiter uploads company logo image',
      JSON.stringify(logoRes.body)
    );

    const staticLogoFetch = await requestRaw(TEST_PORT, 'GET', logoUrl);
    assert(staticLogoFetch.status === 200, 'Uploaded company logo is retrievable for job cards');

    const compUpdate = await requestRaw(
      TEST_PORT,
      'PUT',
      '/api/recruiter/profile',
      {
        companyName: 'OrbitAI Technologies',
        companyDescription: 'Building real-time document intelligence and cloud platforms.',
        location: 'Bengaluru, India',
        industry: 'Artificial Intelligence / ML'
      },
      rec1Token
    );
    assert(
      compUpdate.status === 200 &&
        compUpdate.body.profile?.companyName === 'OrbitAI Technologies' &&
        compUpdate.body.profile?.companyLogo === logoUrl &&
        compUpdate.body.profile?.companyDescription.includes('document intelligence'),
      'Recruiter updates company name, logo, and description',
      JSON.stringify(compUpdate.body)
    );

    // 4. Recruiter 1 posts a job with title, description, required skills, qualification, experience, salary, location
    const job1Create = await requestRaw(
      TEST_PORT,
      'POST',
      '/api/recruiter/jobs',
      {
        title: 'Full Stack AI Engineer',
        description: 'Architect and build React, Node.js, and Python FastAPI microservices.',
        qualification: 'B.Tech / B.E. in Computer Science',
        experience: '2-5 years',
        experienceLevel: 'mid',
        salaryMin: 1200000,
        salaryMax: 2000000,
        location: 'Bengaluru, India (Hybrid)',
        jobType: 'full-time',
        status: 'active',
        skills: [
          { name: 'Python', isRequired: true },
          { name: 'React.js', isRequired: true },
          { name: 'Node.js', isRequired: true },
          { name: 'Docker', isRequired: false }
        ]
      },
      rec1Token
    );
    const job1Id = job1Create.body?.job?.id;
    assert(
      job1Create.status === 201 &&
        job1Id &&
        job1Create.body.job.company === 'OrbitAI Technologies' &&
        job1Create.body.job.qualification === 'B.Tech / B.E. in Computer Science' &&
        job1Create.body.job.experience === '2-5 years' &&
        job1Create.body.job.recruiterId,
      'Recruiter posts job linked to recruiter & company with qualification, experience, salary, location, and skills',
      JSON.stringify(job1Create.body)
    );

    // Recruiter 1 edits job
    const job1Edit = await requestRaw(
      TEST_PORT,
      'PUT',
      `/api/recruiter/jobs/${job1Id}`,
      { salaryMax: 2200000, experience: '3-5 years' },
      rec1Token
    );
    assert(
      job1Edit.status === 200 && job1Edit.body.job?.salaryMax === 2200000 && job1Edit.body.job?.experience === '3-5 years',
      'Recruiter edits their posted job',
      JSON.stringify(job1Edit.body)
    );

    // Recruiter 2 posts a second job
    const job2Create = await requestRaw(
      TEST_PORT,
      'POST',
      '/api/recruiter/jobs',
      {
        title: 'DevOps Platform Engineer',
        description: 'Manage Kubernetes clusters and Terraform pipelines.',
        qualification: 'B.S. in Engineering',
        experience: '3+ years',
        location: 'Remote',
        salaryMin: 1400000,
        salaryMax: 2100000,
        skills: [{ name: 'Kubernetes', isRequired: true }, { name: 'Terraform', isRequired: true }]
      },
      rec2Token
    );
    const job2Id = job2Create.body?.job?.id;

    // Security: Recruiter 2 cannot edit or delete Recruiter 1's job
    const rec2EditJob1 = await requestRaw(
      TEST_PORT,
      'PUT',
      `/api/recruiter/jobs/${job1Id}`,
      { title: 'Hacked Title' },
      rec2Token
    );
    assert(rec2EditJob1.status === 403, 'Security: Other recruiter blocked from editing job (403)');

    // 5. Candidate uploads PDF resume and verifies skills, education, experience extracted
    const pdfBuf = fs.readFileSync(path.join(__dirname, 'sample_valid_resume.pdf'));
    const uploadPdf = await uploadMultipart(
      TEST_PORT,
      'POST',
      '/api/candidate/resume/upload',
      'resume',
      pdfBuf,
      'priya_resume.pdf',
      'application/pdf',
      cand1Token
    );
    if (uploadPdf.body?.resume?.filePath) {
      createdFiles.push(uploadPdf.body.resume.filePath);
    }
    const resume1Id = uploadPdf.body?.resume?.id;
    const resumeFileNameOnly = uploadPdf.body?.resume?.filePath ? path.basename(uploadPdf.body.resume.filePath) : '';
    assert(
      uploadPdf.status === 201 &&
        resume1Id &&
        Array.isArray(uploadPdf.body.resume?.skills) &&
        uploadPdf.body.resume.skills.length > 0 &&
        Array.isArray(uploadPdf.body.resume?.education) &&
        Array.isArray(uploadPdf.body.resume?.experience),
      'Candidate uploads PDF resume and AI Resume Analyzer extracts skills, education, and experience',
      JSON.stringify(uploadPdf.body?.resume)
    );

    // Candidate also uploads DOCX resume
    const docxBuf = fs.readFileSync(path.join(__dirname, 'sample_valid_resume.docx'));
    const uploadDocx = await uploadMultipart(
      TEST_PORT,
      'POST',
      '/api/candidate/resume/upload',
      'resume',
      docxBuf,
      'priya_resume.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      cand1Token
    );
    if (uploadDocx.body?.resume?.filePath) {
      createdFiles.push(uploadDocx.body.resume.filePath);
    }
    const resumeDocxId = uploadDocx.body?.resume?.id;
    assert(
      uploadDocx.status === 201 &&
        resumeDocxId &&
        Array.isArray(uploadDocx.body.resume?.skills) &&
        uploadDocx.body.resume.skills.length > 0,
      'Candidate uploads DOCX resume and AI Resume Analyzer parses it',
      JSON.stringify(uploadDocx.body?.resume)
    );

    // Security: Uploaded resumes are NOT publicly accessible via /uploads/resumes/...
    const publicResumeProbe = await requestRaw(
      TEST_PORT,
      'GET',
      `/uploads/resumes/${resumeFileNameOnly}`
    );
    assert(
      publicResumeProbe.status === 404,
      'Security: Uploaded resume is NOT accessible via public static URL (404)',
      `status=${publicResumeProbe.status}`
    );

    // Security: Candidate 2 cannot download Candidate 1's resume
    const cand2Download = await requestRaw(
      TEST_PORT,
      'GET',
      `/api/candidate/resume/${resumeDocxId}/download`,
      null,
      cand2Token
    );
    assert(
      cand2Download.status === 403,
      'Security: Other candidate blocked from downloading resume (403)',
      `status=${cand2Download.status}`
    );

    // 6. Candidate views Available Jobs -> sees ALL active jobs with company name, logo, match %
    const availJobs = await requestRaw(TEST_PORT, 'GET', '/api/candidate/jobs/recommended', null, cand1Token);
    const foundJob1 = (availJobs.body?.jobs || []).find((j) => j.id === job1Id);
    const foundJob2 = (availJobs.body?.jobs || []).find((j) => j.id === job2Id);
    assert(
      availJobs.status === 200 &&
        Boolean(foundJob1) &&
        Boolean(foundJob2) &&
        foundJob1.company === 'OrbitAI Technologies' &&
        foundJob1.companyLogo === logoUrl &&
        typeof foundJob1.matchScore === 'number' &&
        Array.isArray(foundJob1.requiredSkills),
      'Available Jobs displays ALL active jobs with company name, logo, required skills, and AI match score',
      JSON.stringify({ count: availJobs.body?.jobs?.length, foundJob1 })
    );

    // Security: Recruiter cannot apply for jobs
    const recApplyAttempt = await requestRaw(
      TEST_PORT,
      'POST',
      `/api/jobs/${job1Id}/apply`,
      {},
      rec1Token
    );
    assert(recApplyAttempt.status === 403, 'Security: Recruiter blocked from applying to jobs (403)');

    // 7. Candidate clicks Apply Now
    const applyRes = await requestRaw(
      TEST_PORT,
      'POST',
      `/api/candidate/jobs/${job1Id}/apply`,
      {},
      cand1Token
    );
    const appId = applyRes.body?.application?.id;
    assert(
      applyRes.status === 201 &&
        applyRes.body?.message === 'Application Submitted Successfully' &&
        applyRes.body?.application?.status === 'pending' &&
        applyRes.body?.application?.recruiterId &&
        typeof applyRes.body?.application?.matchScore === 'number',
      'Apply Now saves application linked to candidate, recruiter, job, resume, matchScore with status Pending',
      JSON.stringify(applyRes.body)
    );

    // Duplicate application prevented
    const dupApply = await requestRaw(
      TEST_PORT,
      'POST',
      `/api/candidate/jobs/${job1Id}/apply`,
      {},
      cand1Token
    );
    assert(dupApply.status === 400, 'Duplicate application for same job prevented (400)');

    // Available Jobs now reflects hasApplied=true
    const availJobsAfter = await requestRaw(TEST_PORT, 'GET', '/api/candidate/jobs/recommended', null, cand1Token);
    const appliedJobEntry = (availJobsAfter.body?.jobs || []).find((j) => j.id === job1Id);
    assert(appliedJobEntry?.hasApplied === true, 'Available Jobs marks applied job with hasApplied=true');

    // 8. Recruiter 1 views Received Applications & security isolation from Recruiter 2
    const rec1Apps = await requestRaw(TEST_PORT, 'GET', '/api/recruiter/applicants', null, rec1Token);
    const rec1App = (rec1Apps.body?.applicants || []).find((a) => a.id === appId);
    assert(
      rec1Apps.status === 200 &&
        Boolean(rec1App) &&
        rec1App.candidateName === 'Priya Nair' &&
        rec1App.candidateEmail === `priya_${ts}@candidate.test` &&
        rec1App.jobTitle === 'Full Stack AI Engineer' &&
        Array.isArray(rec1App.candidateSkills) &&
        Array.isArray(rec1App.candidateEducation) &&
        Array.isArray(rec1App.candidateExperience) &&
        rec1App.resumeDownloadUrl &&
        rec1App.status === 'pending',
      'Recruiter Received Applications displays candidate name, email, resume link, skills, education, experience, job title, match %, date, and Pending status',
      JSON.stringify(rec1App)
    );

    // Filter by Pending
    const rec1Pending = await requestRaw(TEST_PORT, 'GET', '/api/recruiter/applicants?status=pending', null, rec1Token);
    assert(
      rec1Pending.status === 200 && rec1Pending.body.applicants?.some((a) => a.id === appId),
      'Recruiter Received Applications Pending filter works'
    );

    // Recruiter 1 can download applicant's protected resume
    const rec1ResumeDownload = await requestRaw(
      TEST_PORT,
      'GET',
      `/api/recruiter/applications/${appId}/resume`,
      null,
      rec1Token
    );
    assert(
      rec1ResumeDownload.status === 200 && rec1ResumeDownload.buffer.length > 100,
      'Authorized recruiter can download applicant resume'
    );

    // Security: Recruiter 2 CANNOT see Recruiter 1's application, download resume, or shortlist/reject it
    const rec2Apps = await requestRaw(TEST_PORT, 'GET', '/api/recruiter/applicants', null, rec2Token);
    assert(
      rec2Apps.status === 200 && !rec2Apps.body.applicants?.some((a) => a.id === appId),
      'Security: Recruiter 2 only sees applications for their own jobs'
    );

    const rec2CrossJobQuery = await requestRaw(
      TEST_PORT,
      'GET',
      `/api/recruiter/applicants?jobId=${job1Id}`,
      null,
      rec2Token
    );
    assert(rec2CrossJobQuery.status === 403, 'Security: Recruiter 2 blocked from filtering by Recruiter 1 jobId (403)');

    const rec2Download = await requestRaw(
      TEST_PORT,
      'GET',
      `/api/recruiter/applications/${appId}/resume`,
      null,
      rec2Token
    );
    assert(rec2Download.status === 403, 'Security: Recruiter 2 blocked from downloading Recruiter 1 applicant resume (403)');

    const rec2Shortlist = await requestRaw(
      TEST_PORT,
      'PUT',
      `/api/recruiter/applications/${appId}/status`,
      { status: 'shortlisted' },
      rec2Token
    );
    assert(rec2Shortlist.status === 403, 'Security: Recruiter 2 blocked from shortlisting Recruiter 1 application (403)');

    // Security: Candidate cannot change their own application status
    const candStatusChange = await requestRaw(
      TEST_PORT,
      'PUT',
      `/api/recruiter/applications/${appId}/status`,
      { status: 'shortlisted' },
      cand1Token
    );
    assert(candStatusChange.status === 403, 'Security: Candidate blocked from changing application status (403)');

    // 9. Recruiter 1 shortlists candidate -> Candidate sees Shortlisted in My Applications
    const shortlistRes = await requestRaw(
      TEST_PORT,
      'PUT',
      `/api/recruiter/applications/${appId}/status`,
      { status: 'shortlisted', notes: 'Great match!' },
      rec1Token
    );
    assert(
      shortlistRes.status === 200 && shortlistRes.body?.application?.status === 'shortlisted',
      'Recruiter shortlists candidate application'
    );

    const rec1ShortlistedFilter = await requestRaw(
      TEST_PORT,
      'GET',
      '/api/recruiter/applicants?status=shortlisted',
      null,
      rec1Token
    );
    assert(
      rec1ShortlistedFilter.status === 200 && rec1ShortlistedFilter.body.applicants?.some((a) => a.id === appId),
      'Recruiter Received Applications Shortlisted filter works'
    );

    const candMyApps1 = await requestRaw(TEST_PORT, 'GET', '/api/candidate/applications', null, cand1Token);
    const myAppShortlisted = (candMyApps1.body?.applications || []).find((a) => a.id === appId);
    assert(
      candMyApps1.status === 200 &&
        myAppShortlisted?.status === 'shortlisted' &&
        myAppShortlisted?.statusLabel === 'Shortlisted' &&
        myAppShortlisted?.company === 'OrbitAI Technologies',
      'Candidate My Applications automatically shows Shortlisted status and company details',
      JSON.stringify(myAppShortlisted)
    );

    // 10. Recruiter 1 rejects candidate -> Candidate sees Rejected in My Applications
    const rejectRes = await requestRaw(
      TEST_PORT,
      'PUT',
      `/api/recruiter/applications/${appId}/status`,
      { status: 'rejected' },
      rec1Token
    );
    assert(
      rejectRes.status === 200 && rejectRes.body?.application?.status === 'rejected',
      'Recruiter rejects candidate application'
    );

    const rec1RejectedFilter = await requestRaw(
      TEST_PORT,
      'GET',
      '/api/recruiter/applicants?status=rejected',
      null,
      rec1Token
    );
    assert(
      rec1RejectedFilter.status === 200 && rec1RejectedFilter.body.applicants?.some((a) => a.id === appId),
      'Recruiter Received Applications Rejected filter works'
    );

    const candMyApps2 = await requestRaw(TEST_PORT, 'GET', '/api/candidate/applications', null, cand1Token);
    const myAppRejected = (candMyApps2.body?.applications || []).find((a) => a.id === appId);
    assert(
      candMyApps2.status === 200 &&
        myAppRejected?.status === 'rejected' &&
        myAppRejected?.statusLabel === 'Rejected',
      'Candidate My Applications automatically shows Rejected status',
      JSON.stringify(myAppRejected)
    );

    // 11. Recruiter deletes job
    const delJob1 = await requestRaw(TEST_PORT, 'DELETE', `/api/recruiter/jobs/${job1Id}`, null, rec1Token);
    const delJob2 = await requestRaw(TEST_PORT, 'DELETE', `/api/recruiter/jobs/${job2Id}`, null, rec2Token);
    assert(delJob1.status === 200 && delJob2.status === 200, 'Recruiters can delete their posted jobs');

    console.log('\n==============================================================');
    console.log(`Results: ${passed}/${total} tests passed successfully!`);
    console.log('==============================================================\n');

    if (passed !== total) {
      process.exitCode = 1;
    }
  } finally {
    for (const fp of createdFiles) {
      try {
        if (fp && fs.existsSync(fp)) fs.unlinkSync(fp);
      } catch (e) {}
    }
    if (!mongoLive) {
      if (originalDbBackup !== null) {
        fs.writeFileSync(localStore.DB_FILE, originalDbBackup, 'utf-8');
      } else if (fs.existsSync(localStore.DB_FILE)) {
        localStore.writeState({
          users: [],
          companies: [],
          jobs: [],
          resumes: [],
          analyses: [],
          applications: []
        });
      }
    }
    await new Promise((r) => server.close(r));
  }
}

runCompleteWorkflowTest()
  .then(() => process.exit(process.exitCode || 0))
  .catch((err) => {
    console.error('Fatal Workflow Test Error:', err);
    process.exit(1);
  });
