const http = require('http');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const app = require('./index');
const db = require('./config/db');
const { setAiServiceUrl, getAiServiceUrl } = require('./services/aiService');

const TEST_PORT = 5098;
const MOCK_AI_PORT = 8098;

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
const uploadFile = (reqPath, fieldName, filePathOrBuffer, fileName, mimeType = 'application/pdf', token = null) => {
  return new Promise((resolve, reject) => {
    const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
    let fileContent;

    if (Buffer.isBuffer(filePathOrBuffer)) {
      fileContent = filePathOrBuffer;
    } else if (filePathOrBuffer && fs.existsSync(filePathOrBuffer)) {
      fileContent = fs.readFileSync(filePathOrBuffer);
    } else {
      fileContent = Buffer.from('');
    }

    let payloadParts = [];

    if (fieldName) {
      const header = `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\nContent-Type: ${mimeType}\r\n\r\n`;
      const footer = `\r\n--${boundary}--\r\n`;
      payloadParts = [
        Buffer.from(header, 'utf-8'),
        fileContent,
        Buffer.from(footer, 'utf-8')
      ];
    } else {
      // Empty form data without file field
      payloadParts = [Buffer.from(`--${boundary}--\r\n`, 'utf-8')];
    }

    const payload = Buffer.concat(payloadParts);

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

// Start mock AI Service HTTP server
let receivedAiPayload = null;
const startMockAiServer = () => {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let bodyStr = '';
      req.on('data', (chunk) => {
        bodyStr += chunk;
      });
      req.on('end', () => {
        try {
          receivedAiPayload = JSON.parse(bodyStr);
        } catch (e) {
          receivedAiPayload = bodyStr;
        }

        if (req.url === '/health') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ status: 'ok', service: 'mock-ai-service' }));
        }

        // Mock AI parsing & scoring response
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            status: 'success',
            data: {
              atsScore: 94,
              rating: 'Excellent',
              breakdown: {
                skillsDensity: { score: 28, max: 30, feedback: 'Excellent skill coverage' },
                experienceAndImpact: { score: 24, max: 25, feedback: 'Strong measurable impact' },
                contactInfo: { score: 20, max: 20, feedback: 'Complete contact data' },
                structureAndFormat: { score: 22, max: 25, feedback: 'Clear ATS formatting' }
              },
              matchedSkills: ['JavaScript', 'TypeScript', 'React.js', 'Node.js', 'Python', 'FastAPI'],
              missingSkills: ['Kubernetes', 'Terraform'],
              recommendations: [
                'Add cloud infrastructure and container orchestration credentials.',
                'Highlight leadership of cross-functional engineering teams.'
              ],
              extractedText: 'Mock AI Service parsed resume text directly from file path.',
              parsedData: {
                skills: ['JavaScript', 'TypeScript', 'React.js', 'Node.js', 'Python', 'FastAPI'],
                contactInfo: { email: 'mock_candidate@test.com', phone: '+91-9988776655' }
              }
            }
          })
        );
      });
    });

    server.listen(MOCK_AI_PORT, () => {
      resolve(server);
    });
  });
};

// Main Step 12 Test Runner
const runStep12Tests = async () => {
  console.log('\n====================================================');
  console.log('Step 12 — Resume Upload, Multer & AI Service Test Suite');
  console.log('====================================================\n');

  console.log('🔄 Initializing database connection...');
  try {
    await db.connectDB();
  } catch (err) {
    console.log('⚠️ Database initialization error:', err.message);
  }

  const server = app.listen(TEST_PORT);
  const mockAiServer = await startMockAiServer();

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
    const candidateEmail = `step12_candidate_${timestamp}@test.com`;
    const password = 'Step12SecurePassword!';
    let token = '';

    // 1. Candidate Registration
    const regRes = await requestJson('POST', '/api/auth/register', {
      name: 'Priya Sharma',
      email: candidateEmail,
      password: password,
      role: 'candidate',
      phone: '+91-9123456789'
    });
    token = regRes.body?.token;
    assert(
      regRes.status === 201 && token,
      'Candidate Registration & JWT Generation',
      JSON.stringify(regRes.body)
    );

    // 2. Upload Valid PDF Resume (with local fallback)
    const samplePdfPath = path.join(__dirname, `sample_resume_${timestamp}.pdf`);
    const pdfDummyContent = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>
endobj
4 0 obj
<< /Length 120 >>
stream
BT
/F1 12 Tf
72 712 Td
(Priya Sharma - Senior Full Stack Engineer. Skills: React.js, Node.js, TypeScript, Python, Docker) Tj
ET
endstream
endobj
xref
0 5
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
0000000200 00000 n
trailer
<< /Size 5 /Root 1 0 R >>
startxref
370
%%EOF`;
    fs.writeFileSync(samplePdfPath, pdfDummyContent, 'utf-8');

    // Temporarily point to non-running port to test local fallback
    setAiServiceUrl('http://127.0.0.1:59998');

    const pdfUploadRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      samplePdfPath,
      'priya_sharma_resume.pdf',
      'application/pdf',
      token
    );

    assert(
      pdfUploadRes.status === 201 &&
        pdfUploadRes.body.status === 'success' &&
        pdfUploadRes.body.resume &&
        pdfUploadRes.body.resume.fileName === 'priya_sharma_resume.pdf' &&
        pdfUploadRes.body.analysis,
      'Upload Valid PDF Resume with Multer & Extract ATS Analysis',
      JSON.stringify(pdfUploadRes.body)
    );

    // Clean up temp file
    if (fs.existsSync(samplePdfPath)) fs.unlinkSync(samplePdfPath);

    // 3. Upload Valid DOCX Resume
    const sampleDocxPath = path.join(__dirname, `sample_resume_${timestamp}.docx`);
    const docxContent = `Priya Sharma\nEmail: ${candidateEmail}\nSkills: React.js, Node.js, Express.js, TypeScript, MySQL, Docker\nExperience: 4 years building web applications.`;
    fs.writeFileSync(sampleDocxPath, docxContent, 'utf-8');

    const docxUploadRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      sampleDocxPath,
      'priya_sharma_resume.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      token
    );

    assert(
      docxUploadRes.status === 201 &&
        docxUploadRes.body.status === 'success' &&
        docxUploadRes.body.resume.fileName === 'priya_sharma_resume.docx' &&
        docxUploadRes.body.resume.fileType.includes('wordprocessingml'),
      'Upload Valid DOCX Resume with Multer',
      JSON.stringify(docxUploadRes.body)
    );

    if (fs.existsSync(sampleDocxPath)) fs.unlinkSync(sampleDocxPath);

    // 4. File Type Validation: Reject Unsupported Extension (.exe)
    const badFilePath = path.join(__dirname, `bad_script_${timestamp}.exe`);
    fs.writeFileSync(badFilePath, 'binary-executable-content', 'utf-8');

    const badExtRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      badFilePath,
      'malicious_script.exe',
      'application/x-msdownload',
      token
    );

    assert(
      badExtRes.status === 400 &&
        badExtRes.body.status === 'fail' &&
        badExtRes.body.message.includes('Only PDF and DOCX files are allowed'),
      'File Type Validation: Reject Unsupported Extension (.exe)',
      JSON.stringify(badExtRes.body)
    );

    if (fs.existsSync(badFilePath)) fs.unlinkSync(badFilePath);

    // 5. File Type Validation: Reject Unsupported Image (.png)
    const badImgPath = path.join(__dirname, `avatar_${timestamp}.png`);
    fs.writeFileSync(badImgPath, 'fake-png-data', 'utf-8');

    const badImgRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      badImgPath,
      'profile_pic.png',
      'image/png',
      token
    );

    assert(
      badImgRes.status === 400 &&
        badImgRes.body.status === 'fail',
      'File Type Validation: Reject Image Files (.png)',
      JSON.stringify(badImgRes.body)
    );

    if (fs.existsSync(badImgPath)) fs.unlinkSync(badImgPath);

    // 6. File Size Validation: Reject File Exceeding 10MB Limit
    // Create an in-memory buffer of 11MB
    const oversizedBuffer = Buffer.alloc(11 * 1024 * 1024, 'a');
    const sizeLimitRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      oversizedBuffer,
      'huge_resume.pdf',
      'application/pdf',
      token
    );

    assert(
      sizeLimitRes.status === 400 &&
        sizeLimitRes.body.status === 'fail' &&
        (sizeLimitRes.body.code === 'LIMIT_FILE_SIZE' || sizeLimitRes.body.message.includes('limit')),
      'File Size Validation: Reject File Exceeding 10MB Limit',
      JSON.stringify(sizeLimitRes.body)
    );

    // 7. Missing File Validation: Reject Request with No File
    const noFileRes = await uploadFile(
      '/api/candidate/resume/upload',
      null,
      null,
      '',
      '',
      token
    );

    assert(
      noFileRes.status === 400 &&
        noFileRes.body.status === 'fail' &&
        noFileRes.body.code === 'MISSING_FILE',
      'Missing File Validation: Reject Request Without File',
      JSON.stringify(noFileRes.body)
    );

    // 8. Safe Storage & Path Traversal Prevention
    const traversalFilePath = path.join(__dirname, `traversal_${timestamp}.pdf`);
    fs.writeFileSync(traversalFilePath, '%PDF-1.4 test resume', 'utf-8');

    const traversalRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      traversalFilePath,
      '../../../../evil_path_traversal.pdf',
      'application/pdf',
      token
    );

    const storedPath = traversalRes.body?.resume?.filePath;
    const isSafeDestination =
      storedPath &&
      !storedPath.includes('..') &&
      storedPath.replace(/\\/g, '/').includes('uploads/resumes') &&
      fs.existsSync(storedPath);

    assert(
      traversalRes.status === 201 && isSafeDestination,
      'Safe Storage: Sanitize Filename & Neutralize Path Traversal Attacks',
      `Stored path: ${storedPath}`
    );

    if (fs.existsSync(traversalFilePath)) fs.unlinkSync(traversalFilePath);

    // 9. Send File Path to AI Service
    // Configure AI service URL to mock server
    setAiServiceUrl(`http://127.0.0.1:${MOCK_AI_PORT}`);
    receivedAiPayload = null;

    const aiResumePath = path.join(__dirname, `ai_test_${timestamp}.pdf`);
    fs.writeFileSync(aiResumePath, '%PDF-1.4 candidate resume for AI evaluation', 'utf-8');

    const aiUploadRes = await uploadFile(
      '/api/candidate/resume/upload',
      'resume',
      aiResumePath,
      'ai_evaluated_resume.pdf',
      'application/pdf',
      token
    );

    const aiServiceReceivedPath = receivedAiPayload?.filePath;
    const pathExistsOnDisk = aiServiceReceivedPath && fs.existsSync(aiServiceReceivedPath);

    assert(
      aiUploadRes.status === 201 &&
        aiUploadRes.body.aiService?.status === 'connected' &&
        aiUploadRes.body.analysis?.atsScore === 94 &&
        pathExistsOnDisk,
      'Send Stored File Path to AI Service & Consume AI Service Response',
      `Sent Path: ${aiServiceReceivedPath}, Score: ${aiUploadRes.body.analysis?.atsScore}`
    );

    if (fs.existsSync(aiResumePath)) fs.unlinkSync(aiResumePath);

    // 10. Verify Latest Resume Retrieval Reflects Uploaded File
    const getResumeRes = await requestJson('GET', '/api/candidate/resume', null, token);
    assert(
      getResumeRes.status === 200 &&
        getResumeRes.body.status === 'success' &&
        getResumeRes.body.resume?.fileName === 'ai_evaluated_resume.pdf',
      'Retrieve Active Candidate Resume via GET /api/candidate/resume',
      JSON.stringify(getResumeRes.body)
    );

    // 11. Verify Resume Analysis Retrieval Reflects AI Scoring
    const getAnalysisRes = await requestJson('GET', '/api/candidate/resume/analysis', null, token);
    assert(
      getAnalysisRes.status === 200 &&
        getAnalysisRes.body.status === 'success' &&
        getAnalysisRes.body.analysis?.atsScore === 94 &&
        getAnalysisRes.body.analysis?.matchedSkills.includes('React.js'),
      'Retrieve Active Resume Analysis via GET /api/candidate/resume/analysis',
      JSON.stringify(getAnalysisRes.body)
    );

    console.log('\n====================================================');
    console.log(`Results: ${passedTests}/${totalTests} tests passed successfully!`);
    console.log('====================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 Step 12 Resume Upload, Multer & AI Service features verified successfully!\n');
    } else {
      console.error('⚠️ Some tests failed. Please review the output above.\n');
    }
  } catch (error) {
    console.error('Fatal Test Execution Error:', error);
  } finally {
    server.close();
    mockAiServer.close();
    setTimeout(() => process.exit(passedTests === totalTests ? 0 : 1), 500);
  }
};

runStep12Tests();
