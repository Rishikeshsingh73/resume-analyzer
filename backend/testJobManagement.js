const http = require('http');
require('dotenv').config();
const app = require('./index');
const db = require('./config/db');

const TEST_PORT = 5092;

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

async function runJobManagementTests() {
  console.log('========================================================');
  console.log('Step 10 — Job Management & Advanced Filters Test Suite');
  console.log('========================================================\n');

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
    const recruiterEmail = `recruiter_${timestamp}@jobs-test.com`;
    const candidateEmail = `candidate_${timestamp}@jobs-test.com`;
    const password = 'Password123!';
    let recruiterToken = '';
    let candidateToken = '';

    // 1. Recruiter Registration
    const recRegRes = await requestJson('POST', '/api/auth/register', {
      name: 'Elena Rostova',
      email: recruiterEmail,
      password: password,
      role: 'recruiter',
      companyName: 'Apex Innovations',
      phone: '+1-555-4321'
    });
    recruiterToken = recRegRes.body?.token;
    assert(
      recRegRes.status === 201 && recruiterToken,
      'Recruiter Registered for Job Management Tests',
      JSON.stringify(recRegRes.body)
    );

    // 2. Candidate Registration
    const candRegRes = await requestJson('POST', '/api/auth/register', {
      name: 'Alex Mercer',
      email: candidateEmail,
      password: password,
      role: 'candidate',
      phone: '+1-555-8765'
    });
    candidateToken = candRegRes.body?.token;
    assert(
      candRegRes.status === 201 && candidateToken,
      'Candidate Registered for Role-based Access Checks',
      JSON.stringify(candRegRes.body)
    );

    // 3. GET /api/jobs (Initial Listing)
    const listRes = await requestJson('GET', '/api/jobs');
    assert(
      listRes.status === 200 &&
        listRes.body.status === 'success' &&
        Array.isArray(listRes.body.jobs) &&
        typeof listRes.body.totalJobs === 'number',
      'GET /api/jobs Returns Jobs List and Metadata',
      JSON.stringify(listRes.body)
    );

    // 4. GET /api/jobs/filters (Filter Options Discovery)
    const filterOptionsRes = await requestJson('GET', '/api/jobs/filters');
    assert(
      filterOptionsRes.status === 200 &&
        filterOptionsRes.body.status === 'success' &&
        Array.isArray(filterOptionsRes.body.locations) &&
        Array.isArray(filterOptionsRes.body.skills) &&
        Array.isArray(filterOptionsRes.body.experienceLevels) &&
        Array.isArray(filterOptionsRes.body.jobTypes),
      'GET /api/jobs/filters Returns Locations, Skills, and Level Options',
      JSON.stringify(filterOptionsRes.body)
    );

    // 5. POST /api/jobs (RBAC: Candidate should be blocked with 403)
    const candCreateRes = await requestJson(
      'POST',
      '/api/jobs',
      {
        title: 'Unauthorized Test Job',
        description: 'Should not be allowed by candidates',
        location: 'Nowhere'
      },
      candidateToken
    );
    assert(
      candCreateRes.status === 403,
      'POST /api/jobs Forbidden for Candidate Role (403)',
      JSON.stringify(candCreateRes.body)
    );

    // 6. POST /api/jobs (Recruiter Creates Job 1: Senior DevOps Engineer)
    const createJob1Res = await requestJson(
      'POST',
      '/api/jobs',
      {
        title: 'Senior DevOps Cloud Engineer',
        company: 'Apex Innovations',
        location: 'Pune, India',
        jobType: 'full-time',
        experienceLevel: 'senior',
        description:
          'Lead our cloud infrastructure automation, Kubernetes orchestration, and CI/CD pipelines.',
        requirements:
          '5+ years DevOps experience with Kubernetes, Terraform, AWS, Docker, and CI/CD pipelines.',
        salaryMin: 1800000,
        salaryMax: 2600000,
        status: 'active',
        skills: [
          { name: 'Kubernetes', isRequired: true, importanceWeight: 1.0 },
          { name: 'Terraform', isRequired: true, importanceWeight: 1.0 },
          { name: 'Docker', isRequired: true, importanceWeight: 0.9 },
          { name: 'AWS', isRequired: true, importanceWeight: 0.9 },
          { name: 'Python', isRequired: false, importanceWeight: 0.7 }
        ]
      },
      recruiterToken
    );
    const job1 = createJob1Res.body?.job;
    const job1Id = job1?.id || job1?._id;
    assert(
      createJob1Res.status === 201 &&
        job1 &&
        job1.title === 'Senior DevOps Cloud Engineer' &&
        job1Id,
      'POST /api/jobs: Recruiter Creates Senior DevOps Engineer Job',
      JSON.stringify(createJob1Res.body)
    );

    // 7. POST /api/jobs (Recruiter Creates Job 2: Remote Python AI Engineer)
    const createJob2Res = await requestJson(
      'POST',
      '/api/jobs',
      {
        title: 'Python AI Research Specialist',
        company: 'Apex Innovations',
        location: 'Remote',
        jobType: 'remote',
        experienceLevel: 'entry',
        description:
          'Build natural language understanding pipelines and prompt engineering solutions.',
        requirements: 'Strong proficiency in Python, PyTorch, LangChain, and REST APIs.',
        salaryMin: 900000,
        salaryMax: 1500000,
        status: 'active',
        skills: [
          { name: 'Python', isRequired: true },
          { name: 'PyTorch', isRequired: true },
          { name: 'FastAPI', isRequired: false }
        ]
      },
      recruiterToken
    );
    const job2 = createJob2Res.body?.job;
    const job2Id = job2?.id || job2?._id;
    assert(
      createJob2Res.status === 201 &&
        job2 &&
        job2.title === 'Python AI Research Specialist' &&
        job2Id,
      'POST /api/jobs: Recruiter Creates Remote Python AI Job',
      JSON.stringify(createJob2Res.body)
    );

    // 8. GET /api/jobs/:id (Retrieve Single Job)
    const getJob1Res = await requestJson('GET', `/api/jobs/${job1Id}`);
    assert(
      getJob1Res.status === 200 &&
        getJob1Res.body.status === 'success' &&
        getJob1Res.body.job.id === job1Id &&
        getJob1Res.body.job.title === 'Senior DevOps Cloud Engineer',
      'GET /api/jobs/:id Retrieves Full Job Specification',
      JSON.stringify(getJob1Res.body)
    );

    // 9. Filter 1: Search Filter (`?search=DevOps`)
    const searchFilterRes = await requestJson('GET', '/api/jobs?search=DevOps');
    const hasJob1InSearch = (searchFilterRes.body?.jobs || []).some((j) => j.id === job1Id);
    assert(
      searchFilterRes.status === 200 && hasJob1InSearch,
      'Filter by Search Keyword: Matches Job Title & Description',
      JSON.stringify(searchFilterRes.body)
    );

    // 10. Filter 2: Location Filter (`?location=Pune`)
    const locFilterRes = await requestJson('GET', '/api/jobs?location=Pune');
    const puneJobs = locFilterRes.body?.jobs || [];
    assert(
      locFilterRes.status === 200 &&
        puneJobs.length > 0 &&
        puneJobs.every((j) => j.location.toLowerCase().includes('pune')),
      'Filter by Location: Correctly returns Pune jobs',
      JSON.stringify(locFilterRes.body)
    );

    // 11. Filter 3: Skill Filter (`?skill=Kubernetes`)
    const skillFilterRes = await requestJson('GET', '/api/jobs?skill=Kubernetes');
    const k8sJobs = skillFilterRes.body?.jobs || [];
    assert(
      skillFilterRes.status === 200 &&
        k8sJobs.length > 0 &&
        k8sJobs.some((j) => j.id === job1Id),
      'Filter by Skill: Returns jobs requiring Kubernetes',
      JSON.stringify(skillFilterRes.body)
    );

    // 12. Filter 4: Experience Level Filter (`?experience=senior`)
    const expFilterRes = await requestJson('GET', '/api/jobs?experience=senior');
    const seniorJobs = expFilterRes.body?.jobs || [];
    assert(
      expFilterRes.status === 200 &&
        seniorJobs.length > 0 &&
        seniorJobs.every((j) => j.experienceLevel === 'senior'),
      'Filter by Experience Level: Returns only senior positions',
      JSON.stringify(expFilterRes.body)
    );

    // 13. Combined Multi-Filter: (`?location=Remote&experience=entry&skill=Python`)
    const combinedFilterRes = await requestJson(
      'GET',
      '/api/jobs?location=Remote&experience=entry&skill=Python'
    );
    const combinedJobs = combinedFilterRes.body?.jobs || [];
    assert(
      combinedFilterRes.status === 200 &&
        combinedJobs.some((j) => j.id === job2Id),
      'Multi-Dimensional Filter: Location + Experience + Skill simultaneously',
      JSON.stringify(combinedFilterRes.body)
    );

    // 14. PUT /api/jobs/:id (Update Job Details)
    const updateJobRes = await requestJson(
      'PUT',
      `/api/jobs/${job1Id}`,
      {
        salaryMax: 2900000,
        experienceLevel: 'lead',
        title: 'Lead DevOps & Cloud Architect'
      },
      recruiterToken
    );
    assert(
      updateJobRes.status === 200 &&
        updateJobRes.body.status === 'success' &&
        updateJobRes.body.job.title === 'Lead DevOps & Cloud Architect' &&
        updateJobRes.body.job.salaryMax === 2900000 &&
        updateJobRes.body.job.experienceLevel === 'lead',
      'PUT /api/jobs/:id: Updates Job Title, Experience, and Compensation',
      JSON.stringify(updateJobRes.body)
    );

    // 15. Candidate Recommended Jobs with Query Filters
    const candRecRes = await requestJson(
      'GET',
      '/api/candidate/jobs/recommended?skill=Python',
      null,
      candidateToken
    );
    assert(
      candRecRes.status === 200 &&
        Array.isArray(candRecRes.body.jobs) &&
        candRecRes.body.jobs.every((j) =>
          j.requiredSkills.some((s) => s.toLowerCase().includes('python'))
        ),
      'GET /api/candidate/jobs/recommended Supports Skill Query Filter',
      JSON.stringify(candRecRes.body)
    );

    // 16. Recruiter Jobs Route Filters (`GET /api/recruiter/jobs?status=active&location=Remote`)
    const recJobsRes = await requestJson(
      'GET',
      '/api/recruiter/jobs?status=active&location=Remote',
      null,
      recruiterToken
    );
    assert(
      recJobsRes.status === 200 &&
        Array.isArray(recJobsRes.body.jobs) &&
        recJobsRes.body.jobs.every((j) => j.location.toLowerCase().includes('remote')),
      'GET /api/recruiter/jobs Applies Filter Query Parameters on Backend',
      JSON.stringify(recJobsRes.body)
    );

    // 17. DELETE /api/jobs/:id (Recruiter Deletes Job 2)
    const deleteJobRes = await requestJson('DELETE', `/api/jobs/${job2Id}`, null, recruiterToken);
    assert(
      deleteJobRes.status === 200 && deleteJobRes.body.status === 'success',
      'DELETE /api/jobs/:id: Successfully Deletes Job Opening',
      JSON.stringify(deleteJobRes.body)
    );

    // 18. Verify Job 2 is gone from active listings
    const verifyDeleteRes = await requestJson('GET', `/api/jobs/${job2Id}`);
    assert(
      verifyDeleteRes.status === 404,
      'Deleted Job Returns 404 Not Found',
      JSON.stringify(verifyDeleteRes.body)
    );

    console.log('\n========================================================');
    console.log(`Results: ${passedTests}/${totalTests} tests passed successfully!`);
    console.log('========================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 Step 10 Job Management & CRUD APIs verified successfully!\n');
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

runJobManagementTests();
