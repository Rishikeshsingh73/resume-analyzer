const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const app = require('./index');
const db = require('./config/db');
const { setAiServiceUrl, getAiServiceUrl } = require('./services/aiService');

const TEST_PORT = 5097;
const MOCK_ERR_AI_PORT = 8096;

const requestJson = (port, method, reqPath, body = null, token = null, rawBody = null) => {
  return new Promise((resolve, reject) => {
    const payload = rawBody !== null ? rawBody : (body !== null ? JSON.stringify(body) : null);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (payload !== null) headers['Content-Length'] = Buffer.byteLength(payload);

    const req = http.request(
      { hostname: '127.0.0.1', port, path: reqPath, method, headers },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: rawData ? JSON.parse(rawData) : {} });
          } catch (e) {
            resolve({ status: res.statusCode, body: rawData });
          }
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
};

const uploadFile = (
  port,
  reqPath,
  fieldName,
  fileBuffer,
  fileName,
  mimeType,
  token = null,
  extraFields = {}
) => {
  return new Promise((resolve, reject) => {
    const boundary = '----Step18Boundary' + Math.random().toString(36).slice(2);
    const parts = [];

    for (const [key, val] of Object.entries(extraFields)) {
      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`,
          'utf-8'
        )
      );
    }

    if (fieldName) {
      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
          'utf-8'
        ),
        fileBuffer,
        Buffer.from('\r\n', 'utf-8')
      );
    }

    parts.push(Buffer.from(`--${boundary}--\r\n`, 'utf-8'));
    const payload = Buffer.concat(parts);

    const headers = {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': payload.length
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const req = http.request(
      { hostname: '127.0.0.1', port, path: reqPath, method: 'POST', headers },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: rawData ? JSON.parse(rawData) : {} });
          } catch (e) {
            resolve({ status: res.statusCode, body: rawData });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
};

async function runStep18Tests() {
  console.log('\n====================================================');
  console.log('Step 18 — End-to-End Integration & Error Handling Suite');
  console.log('====================================================\n');

  await db.connectDB();
  const originalAiUrl = getAiServiceUrl();

  let liveAiOnline = false;
  try {
    const healthRes = await requestJson(8000, 'GET', '/health');
    liveAiOnline = healthRes.status === 200 && healthRes.body?.status === 'ok';
  } catch (e) {
    liveAiOnline = false;
  }
  console.log(
    liveAiOnline
      ? '🤖 Live Python AI microservice detected on http://127.0.0.1:8000'
      : 'ℹ️ Live Python AI microservice offline; using local fallback + mock 400 validation check'
  );

  const server = app.listen(TEST_PORT);
  await new Promise((r) => setTimeout(r, 300));

  let passed = 0;
  let total = 0;
  const uploadedFilesToClean = [];
  let mockErrServer = null;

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
    const candEmail = `step18_cand_${ts}@test.com`;
    const noResumeEmail = `step18_nores_${ts}@test.com`;
    const recEmail = `step18_rec_${ts}@test.com`;
    const password = 'StrongPassword123!';

    // 1. Registration
    const regCand = await requestJson(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Alice Candidate',
      email: candEmail,
      password,
      role: 'candidate',
      phone: '+1-555-0181'
    });
    assert(
      regCand.status === 201 &&
        Boolean(regCand.body.token) &&
        regCand.body.user?.role === 'candidate' &&
        !regCand.body.user?.password,
      'Registration: Candidate registration returns 201 + JWT + sanitized user',
      JSON.stringify(regCand.body)
    );

    const regRec = await requestJson(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Bob Recruiter',
      email: recEmail,
      password,
      role: 'recruiter',
      companyName: 'Step18 Tech'
    });
    assert(
      regRec.status === 201 && Boolean(regRec.body.token) && regRec.body.user?.role === 'recruiter',
      'Registration: Recruiter registration returns 201 + JWT + role=recruiter',
      JSON.stringify(regRec.body)
    );

    const regNoRes = await requestJson(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'No Resume Candidate',
      email: noResumeEmail,
      password,
      role: 'candidate'
    });
    const noResToken = regNoRes.body?.token;

    const regDup = await requestJson(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Duplicate',
      email: candEmail,
      password
    });
    assert(regDup.status === 400, 'Registration: Duplicate email rejected with 400', JSON.stringify(regDup));

    const regBadEmail = await requestJson(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Bad Email',
      email: 'invalid-email',
      password
    });
    assert(regBadEmail.status === 400, 'Registration: Invalid email rejected with 400', JSON.stringify(regBadEmail));

    const regShortPw = await requestJson(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Short PW',
      email: `short_${ts}@test.com`,
      password: '123'
    });
    assert(regShortPw.status === 400, 'Registration: Short password (<6 chars) rejected with 400', JSON.stringify(regShortPw));

    // 2. Login
    const loginCand = await requestJson(TEST_PORT, 'POST', '/api/auth/login', {
      email: candEmail,
      password
    });
    const candToken = loginCand.body?.token;
    assert(
      loginCand.status === 200 && Boolean(candToken) && loginCand.body.user?.email === candEmail,
      'Login: Candidate logs in with valid credentials (200)',
      JSON.stringify(loginCand.body)
    );

    const loginRec = await requestJson(TEST_PORT, 'POST', '/api/auth/login', {
      email: recEmail,
      password
    });
    const recToken = loginRec.body?.token;
    assert(
      loginRec.status === 200 && Boolean(recToken) && loginRec.body.user?.role === 'recruiter',
      'Login: Recruiter logs in with valid credentials (200)',
      JSON.stringify(loginRec.body)
    );

    const loginBadPw = await requestJson(TEST_PORT, 'POST', '/api/auth/login', {
      email: candEmail,
      password: 'WrongPassword!'
    });
    assert(loginBadPw.status === 401, 'Login: Wrong password rejected with 401', JSON.stringify(loginBadPw));

    // 3. Role Protection
    const noAuth = await requestJson(TEST_PORT, 'GET', '/api/candidate/dashboard');
    assert(noAuth.status === 401, 'Role Protection: Missing JWT rejected with 401', JSON.stringify(noAuth));

    const badJwt = await requestJson(TEST_PORT, 'GET', '/api/recruiter/dashboard', null, 'bad.jwt.token');
    assert(badJwt.status === 401, 'Role Protection: Malformed JWT rejected with 401', JSON.stringify(badJwt));

    const candOnRec = await requestJson(TEST_PORT, 'GET', '/api/recruiter/dashboard', null, candToken);
    assert(candOnRec.status === 403, 'Role Protection: Candidate blocked from recruiter dashboard (403)', JSON.stringify(candOnRec));

    const recOnCand = await requestJson(TEST_PORT, 'GET', '/api/candidate/dashboard', null, recToken);
    assert(recOnCand.status === 403, 'Role Protection: Recruiter blocked from candidate dashboard (403)', JSON.stringify(recOnCand));

    const candCreateJob = await requestJson(
      TEST_PORT,
      'POST',
      '/api/jobs',
      { title: 'Blocked Job', company: 'X', location: 'Y', description: 'Z' },
      candToken
    );
    assert(candCreateJob.status === 403, 'Role Protection: Candidate blocked from creating jobs (403)', JSON.stringify(candCreateJob));

    // 4. Job Creation & Lifecycle
    const createJobRes = await requestJson(
      TEST_PORT,
      'POST',
      '/api/jobs',
      {
        title: 'Lead AI Backend Engineer',
        company: 'Step18 Tech',
        location: 'Pune, India (Hybrid)',
        jobType: 'full-time',
        experienceLevel: 'senior',
        description: 'Build Python FastAPI and Node.js resume intelligence pipelines with Docker and AWS.',
        requirements: 'Python, FastAPI, Node.js, Docker, AWS',
        salaryMin: 1800000,
        salaryMax: 2800000,
        skills: [
          { name: 'Python', isRequired: true, importanceWeight: 1.0 },
          { name: 'FastAPI', isRequired: true, importanceWeight: 1.0 },
          { name: 'Node.js', isRequired: true, importanceWeight: 1.0 },
          { name: 'Docker', isRequired: true, importanceWeight: 1.0 },
          { name: 'AWS', isRequired: false, importanceWeight: 0.5 }
        ]
      },
      recToken
    );
    const createdJobId = createJobRes.body?.job?.id;
    assert(
      createJobRes.status === 201 && Boolean(createdJobId),
      'Job Creation: Recruiter creates job posting via POST /api/jobs (201)',
      JSON.stringify(createJobRes.body)
    );

    const invalidJobRes = await requestJson(TEST_PORT, 'POST', '/api/jobs', { title: '' }, recToken);
    assert(invalidJobRes.status === 400, 'Job Creation: Invalid/empty job payload rejected with 400', JSON.stringify(invalidJobRes));

    // 5. Job Search & Multi-Filters
    const searchKeyword = await requestJson(TEST_PORT, 'GET', '/api/jobs?search=FastAPI');
    assert(
      searchKeyword.status === 200 && searchKeyword.body.jobs?.some((j) => j.id === createdJobId),
      'Job Search: Keyword query finds created FastAPI job',
      JSON.stringify(searchKeyword.body)
    );

    const searchMulti = await requestJson(
      TEST_PORT,
      'GET',
      '/api/jobs?location=Pune&skill=Docker&experienceLevel=senior'
    );
    assert(
      searchMulti.status === 200 && searchMulti.body.jobs?.some((j) => j.id === createdJobId),
      'Job Search: Multi-dimensional filter (location + skill + experienceLevel) matches job',
      JSON.stringify(searchMulti.body)
    );

    const jobFilters = await requestJson(TEST_PORT, 'GET', '/api/jobs/filters');
    assert(
      jobFilters.status === 200 && Array.isArray(jobFilters.body.filters?.locations || jobFilters.body.locations),
      'Job Search: GET /api/jobs/filters returns dynamic filter metadata',
      JSON.stringify(jobFilters.body)
    );

    // 6. Resume Upload + 7. PDF/DOCX Parsing + 8. AI Analysis
    const pdfBuf = fs.readFileSync(path.join(__dirname, 'sample_valid_resume.pdf'));
    const docxBuf = fs.readFileSync(path.join(__dirname, 'sample_valid_resume.docx'));

    const uploadPdf = await uploadFile(
      TEST_PORT,
      '/api/candidate/resume/upload',
      'resume',
      pdfBuf,
      '../../../../evil_traversal_sample.pdf',
      'application/pdf',
      candToken,
      { jobId: createdJobId }
    );
    if (uploadPdf.body?.resume?.filePath) uploadedFilesToClean.push(uploadPdf.body.resume.filePath);

    assert(
      uploadPdf.status === 201 &&
        uploadPdf.body.resume?.filePath &&
        !uploadPdf.body.resume.filePath.includes('..') &&
        uploadPdf.body.resume.filePath.replace(/\\/g, '/').includes('uploads/resumes'),
      'Resume Upload: PDF upload returns 201 and sanitizes path traversal filename',
      JSON.stringify(uploadPdf.body)
    );

    assert(
      Boolean(uploadPdf.body.resume?.textSnippet && uploadPdf.body.resume.textSnippet.length > 30),
      'PDF/DOCX Parsing: PDF parsing extracts non-empty normalized text snippet',
      `len=${uploadPdf.body.resume?.textSnippet?.length}`
    );

    assert(
      typeof uploadPdf.body.analysis?.atsScore === 'number' &&
        Array.isArray(uploadPdf.body.resume?.extractedSkills) &&
        uploadPdf.body.resume.extractedSkills.length > 0 &&
        Array.isArray(uploadPdf.body.analysis?.recommendations) &&
        (!liveAiOnline || uploadPdf.body.aiService?.status === 'connected'),
      'AI Analysis: PDF upload produces ATS score, extracted skills, recommendations, and live AI status',
      JSON.stringify({ analysis: uploadPdf.body.analysis, aiService: uploadPdf.body.aiService })
    );

    const uploadDocx = await uploadFile(
      TEST_PORT,
      '/api/candidate/resume/upload',
      'resume',
      docxBuf,
      'sample_valid_resume.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      candToken,
      { jobId: createdJobId }
    );
    if (uploadDocx.body?.resume?.filePath) uploadedFilesToClean.push(uploadDocx.body.resume.filePath);

    assert(
      uploadDocx.status === 201 &&
        Boolean(uploadDocx.body.resume?.textSnippet && uploadDocx.body.resume.textSnippet.length > 30) &&
        (!liveAiOnline || uploadDocx.body.aiService?.status === 'connected'),
      'PDF/DOCX Parsing: DOCX upload parses text and completes AI analysis',
      JSON.stringify({ status: uploadDocx.status, aiService: uploadDocx.body.aiService })
    );

    if (liveAiOnline) {
      const directParsePdf = await uploadFile(
        8000,
        '/api/ai/parse-resume',
        'file',
        pdfBuf,
        'sample.pdf',
        'application/pdf'
      );
      assert(
        directParsePdf.status === 200 && directParsePdf.body.data?.text?.length > 20,
        'PDF/DOCX Parsing: Live FastAPI /api/ai/parse-resume parses PDF multipart upload',
        JSON.stringify(directParsePdf.body)
      );
    }

    const getAnalysis = await requestJson(TEST_PORT, 'GET', '/api/candidate/resume/analysis', null, candToken);
    assert(
      getAnalysis.status === 200 && typeof getAnalysis.body.analysis?.atsScore === 'number',
      'AI Analysis: GET /api/candidate/resume/analysis retrieves stored ATS breakdown',
      JSON.stringify(getAnalysis.body)
    );

    const recJobs = await requestJson(TEST_PORT, 'GET', '/api/candidate/jobs/recommended', null, candToken);
    assert(
      recJobs.status === 200 && Array.isArray(recJobs.body.jobs) && recJobs.body.jobs.length > 0,
      'AI Analysis: GET /api/candidate/jobs/recommended returns ranked matched jobs',
      JSON.stringify(recJobs.body)
    );

    // 9. Application Submission
    const applyNoResume = await requestJson(
      TEST_PORT,
      'POST',
      `/api/candidate/jobs/${createdJobId}/apply`,
      {},
      noResToken
    );
    assert(applyNoResume.status === 400, 'Application Submission: Applying without resume rejected with 400', JSON.stringify(applyNoResume));

    const applyMissingJob = await requestJson(
      TEST_PORT,
      'POST',
      '/api/candidate/jobs/65f000000000000000009999/apply',
      {},
      candToken
    );
    assert(applyMissingJob.status === 404, 'Application Submission: Applying to non-existent job returns 404', JSON.stringify(applyMissingJob));

    const applyOk = await requestJson(
      TEST_PORT,
      'POST',
      `/api/candidate/jobs/${createdJobId}/apply`,
      {},
      candToken
    );
    const appId = applyOk.body?.application?.id;
    assert(
      applyOk.status === 201 &&
        Boolean(appId) &&
        applyOk.body.application.status === 'applied' &&
        typeof applyOk.body.application.matchScore === 'number',
      'Application Submission: Candidate applies with active resume -> 201 + matchScore',
      JSON.stringify(applyOk.body)
    );

    const applyDup = await requestJson(TEST_PORT, 'POST', `/api/jobs/${createdJobId}/apply`, {}, candToken);
    assert(applyDup.status === 400, 'Application Submission: Duplicate application blocked with 400', JSON.stringify(applyDup));

    // 10. Recruiter Shortlist
    const listApplicants = await requestJson(
      TEST_PORT,
      'GET',
      `/api/recruiter/jobs/${createdJobId}/applicants`,
      null,
      recToken
    );
    assert(
      listApplicants.status === 200 && listApplicants.body.applicants?.some((a) => a.id === appId),
      'Recruiter Shortlist: Recruiter retrieves applicants for created job',
      JSON.stringify(listApplicants.body)
    );

    const shortlistRes = await requestJson(
      TEST_PORT,
      'PATCH',
      `/api/recruiter/applications/${appId}/status`,
      { status: 'shortlisted', notes: 'Strong FastAPI & Docker match' },
      recToken
    );
    assert(
      shortlistRes.status === 200 && shortlistRes.body.application?.status === 'shortlisted',
      'Recruiter Shortlist: Recruiter shortlists applicant via PATCH status (200)',
      JSON.stringify(shortlistRes.body)
    );

    const candStatus = await requestJson(
      TEST_PORT,
      'GET',
      `/api/candidate/applications/${appId}/status`,
      null,
      candToken
    );
    assert(
      candStatus.status === 200 &&
        candStatus.body.application?.currentStatus === 'shortlisted' &&
        candStatus.body.application?.recruiterNotes === 'Strong FastAPI & Docker match',
      'Recruiter Shortlist: Candidate status tracker reflects shortlisted status & notes',
      JSON.stringify(candStatus.body)
    );

    // 11. Error Handling
    const err404 = await requestJson(TEST_PORT, 'GET', '/api/unknown-route-step18');
    assert(err404.status === 404 && err404.body.status === 'fail', 'Error Handling: Unknown route returns 404 JSON', JSON.stringify(err404));

    const errBadJson = await requestJson(TEST_PORT, 'POST', '/api/auth/login', null, null, '{malformed-json');
    assert(errBadJson.status === 400 && errBadJson.body.status === 'fail', 'Error Handling: Malformed JSON returns 400 JSON', JSON.stringify(errBadJson));

    const errBadExt = await uploadFile(
      TEST_PORT,
      '/api/candidate/resume/upload',
      'resume',
      Buffer.from('MZfake'),
      'bad.exe',
      'application/octet-stream',
      candToken
    );
    assert(errBadExt.status === 400, 'Error Handling: Unsupported extension (.exe) rejected with 400', JSON.stringify(errBadExt));

    const errNoFile = await uploadFile(
      TEST_PORT,
      '/api/candidate/resume/upload',
      null,
      Buffer.alloc(0),
      '',
      '',
      candToken
    );
    assert(errNoFile.status === 400 && errNoFile.body.code === 'MISSING_FILE', 'Error Handling: Missing file rejected with 400 MISSING_FILE', JSON.stringify(errNoFile));

    const errEmptyFile = await uploadFile(
      TEST_PORT,
      '/api/candidate/resume/upload',
      'resume',
      Buffer.alloc(0),
      'empty.pdf',
      'application/pdf',
      candToken
    );
    assert(errEmptyFile.status === 400, 'Error Handling: Empty 0-byte PDF rejected with 400', JSON.stringify(errEmptyFile));

    // Verify corrupt-file 400 propagation from AI service (using live AI if online, or mock 400 server otherwise)
    if (!liveAiOnline) {
      mockErrServer = http.createServer((req, res) => {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ detail: 'Invalid or corrupted PDF file: no PDF header found.' }));
      });
      await new Promise((r) => mockErrServer.listen(MOCK_ERR_AI_PORT, '127.0.0.1', r));
      setAiServiceUrl(`http://127.0.0.1:${MOCK_ERR_AI_PORT}`);
    }

    const uploadsBeforeCorrupt = fs.readdirSync(path.join(__dirname, 'uploads', 'resumes')).length;
    const errCorruptPdf = await uploadFile(
      TEST_PORT,
      '/api/candidate/resume/upload',
      'resume',
      Buffer.from('NOT A REAL PDF FILE'),
      'corrupt_test.pdf',
      'application/pdf',
      candToken
    );
    const uploadsAfterCorrupt = fs.readdirSync(path.join(__dirname, 'uploads', 'resumes')).length;

    assert(
      errCorruptPdf.status === 400 &&
        errCorruptPdf.body.status === 'fail' &&
        uploadsAfterCorrupt <= uploadsBeforeCorrupt,
      'Error Handling: Corrupt PDF propagates HTTP 400 from AI service and cleans up uploaded file',
      JSON.stringify({ status: errCorruptPdf.status, body: errCorruptPdf.body, uploadsBeforeCorrupt, uploadsAfterCorrupt })
    );

    const errBadStatus = await requestJson(
      TEST_PORT,
      'PUT',
      `/api/recruiter/applications/${appId}/status`,
      { status: 'invalid_state' },
      recToken
    );
    assert(errBadStatus.status === 400, 'Error Handling: Invalid application status rejected with 400', JSON.stringify(errBadStatus));

    const errMissingApp = await requestJson(
      TEST_PORT,
      'PUT',
      '/api/recruiter/applications/65f000000000000000009999/status',
      { status: 'shortlisted' },
      recToken
    );
    assert(errMissingApp.status === 404, 'Error Handling: Missing application update returns 404', JSON.stringify(errMissingApp));

    // Delete created job & verify 404
    const delJob = await requestJson(TEST_PORT, 'DELETE', `/api/jobs/${createdJobId}`, null, recToken);
    const getDeletedJob = await requestJson(TEST_PORT, 'GET', `/api/jobs/${createdJobId}`);
    assert(
      delJob.status === 200 && getDeletedJob.status === 404,
      'Job Lifecycle: Deleted job returns 404 on subsequent lookup',
      JSON.stringify({ del: delJob.status, get: getDeletedJob.status })
    );

    console.log('\n====================================================');
    console.log(`Results: ${passed}/${total} tests passed successfully!`);
    console.log('====================================================\n');

    if (passed !== total) {
      process.exitCode = 1;
    } else {
      console.log('🎉 Step 18 End-to-End Integration & Error Handling verified successfully!\n');
    }
  } finally {
    setAiServiceUrl(originalAiUrl);
    if (mockErrServer) {
      await new Promise((r) => mockErrServer.close(r));
    }
    for (const fp of uploadedFilesToClean) {
      try {
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      } catch (e) {}
    }
    await new Promise((r) => server.close(r));
  }
}

runStep18Tests()
  .then(() => process.exit(process.exitCode || 0))
  .catch((err) => {
    console.error('Fatal Step 18 Test Error:', err);
    process.exit(1);
  });
