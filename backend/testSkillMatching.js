const http = require('http');
const app = require('./index');
const db = require('./config/db');
const {
  compareResumeWithJobSkills,
  matchResumeWithJob,
  recommendJobsForCandidate,
  normalizeSkillKeys
} = require('./utils/atsAnalyzer');
const {
  compareSkillsWithAiService,
  recommendJobsWithAiService,
  setAiServiceUrl,
  getAiServiceUrl
} = require('./services/aiService');

const TEST_PORT = 5092;
const MOCK_AI_PORT = 8099;

const requestJson = (port, method, reqPath, body = null, token = null) => {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (payload) headers['Content-Length'] = Buffer.byteLength(payload);

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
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
            resolve({ status: res.statusCode, body: rawData ? JSON.parse(rawData) : {} });
          } catch (e) {
            resolve({ status: res.statusCode, body: rawData });
          }
        });
      }
    );

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
};

async function runSkillMatchingTests() {
  console.log('\n====================================================');
  console.log('Skill Comparison & Explainable Match Score Test Suite');
  console.log('====================================================\n');

  let passed = 0;
  let total = 0;

  const assert = (condition, name, detail = '') => {
    total++;
    if (condition) {
      console.log(`✅ [PASS] Test ${total}: ${name}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] Test ${total}: ${name}`);
      if (detail) console.error(`   Details: ${detail}`);
    }
  };

  let server = null;
  let mockServer = null;
  const originalAiUrl = getAiServiceUrl();

  try {
    // 1. Exact & alias matching
    const comp1 = compareResumeWithJobSkills({
      resumeSkills: ['React', 'NodeJS', 'Postgres', 'Git'],
      jobSkills: [
        { name: 'React.js', isRequired: true, importanceWeight: 1.0 },
        { name: 'Node.js', isRequired: true, importanceWeight: 1.0 },
        { name: 'PostgreSQL', isRequired: true, importanceWeight: 1.0 },
        { name: 'Docker', isRequired: true, importanceWeight: 1.0 }
      ]
    });

    assert(
      JSON.stringify(comp1.matchedSkills) === JSON.stringify(['React.js', 'Node.js', 'PostgreSQL']) &&
        JSON.stringify(comp1.missingSkills) === JSON.stringify(['Docker']),
      'Alias-aware matching computes exact matchedSkills and missingSkills',
      JSON.stringify(comp1)
    );

    assert(
      comp1.skillMatchPercentage === 75 && comp1.matchScore === 75,
      'Computes accurate skillMatchPercentage (75%) and explainable matchScore (75) for pure skill check',
      JSON.stringify({ skillMatchPercentage: comp1.skillMatchPercentage, matchScore: comp1.matchScore })
    );

    // 2. Prevent false substring matches
    const compNoFalse = compareResumeWithJobSkills({
      resumeSkills: ['Java', 'C'],
      jobSkills: ['JavaScript', 'C++', 'CSS']
    });

    assert(
      compNoFalse.matchedSkills.length === 0 &&
        compNoFalse.missingSkills.length === 3 &&
        compNoFalse.skillMatchPercentage === 0 &&
        compNoFalse.matchScore === 0,
      'Prevents false substring matches (Java != JavaScript, C != C++/CSS)',
      JSON.stringify(compNoFalse)
    );

    // 3. Multi-factor explainable breakdown with required, preferred, context, and ATS score
    const compFull = matchResumeWithJob(
      ['Python', 'FastAPI', 'NLP', 'Machine Learning'],
      {
        id: 'job-ai-1',
        title: 'AI / ML Engineer',
        company: 'TechCorp',
        description: 'Build NLP pipelines using Python and FastAPI.',
        requirements: 'Python, FastAPI, NLP, Machine Learning',
        skills: [
          { name: 'Python', isRequired: true, importanceWeight: 1.0 },
          { name: 'FastAPI', isRequired: true, importanceWeight: 1.0 },
          { name: 'NLP', isRequired: true, importanceWeight: 1.0 },
          { name: 'Machine Learning', isRequired: true, importanceWeight: 1.0 },
          { name: 'Docker', isRequired: false, importanceWeight: 0.5 }
        ]
      },
      { atsScore: 90 }
    );

    const maxSum = compFull.matchBreakdown.components.reduce((acc, c) => acc + c.maxScore, 0);
    assert(
      compFull.skillMatchPercentage === 100 &&
        compFull.requiredMissingSkills.length === 0 &&
        JSON.stringify(compFull.preferredMissingSkills) === JSON.stringify(['Docker']) &&
        compFull.matchBreakdown.components.length === 4 &&
        Math.abs(maxSum - 100) <= 0.5,
      'Explainable breakdown separates required vs preferred skills and normalizes weights to 100',
      JSON.stringify(compFull.matchBreakdown)
    );

    // 4. HTML/CSS compound skill normalization
    const htmlCssKeys = normalizeSkillKeys('HTML/CSS');
    assert(
      htmlCssKeys.has('html') && htmlCssKeys.has('css'),
      'Compound skill HTML/CSS normalizes to both html and css keys'
    );

    // 5. AI Service integration + fallback
    setAiServiceUrl('http://127.0.0.1:59998');
    const fallbackResult = await compareSkillsWithAiService({
      resumeSkills: ['Python', 'SQL'],
      requiredSkills: ['Python', 'SQL', 'Docker', 'AWS']
    });
    assert(
      fallbackResult.source === 'local-fallback' &&
        fallbackResult.skillMatchPercentage === 50 &&
        fallbackResult.matchedSkills.length === 2 &&
        fallbackResult.missingSkills.length === 2,
      'aiService.compareSkillsWithAiService falls back cleanly when AI service is offline',
      JSON.stringify(fallbackResult)
    );

    // Mock AI service test
    mockServer = http.createServer((req, res) => {
      if (req.url === '/api/ai/match-skills' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            status: 'success',
            data: {
              matchedSkills: ['Python', 'SQL'],
              missingSkills: ['Docker'],
              skillMatchPercentage: 66.67,
              matchScore: 67,
              matchBreakdown: { summary: 'Mock AI match' }
            }
          })
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise((resolve) => mockServer.listen(MOCK_AI_PORT, '127.0.0.1', resolve));
    setAiServiceUrl(`http://127.0.0.1:${MOCK_AI_PORT}`);

    const aiConnectedResult = await compareSkillsWithAiService({
      resumeSkills: ['Python', 'SQL'],
      requiredSkills: ['Python', 'SQL', 'Docker']
    });
    assert(
      aiConnectedResult.source === 'ai-service' &&
        aiConnectedResult.skillMatchPercentage === 66.67 &&
        aiConnectedResult.matchScore === 67,
      'aiService.compareSkillsWithAiService consumes /api/ai/match-skills when online',
      JSON.stringify(aiConnectedResult)
    );

    // Reset AI service URL to offline fallback for clean Express route tests
    setAiServiceUrl('http://127.0.0.1:59998');

    // 6. Express HTTP endpoints (/api/jobs/compare-skills and /api/candidate/jobs/:jobId/compare)
    await db.connectDB();
    server = app.listen(TEST_PORT);
    await new Promise((resolve) => setTimeout(resolve, 400));

    const compareCustomRes = await requestJson(TEST_PORT, 'POST', '/api/jobs/compare-skills', {
      resumeSkills: ['JavaScript', 'React', 'Node.js'],
      requiredSkills: ['JavaScript', 'React.js', 'Node.js', 'TypeScript', 'Docker']
    });

    assert(
      compareCustomRes.status === 200 &&
        compareCustomRes.body.comparison &&
        compareCustomRes.body.comparison.skillMatchPercentage === 60 &&
        compareCustomRes.body.comparison.matchedSkills.length === 3 &&
        compareCustomRes.body.comparison.missingSkills.length === 2 &&
        compareCustomRes.body.comparison.matchBreakdown &&
        compareCustomRes.body.comparison.matchBreakdown.components.length === 1,
      'POST /api/jobs/compare-skills returns matchedSkills, missingSkills, skillMatchPercentage, and explainable matchScore',
      JSON.stringify(compareCustomRes.body)
    );

    const ts = Date.now();
    const recRegRes = await requestJson(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Skill Match Recruiter',
      email: `skill_rec_${ts}@test.com`,
      password: 'Password123!',
      role: 'recruiter',
      companyName: 'CloudScale Systems'
    });
    const recToken = recRegRes.body?.token;

    const job1Create = await requestJson(
      TEST_PORT,
      'POST',
      '/api/recruiter/jobs',
      {
        title: 'Full Stack Web Developer',
        location: 'Bengaluru, India',
        description: 'Build web apps with React.js, Node.js, Express.js, MySQL, Docker.',
        skills: [
          { name: 'React.js', isRequired: true },
          { name: 'Node.js', isRequired: true },
          { name: 'Express.js', isRequired: true },
          { name: 'MySQL', isRequired: true },
          { name: 'Docker', isRequired: false }
        ]
      },
      recToken
    );
    const job1Id = job1Create.body?.job?.id;

    const job4Create = await requestJson(
      TEST_PORT,
      'POST',
      '/api/recruiter/jobs',
      {
        title: 'Senior Backend & Cloud Engineer',
        location: 'Bengaluru, India',
        description: 'Build backend services with Node.js, Express.js, TypeScript, PostgreSQL, Docker, AWS.',
        skills: [
          { name: 'Node.js', isRequired: true },
          { name: 'Express.js', isRequired: true },
          { name: 'TypeScript', isRequired: true },
          { name: 'PostgreSQL', isRequired: true },
          { name: 'Docker', isRequired: true },
          { name: 'AWS', isRequired: true }
        ]
      },
      recToken
    );
    const job4Id = job4Create.body?.job?.id;

    const regRes = await requestJson(TEST_PORT, 'POST', '/api/auth/register', {
      name: 'Skill Match Candidate',
      email: `skill_match_${ts}@test.com`,
      password: 'Password123!',
      role: 'candidate'
    });
    const token = regRes.body?.token;

    const candCompareRes = await requestJson(
      TEST_PORT,
      'POST',
      `/api/candidate/jobs/${job1Id}/compare`,
      {
        resumeSkills: ['React.js', 'Node.js', 'Express.js', 'MySQL']
      },
      token
    );

    assert(
      candCompareRes.status === 200 &&
        candCompareRes.body.comparison &&
        candCompareRes.body.comparison.skillMatchPercentage === 100 &&
        candCompareRes.body.comparison.requiredMissingSkills.length === 0 &&
        candCompareRes.body.comparison.preferredMissingSkills.includes('Docker') &&
        candCompareRes.body.comparison.matchScore >= 75,
      'POST /api/candidate/jobs/:jobId/compare evaluates candidate skills against target job',
      JSON.stringify(candCompareRes.body)
    );

    // 7. recommendJobsForCandidate ranks high skill overlap jobs with human-readable reasons
    const recList = recommendJobsForCandidate({
      resumeSkills: ['Node.js', 'Express.js', 'TypeScript', 'PostgreSQL', 'Docker'],
      jobs: [
        {
          id: 'rec-job-1',
          title: 'Senior Backend & Cloud Engineer',
          company: 'CloudScale',
          status: 'active',
          skills: [
            { name: 'Node.js', isRequired: true },
            { name: 'Express.js', isRequired: true },
            { name: 'TypeScript', isRequired: true },
            { name: 'PostgreSQL', isRequired: true },
            { name: 'Docker', isRequired: true },
            { name: 'AWS', isRequired: true }
          ]
        },
        {
          id: 'rec-job-2',
          title: 'Mobile iOS Developer',
          company: 'AppCo',
          status: 'active',
          skills: [
            { name: 'Swift', isRequired: true },
            { name: 'Xcode', isRequired: true }
          ]
        }
      ]
    });

    assert(
      recList.length === 1 &&
        recList[0].jobId === 'rec-job-1' &&
        recList[0].matchReason === 'Matches 5 of 6 required skills.' &&
        recList[0].overlapTier === 'High' &&
        Array.isArray(recList[0].recommendationReasons) &&
        recList[0].recommendationReasons.includes('Matches 5 of 6 required skills.'),
      'recommendJobsForCandidate filters zero-overlap jobs and returns "Matches 5 of 6 required skills." reason',
      JSON.stringify(recList)
    );

    // 8. Candidate profile skills + GET /api/candidate/jobs/recommended returns ranked jobs with reasons
    await requestJson(
      TEST_PORT,
      'PUT',
      '/api/candidate/profile',
      { skills: ['Node.js', 'Express.js', 'TypeScript', 'PostgreSQL', 'Docker'] },
      token
    );

    const recEndpointRes = await requestJson(
      TEST_PORT,
      'GET',
      '/api/candidate/jobs/recommended',
      null,
      token
    );
    const recJobs = recEndpointRes.body?.jobs || [];
    const seniorBackendJob = recJobs.find((j) => j.id === job4Id);
    assert(
      recEndpointRes.status === 200 &&
        Array.isArray(recEndpointRes.body.candidateExtractedSkills) &&
        recEndpointRes.body.candidateExtractedSkills.length === 5 &&
        seniorBackendJob &&
        seniorBackendJob.matchReason === 'Matches 5 of 6 required skills.' &&
        recJobs[0].skillMatchPercentage >= recJobs[recJobs.length - 1].skillMatchPercentage,
      'GET /api/candidate/jobs/recommended uses candidate skills to return overlapping jobs with "Matches 5 of 6 required skills." reason',
      JSON.stringify(recEndpointRes.body)
    );

    // 9. minOverlap query filter returns only high-overlap jobs
    const highOverlapRes = await requestJson(
      TEST_PORT,
      'GET',
      '/api/candidate/jobs/recommended?minOverlap=75',
      null,
      token
    );
    assert(
      highOverlapRes.status === 200 &&
        highOverlapRes.body.jobs.length > 0 &&
        highOverlapRes.body.jobs.every((j) => j.skillMatchPercentage >= 75),
      'GET /api/candidate/jobs/recommended?minOverlap=75 filters to high skill overlap jobs only',
      JSON.stringify(highOverlapRes.body)
    );

    // 10. aiService.recommendJobsWithAiService fallback works cleanly when AI service is offline
    const fallbackRecs = await recommendJobsWithAiService({
      resumeSkills: ['Node.js', 'Express.js', 'TypeScript', 'PostgreSQL', 'Docker'],
      jobs: [
        {
          id: 'ai-rec-1',
          title: 'Backend Engineer',
          company: 'CloudScale',
          status: 'active',
          skills: [
            { name: 'Node.js', isRequired: true },
            { name: 'Express.js', isRequired: true },
            { name: 'TypeScript', isRequired: true },
            { name: 'PostgreSQL', isRequired: true },
            { name: 'Docker', isRequired: true },
            { name: 'AWS', isRequired: true }
          ]
        }
      ]
    });
    assert(
      fallbackRecs.source === 'local-fallback' &&
        fallbackRecs.jobs.length === 1 &&
        fallbackRecs.jobs[0].matchReason === 'Matches 5 of 6 required skills.',
      'aiService.recommendJobsWithAiService falls back cleanly and returns matchReason',
      JSON.stringify(fallbackRecs)
    );

    console.log('\n====================================================');
    console.log(`Results: ${passed}/${total} tests passed successfully!`);
    console.log('====================================================\n');

    if (passed !== total) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('❌ Test Execution Error:', err);
    process.exitCode = 1;
  } finally {
    setAiServiceUrl(originalAiUrl);
    if (mockServer) mockServer.close();
    if (server) server.close();
    process.exit(process.exitCode || 0);
  }
}

runSkillMatchingTests();
