const http = require('http');
const path = require('path');
const fs = require('fs');
const {
  extractSkills,
  extractEducation,
  extractExperience,
  extractResumeEntities,
  SKILLS_DICTIONARY,
  CANONICAL_SKILLS
} = require('./utils/skillExtractor');
const { parseResume } = require('./utils/resumeParser');
const {
  extractSkillsFromResume,
  setAiServiceUrl,
  getAiServiceUrl
} = require('./services/aiService');

const MOCK_AI_PORT = 8097;

const runStep15Tests = async () => {
  console.log('\n====================================================');
  console.log('Step 15 — Skill Extraction & NLP Entity Matcher Test Suite');
  console.log('====================================================\n');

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

  let mockServer = null;

  try {
    // -----------------------------------------------------------
    // 1. Structured JSON Output matching Step 15 Specification
    // -----------------------------------------------------------
    const sampleSnippet = `
      Priya Sharma
      priya.sharma@example.com

      Skills: Python, SQL, React
      Education:
      B.Tech in Computer Science and Engineering
    `;
    const extractedData = extractResumeEntities(sampleSnippet);

    assert(
      Array.isArray(extractedData.skills) &&
        Array.isArray(extractedData.education) &&
        Array.isArray(extractedData.experience),
      'Output Structure: Returns JSON with skills, education, and experience arrays',
      JSON.stringify(extractedData)
    );

    assert(
      extractedData.skills.includes('Python') &&
        extractedData.skills.includes('SQL') &&
        extractedData.skills.includes('React'),
      'Extract Exact Specified Skills: ["Python", "SQL", "React"]',
      JSON.stringify(extractedData.skills)
    );

    assert(
      extractedData.education.includes('B.Tech') && extractedData.education.length === 1,
      'Extract Exact Specified Education: ["B.Tech"]',
      JSON.stringify(extractedData.education)
    );

    assert(
      extractedData.experience.length === 0,
      'Extract Exact Specified Experience: [] (Empty array for fresher)',
      JSON.stringify(extractedData.experience)
    );

    // -----------------------------------------------------------
    // 2. Technical Skills Categories
    // -----------------------------------------------------------
    const techText = `
      Programming Languages: JavaScript, TypeScript, Python, Java, C++, C#, Go, Rust
      Frontend: React.js, Next.js, Vue.js, Angular, Tailwind CSS, Redux
      Backend: Node.js, Express.js, FastAPI, Spring Boot, GraphQL, Microservices
      Databases: PostgreSQL, MongoDB, Redis, Elasticsearch
      DevOps & Cloud: AWS, Docker, Kubernetes, CI/CD, Terraform, Linux, Git
      AI & Data: Machine Learning, NLP, PyTorch, Pandas, Scikit-Learn
    `;
    const techSkills = extractSkills(techText);

    const requiredTech = [
      'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust',
      'React.js', 'Next.js', 'Vue.js', 'Angular', 'Tailwind CSS', 'Redux',
      'Node.js', 'Express.js', 'FastAPI', 'Spring Boot', 'GraphQL', 'Microservices',
      'PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch',
      'AWS', 'Docker', 'Kubernetes', 'CI/CD', 'Terraform', 'Linux', 'Git',
      'Machine Learning', 'NLP', 'PyTorch', 'Pandas', 'Scikit-Learn'
    ];

    const missingTech = requiredTech.filter((s) => !techSkills.includes(s));
    assert(
      missingTech.length === 0,
      'Extract Technical Skills Across All Primary Tech Categories',
      missingTech.length > 0 ? `Missing: ${missingTech.join(', ')}` : ''
    );

    // -----------------------------------------------------------
    // 3. Relevant Professional & Engineering Skills
    // -----------------------------------------------------------
    const profText = `
      Methodologies: Agile, Scrum, Kanban, Jira
      Engineering: System Design, OOP, Test-Driven Development (TDD), Unit Testing, Code Review, Problem Solving
    `;
    const profSkills = extractSkills(profText);
    assert(
      profSkills.includes('Agile') &&
        profSkills.includes('Scrum') &&
        profSkills.includes('System Design') &&
        profSkills.includes('TDD') &&
        profSkills.includes('Unit Testing') &&
        profSkills.includes('Code Review') &&
        profSkills.includes('Problem Solving'),
      'Extract Relevant Professional and Engineering Practices',
      JSON.stringify(profSkills)
    );

    // -----------------------------------------------------------
    // 4. Special Characters and Boundary Symbols (C++, C#, .NET, CI/CD)
    // -----------------------------------------------------------
    const symbolText = 'Proficient in C++, C#, and .NET framework with automated CI/CD workflows.';
    const symbolSkills = extractSkills(symbolText);
    assert(
      symbolSkills.includes('C++') &&
        symbolSkills.includes('C#') &&
        symbolSkills.includes('.NET') &&
        symbolSkills.includes('CI/CD'),
      'Correctly Match Symbol-Based Skills (C++, C#, .NET, CI/CD)',
      JSON.stringify(symbolSkills)
    );

    // -----------------------------------------------------------
    // 5. Ambiguous Short Words Safeguard
    // -----------------------------------------------------------
    const negativeShort = 'We plan to go to the market and will run some errands.';
    const negativeSkills = extractSkills(negativeShort);
    assert(
      !negativeSkills.includes('Go'),
      'Ambiguous Word Filter: Do Not Falsely Extract "go" Verb as Go Language',
      JSON.stringify(negativeSkills)
    );

    const positiveShort = 'Languages: Go, Python, and Rust.';
    const positiveSkills = extractSkills(positiveShort);
    assert(
      positiveSkills.includes('Go'),
      'Ambiguous Word Filter: Correctly Extract "Go" in Technical Skills Context',
      JSON.stringify(positiveSkills)
    );

    // -----------------------------------------------------------
    // 6. Education Extraction: Multiple Degrees & Abbreviations
    // -----------------------------------------------------------
    const eduText = `
      Education
      - Bachelor of Technology in Computer Science (B.Tech)
      - Master of Science in Data Science (M.S.)
      - Ph.D in Artificial Intelligence
    `;
    const degrees = extractEducation(eduText);
    assert(
      degrees.includes('B.Tech') && degrees.includes('M.S.') && degrees.includes('Ph.D'),
      'Extract Degrees (B.Tech, M.S., Ph.D) with Canonical Normalization',
      JSON.stringify(degrees)
    );

    // -----------------------------------------------------------
    // 7. Experience Extraction: Detailed Roles from Resume
    // -----------------------------------------------------------
    const expResume = `
      Alex Mercer
      Work Experience
      Senior Backend Engineer at CloudScale (2020 - Present)
      - Architected RESTful microservices using Node.js and PostgreSQL.
      - Reduced latency by 50%.
      Software Engineer at TechCorp (2018 - 2020)
      - Built REST APIs.
      Education
      B.S. in Computer Science
    `;
    const expData = extractResumeEntities(expResume);
    assert(
      expData.experience.length >= 1 &&
        expData.experience.some((r) => r.includes('CloudScale')),
      'Extract Work Experience Roles and Companies from Resume',
      JSON.stringify(expData.experience)
    );

    // -----------------------------------------------------------
    // 8. Full parseResume Integration with PDF File
    // -----------------------------------------------------------
    const samplePdfPath = path.join(__dirname, 'sample_valid_resume.pdf');
    const parsedPdf = await parseResume(samplePdfPath, 'application/pdf');
    assert(
      parsedPdf.parsedData.skills.length >= 4 &&
        parsedPdf.parsedData.education.includes('B.Tech') &&
        parsedPdf.parsedData.contactInfo.email === 'priya.sharma@example.com',
      'Integration: parseResume Correctly Populates skills, education, experience for PDF',
      JSON.stringify(parsedPdf.parsedData)
    );

    // -----------------------------------------------------------
    // 9. Full parseResume Integration with DOCX File
    // -----------------------------------------------------------
    const sampleDocxPath = path.join(__dirname, 'sample_valid_resume.docx');
    const parsedDocx = await parseResume(
      sampleDocxPath,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    assert(
      parsedDocx.parsedData.skills.includes('Node.js') &&
        parsedDocx.parsedData.skills.includes('PostgreSQL') &&
        parsedDocx.parsedData.education.includes('B.S.') &&
        parsedDocx.parsedData.experience.length >= 1,
      'Integration: parseResume Correctly Populates skills, education, experience for DOCX',
      JSON.stringify(parsedDocx.parsedData)
    );

    // -----------------------------------------------------------
    // 10. aiService.extractSkillsFromResume (Local Fallback Mode)
    // -----------------------------------------------------------
    const fallbackResult = await extractSkillsFromResume(sampleSnippet);
    assert(
      fallbackResult.success &&
        fallbackResult.source === 'local-fallback' &&
        fallbackResult.skills.includes('Python') &&
        fallbackResult.education.includes('B.Tech') &&
        fallbackResult.experience.length === 0,
      'AI Service: extractSkillsFromResume Works via Local Fallback When AI Service Offline',
      JSON.stringify(fallbackResult)
    );

    // -----------------------------------------------------------
    // 11. aiService.extractSkillsFromResume (Connected Microservice Mode)
    // -----------------------------------------------------------
    const originalAiUrl = getAiServiceUrl();
    mockServer = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        if (req.url === '/api/ai/extract-skills' && req.method === 'POST') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              status: 'success',
              data: {
                skills: ['Python', 'SQL', 'React'],
                education: ['B.Tech'],
                experience: []
              }
            })
          );
        } else {
          res.writeHead(404);
          res.end();
        }
      });
    });

    await new Promise((resolve) => mockServer.listen(MOCK_AI_PORT, '127.0.0.1', resolve));
    setAiServiceUrl(`http://127.0.0.1:${MOCK_AI_PORT}`);

    const connectedResult = await extractSkillsFromResume('Mock resume input text');
    assert(
      connectedResult.success &&
        connectedResult.source === 'ai-service' &&
        JSON.stringify(connectedResult.skills) === JSON.stringify(['Python', 'SQL', 'React']) &&
        JSON.stringify(connectedResult.education) === JSON.stringify(['B.Tech']) &&
        JSON.stringify(connectedResult.experience) === JSON.stringify([]),
      'AI Service: extractSkillsFromResume Consumes Microservice Response When Connected',
      JSON.stringify(connectedResult)
    );

    setAiServiceUrl(originalAiUrl);

    console.log('\n====================================================');
    console.log(`Results: ${passedTests}/${totalTests} tests passed successfully!`);
    console.log('====================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 Step 15 Skill Extraction & NLP Matcher verified successfully!\n');
    } else {
      console.error('⚠️ Some tests failed. Please review the output above.\n');
    }
  } catch (err) {
    console.error('Fatal Test Execution Error:', err);
  } finally {
    if (mockServer) {
      await new Promise((resolve) => mockServer.close(resolve));
    }
    process.exit(passedTests === totalTests ? 0 : 1);
  }
};

runStep15Tests();
