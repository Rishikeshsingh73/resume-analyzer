#!/usr/bin/env node
/**
 * End-to-End API URL Verification Script for Deployed or Local Services
 *
 * Usage:
 *   node scripts/test-api-urls.mjs \
 *     --frontend https://your-app.vercel.app \
 *     --backend https://your-backend.onrender.com \
 *     --ai https://your-ai.onrender.com
 *
 * Or via environment variables:
 *   FRONTEND_URL=... BACKEND_URL=... AI_URL=... node scripts/test-api-urls.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key.startsWith('--') && i + 1 < argv.length) {
      args[key.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

const cli = parseArgs(process.argv.slice(2));
const FRONTEND_URL = (cli.frontend || process.env.FRONTEND_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const BACKEND_URL = (cli.backend || process.env.BACKEND_URL || 'http://127.0.0.1:5000').replace(/\/+$/, '');
const AI_URL = (cli.ai || process.env.AI_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const SKIP_FRONTEND = cli['skip-frontend'] === 'true' || process.env.SKIP_FRONTEND === 'true';

let passed = 0;
let total = 0;

function record(ok, label, detail = '') {
  total += 1;
  if (ok) {
    passed += 1;
    console.log(`PASS: ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    console.error(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = text;
  }
  return { status: res.status, headers: res.headers, body };
}

function getSamplePdfBuffer() {
  const samplePath = path.join(rootDir, 'backend', 'sample_valid_resume.pdf');
  if (fs.existsSync(samplePath)) {
    return fs.readFileSync(samplePath);
  }
  // Minimal valid PDF with extractable text
  const streamText =
    'BT /F1 12 Tf 72 720 Td (Alex Rivera - Full Stack Engineer) Tj 0 -20 Td ' +
    '(Email: alex.rivera@example.com | Phone: +1-555-0199) Tj 0 -20 Td ' +
    '(Skills: Python, FastAPI, React.js, Node.js, Express.js, MongoDB, Docker, AWS) Tj 0 -20 Td ' +
    '(Experience: 4 years building scalable web APIs and improving latency by 35%) Tj ET';
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(streamText)} >> stream\n${streamText}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'utf-8');
}

async function run() {
  console.log('\n=== Testing Service API URLs ===');
  console.log(`Frontend: ${SKIP_FRONTEND ? '(skipped)' : FRONTEND_URL}`);
  console.log(`Backend : ${BACKEND_URL}`);
  console.log(`AI      : ${AI_URL}\n`);

  const samplePdf = getSamplePdfBuffer();
  const samplePdfBase64 = samplePdf.toString('base64');
  const uniqueSuffix = Date.now();
  const candidateEmail = `cand_${uniqueSuffix}@example.com`;
  const recruiterEmail = `rec_${uniqueSuffix}@example.com`;
  const password = 'TestPassword123!';

  // 1. Frontend Checks
  if (!SKIP_FRONTEND) {
    try {
      const home = await fetch(FRONTEND_URL);
      const html = await home.text();
      record(home.status === 200 && html.includes('<div id="root">'), `GET ${FRONTEND_URL}/`, `status=${home.status}`);

      const spaRoute = await fetch(`${FRONTEND_URL}/dashboard`);
      const spaHtml = await spaRoute.text();
      record(spaRoute.status === 200 && spaHtml.includes('<div id="root">'), `GET ${FRONTEND_URL}/dashboard (SPA rewrite)`, `status=${spaRoute.status}`);
    } catch (err) {
      record(false, `Frontend reachability (${FRONTEND_URL})`, err.message);
    }
  }

  // 2. AI Service Checks
  try {
    const aiRoot = await fetchJson(`${AI_URL}/`);
    record(aiRoot.status === 200 && aiRoot.body?.status === 'ok', `GET ${AI_URL}/`, `status=${aiRoot.status}`);

    const aiHealth = await fetchJson(`${AI_URL}/health`);
    record(aiHealth.status === 200 && aiHealth.body?.status === 'ok', `GET ${AI_URL}/health`, `status=${aiHealth.status}`);

    const parseRes = await fetchJson(`${AI_URL}/api/ai/parse-resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileContentBase64: samplePdfBase64, fileName: 'resume.pdf', fileType: 'application/pdf' })
    });
    record(parseRes.status === 200 && parseRes.body?.status === 'success' && Boolean(parseRes.body?.data?.text), `POST ${AI_URL}/api/ai/parse-resume (base64)`, `words=${parseRes.body?.data?.word_count}`);

    const extractRes = await fetchJson(`${AI_URL}/api/ai/extract-skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText: 'Senior Engineer skilled in Python, FastAPI, React.js, Node.js, MongoDB, Docker, AWS. B.Tech in Computer Science.' })
    });
    record(extractRes.status === 200 && Array.isArray(extractRes.body?.data?.skills) && extractRes.body.data.skills.length > 0, `POST ${AI_URL}/api/ai/extract-skills`, `skills=${extractRes.body?.data?.skills?.join(', ')}`);

    const analyzeRes = await fetchJson(`${AI_URL}/api/ai/analyze-resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filePath: '/nonexistent/remote/server/path/resume.pdf',
        fileContentBase64: samplePdfBase64,
        fileName: 'resume.pdf',
        fileType: 'application/pdf',
        jobSkills: ['Python', 'React.js', 'Docker']
      })
    });
    record(analyzeRes.status === 200 && typeof analyzeRes.body?.data?.atsScore === 'number', `POST ${AI_URL}/api/ai/analyze-resume (cross-host base64 fallback)`, `atsScore=${analyzeRes.body?.data?.atsScore}`);

    const matchRes = await fetchJson(`${AI_URL}/api/ai/match-skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumeSkills: ['Python', 'React.js'], jobSkills: ['Python', 'Docker'] })
    });
    record(matchRes.status === 200 && typeof matchRes.body?.data?.skillMatchPercentage === 'number', `POST ${AI_URL}/api/ai/match-skills`, `match=${matchRes.body?.data?.skillMatchPercentage}%`);

    const recRes = await fetchJson(`${AI_URL}/api/ai/recommend-jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resumeSkills: ['Python', 'FastAPI', 'Docker'],
        jobs: [{ id: '1', title: 'AI Engineer', skills: ['Python', 'FastAPI'] }]
      })
    });
    record(recRes.status === 200 && Array.isArray(recRes.body?.data?.jobs), `POST ${AI_URL}/api/ai/recommend-jobs`, `count=${recRes.body?.data?.jobs?.length}`);
  } catch (err) {
    record(false, `AI Service checks (${AI_URL})`, err.message);
  }

  // 3. Backend Checks + CORS + Auth + End-to-End Workflows
  let candidateToken = null;
  let recruiterToken = null;
  let createdJobId = null;
  let createdApplicationId = null;

  try {
    const beRoot = await fetchJson(`${BACKEND_URL}/`);
    record(beRoot.status === 200 && beRoot.body?.status === 'success', `GET ${BACKEND_URL}/`, `status=${beRoot.status}`);

    const beHealth = await fetchJson(`${BACKEND_URL}/api/health?deep=true`);
    record(
      beHealth.status === 200 && beHealth.body?.status === 'success' && beHealth.body?.aiService?.alive === true,
      `GET ${BACKEND_URL}/api/health?deep=true`,
      `db=${beHealth.body?.database}, aiAlive=${beHealth.body?.aiService?.alive}`
    );

    // CORS preflight check from FRONTEND_URL
    const corsRes = await fetch(`${BACKEND_URL}/api/jobs`, {
      method: 'OPTIONS',
      headers: {
        Origin: FRONTEND_URL,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'Authorization,Content-Type'
      }
    });
    const allowOrigin = corsRes.headers.get('access-control-allow-origin');
    record(
      corsRes.status >= 200 && corsRes.status < 300 && Boolean(allowOrigin),
      `OPTIONS ${BACKEND_URL}/api/jobs (CORS from ${FRONTEND_URL})`,
      `ACAO=${allowOrigin || 'missing'}`
    );

    // Public jobs & filters
    const jobsRes = await fetchJson(`${BACKEND_URL}/api/jobs`);
    record(jobsRes.status === 200 && Array.isArray(jobsRes.body?.jobs), `GET ${BACKEND_URL}/api/jobs`, `count=${jobsRes.body?.jobs?.length}`);

    const filtersRes = await fetchJson(`${BACKEND_URL}/api/jobs/filters`);
    record(filtersRes.status === 200 && filtersRes.body?.status === 'success', `GET ${BACKEND_URL}/api/jobs/filters`, `status=${filtersRes.status}`);

    // Register Recruiter & Candidate
    const recReg = await fetchJson(`${BACKEND_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test Recruiter', email: recruiterEmail, password, role: 'recruiter', companyName: 'CloudTest Inc' })
    });
    recruiterToken = recReg.body?.token;
    record(recReg.status === 201 && Boolean(recruiterToken), `POST ${BACKEND_URL}/api/auth/register (recruiter)`, `status=${recReg.status}`);

    const candReg = await fetchJson(`${BACKEND_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test Candidate', email: candidateEmail, password, role: 'candidate' })
    });
    candidateToken = candReg.body?.token;
    record(candReg.status === 201 && Boolean(candReg.body?.token), `POST ${BACKEND_URL}/api/auth/register (candidate)`, `status=${candReg.status}`);

    const candLogin = await fetchJson(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: candidateEmail, password })
    });
    candidateToken = candLogin.body?.token || candidateToken;
    record(candLogin.status === 200 && Boolean(candLogin.body?.token), `POST ${BACKEND_URL}/api/auth/login`, `status=${candLogin.status}`);

    const meRes = await fetchJson(`${BACKEND_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${candidateToken}` }
    });
    record(meRes.status === 200 && meRes.body?.user?.email === candidateEmail, `GET ${BACKEND_URL}/api/auth/me`, `email=${meRes.body?.user?.email}`);

    // Recruiter creates job
    const createJob = await fetchJson(`${BACKEND_URL}/api/recruiter/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${recruiterToken}` },
      body: JSON.stringify({
        title: 'Cloud Full Stack Engineer',
        company: 'CloudTest Inc',
        location: 'Remote',
        jobType: 'remote',
        experienceLevel: 'mid',
        description: 'Build cloud services with React, Node.js, Python, FastAPI, Docker, and AWS.',
        requirements: 'React.js, Node.js, Python, Docker, AWS',
        skills: ['React.js', 'Node.js', 'Python', 'Docker', 'AWS']
      })
    });
    createdJobId = createJob.body?.job?._id || createJob.body?.job?.id;
    record(createJob.status === 201 && Boolean(createdJobId), `POST ${BACKEND_URL}/api/recruiter/jobs`, `jobId=${createdJobId}`);

    // Candidate uploads resume -> backend -> remote AI service
    const form = new FormData();
    form.append('resume', new Blob([samplePdf], { type: 'application/pdf' }), 'sample_resume.pdf');
    const uploadRes = await fetch(`${BACKEND_URL}/api/candidate/resume/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidateToken}` },
      body: form
    });
    const uploadBody = await uploadRes.json();
    record(
      uploadRes.status === 201 && uploadBody?.aiService?.status === 'connected' && typeof uploadBody?.analysis?.atsScore === 'number',
      `POST ${BACKEND_URL}/api/candidate/resume/upload (connected to AI service)`,
      `aiStatus=${uploadBody?.aiService?.status}, atsScore=${uploadBody?.analysis?.atsScore}`
    );

    const candDash = await fetchJson(`${BACKEND_URL}/api/candidate/dashboard`, {
      headers: { Authorization: `Bearer ${candidateToken}` }
    });
    record(candDash.status === 200 && candDash.body?.status === 'success', `GET ${BACKEND_URL}/api/candidate/dashboard`, `status=${candDash.status}`);

    const candRecs = await fetchJson(`${BACKEND_URL}/api/candidate/jobs/recommended`, {
      headers: { Authorization: `Bearer ${candidateToken}` }
    });
    record(candRecs.status === 200 && Array.isArray(candRecs.body?.jobs), `GET ${BACKEND_URL}/api/candidate/jobs/recommended`, `count=${candRecs.body?.jobs?.length}`);

    if (createdJobId) {
      const compareRes = await fetchJson(`${BACKEND_URL}/api/candidate/jobs/${createdJobId}/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${candidateToken}` },
        body: JSON.stringify({})
      });
      record(compareRes.status === 200 && compareRes.body?.status === 'success', `POST ${BACKEND_URL}/api/candidate/jobs/${createdJobId}/compare`, `match=${compareRes.body?.comparison?.matchScore}`);

      const applyRes = await fetchJson(`${BACKEND_URL}/api/candidate/jobs/${createdJobId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${candidateToken}` },
        body: JSON.stringify({})
      });
      createdApplicationId = applyRes.body?.application?._id || applyRes.body?.application?.id;
      record(applyRes.status === 201 && Boolean(createdApplicationId), `POST ${BACKEND_URL}/api/candidate/jobs/${createdJobId}/apply`, `appId=${createdApplicationId}`);
    }

    const recDash = await fetchJson(`${BACKEND_URL}/api/recruiter/dashboard`, {
      headers: { Authorization: `Bearer ${recruiterToken}` }
    });
    record(recDash.status === 200 && recDash.body?.status === 'success', `GET ${BACKEND_URL}/api/recruiter/dashboard`, `status=${recDash.status}`);

    if (createdApplicationId) {
      const statusUpdate = await fetchJson(`${BACKEND_URL}/api/recruiter/applications/${createdApplicationId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${recruiterToken}` },
        body: JSON.stringify({ status: 'shortlisted', notes: 'Strong cloud & full stack match' })
      });
      record(statusUpdate.status === 200 && statusUpdate.body?.status === 'success', `PUT ${BACKEND_URL}/api/recruiter/applications/${createdApplicationId}/status`, `status=${statusUpdate.status}`);
    }

    if (createdJobId) {
      const delJob = await fetchJson(`${BACKEND_URL}/api/recruiter/jobs/${createdJobId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${recruiterToken}` }
      });
      record(delJob.status === 200, `DELETE ${BACKEND_URL}/api/recruiter/jobs/${createdJobId}`, `status=${delJob.status}`);
    }
  } catch (err) {
    record(false, `Backend checks (${BACKEND_URL})`, err.message);
  }

  console.log(`\nSummary: ${passed}/${total} API URL checks passed.\n`);
  process.exit(passed === total ? 0 : 1);
}

run();
