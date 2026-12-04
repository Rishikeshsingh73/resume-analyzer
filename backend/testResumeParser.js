const fs = require('fs');
const path = require('path');
const {
  extractTextFromFile,
  extractTextFromPdf,
  extractTextFromDocx,
  cleanResumeText,
  normalizeWhitespace,
  normalizeUnicodeCharacters,
  removeUnnecessaryCharacters,
  extractContactInfo,
  extractSkills,
  extractSections,
  parseResume
} = require('./utils/resumeParser');

const runStep14Tests = async () => {
  console.log('\n====================================================');
  console.log('Step 14 — Resume Parsing & Text Normalization Test Suite');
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

  const timestamp = Date.now();
  const tempFiles = [];

  try {
    // -----------------------------------------------------------
    // 1. Unnecessary Characters & Control Char Removal
    // -----------------------------------------------------------
    const rawDirtyText = 'Alex\x00Morgan\x08—\u200BSoftware\uFFFDDeveloper\x1F\uE005.';
    const strippedText = removeUnnecessaryCharacters(rawDirtyText);
    assert(
      !strippedText.includes('\x00') &&
        !strippedText.includes('\x08') &&
        !strippedText.includes('\u200B') &&
        !strippedText.includes('\uFFFD') &&
        !strippedText.includes('\x1F') &&
        !strippedText.includes('\uE005') &&
        strippedText.includes('Alex') &&
        strippedText.includes('Morgan') &&
        strippedText.includes('SoftwareDeveloper.'),
      'Remove Unnecessary Characters (Control Chars, Zero-Width, Replacement, Private Use)',
      `Output: "${strippedText}"`
    );

    // -----------------------------------------------------------
    // 2. Unicode Punctuation & Quotes Normalization
    // -----------------------------------------------------------
    const smartQuotesText = '“Senior Engineer” at ‘TechCorp’ — 2022–2026…';
    const normPunct = normalizeUnicodeCharacters(smartQuotesText);
    assert(
      normPunct.includes('"Senior Engineer"') &&
        normPunct.includes("'TechCorp'") &&
        normPunct.includes('- 2022-2026...'),
      'Normalize Unicode Quotes, Hyphens, and Ellipses to Standard ASCII',
      `Output: "${normPunct}"`
    );

    // -----------------------------------------------------------
    // 3. Bullet Point Normalization (List Items vs Inline Separators)
    // -----------------------------------------------------------
    const bulletText = '• Built distributed microservices\n● Reduced API latency by 35%\n▪ Mentored junior developers\nSkills: Python • React.js • Docker';
    const normBullets = normalizeUnicodeCharacters(bulletText);
    const bulletLines = normBullets.split('\n');
    assert(
      bulletLines[0].startsWith('- Built') &&
        bulletLines[1].startsWith('- Reduced') &&
        bulletLines[2].startsWith('- Mentored') &&
        bulletLines[3].includes('Python | React.js | Docker'),
      'Normalize Bullet Points to Standard List Markers and Inline Separators',
      `Output:\n${normBullets}`
    );

    // -----------------------------------------------------------
    // 4. Whitespace Normalization (Tabs, Spaces, Excessive Newlines)
    // -----------------------------------------------------------
    const messyWhitespace = '   Priya   Sharma   \t\t\t\r\n\r\n\r\n\r\n   Full   Stack   Engineer   \n\n\n\nSkills:   Node.js,   React.js   \t';
    const normSpace = normalizeWhitespace(messyWhitespace);
    assert(
      normSpace === 'Priya Sharma\n\nFull Stack Engineer\n\nSkills: Node.js, React.js',
      'Normalize Whitespace (Tabs to Spaces, Collapse Multiple Spaces, Collapse Excessive Newlines)',
      `Output:\n${JSON.stringify(normSpace)}`
    );

    // -----------------------------------------------------------
    // 5. Full Clean Resume Text Pipeline
    // -----------------------------------------------------------
    const complexResumeSnippet = `
        PRIYA SHARMA   \t\t
        Senior Full Stack Engineer \x00\x08

        • Built scalable cloud services using Python, FastAPI & React.js.\u200B
        ● Improved query latency by 45% using Redis caching.\x07
        ▪ Mentored 5 junior engineers and led sprint planning.


        \n\n\n\n
        Skills: “Docker”, ‘Kubernetes’, SQL — CI/CD…
    `;
    const cleanedSnippet = cleanResumeText(complexResumeSnippet);
    assert(
      cleanedSnippet.includes('PRIYA SHARMA\nSenior Full Stack Engineer') &&
        cleanedSnippet.includes('- Built scalable cloud services') &&
        cleanedSnippet.includes('- Improved query latency by 45%') &&
        cleanedSnippet.includes('"Docker"') &&
        cleanedSnippet.includes("'Kubernetes'") &&
        cleanedSnippet.includes('- CI/CD...') &&
        !cleanedSnippet.includes('\t') &&
        !cleanedSnippet.includes('\x00') &&
        !cleanedSnippet.includes('\u200B'),
      'End-to-End cleanResumeText Pipeline Integration',
      `Output:\n${cleanedSnippet}`
    );

    // -----------------------------------------------------------
    // 6. PDF Parser — Valid Multi-Page/Single-Page PDF File Extraction
    // -----------------------------------------------------------
    const validPdfPath = path.join(__dirname, 'sample_valid_resume.pdf');
    const pdfExtractedText = await extractTextFromPdf(validPdfPath);
    assert(
      typeof pdfExtractedText === 'string' &&
        pdfExtractedText.length > 50 &&
        pdfExtractedText.includes('Priya Sharma') &&
        pdfExtractedText.includes('priya.sharma@example.com') &&
        pdfExtractedText.includes('React.js') &&
        pdfExtractedText.includes('Docker'),
      'PDF Parser: Extract and Normalize Text from Valid PDF File',
      `Extracted: "${pdfExtractedText.substring(0, 100)}..."`
    );

    // -----------------------------------------------------------
    // 7. PDF Parser — In-Memory Buffer Extraction
    // -----------------------------------------------------------
    const pdfBuffer = fs.readFileSync(validPdfPath);
    const pdfBufferText = await extractTextFromPdf(pdfBuffer);
    assert(
      pdfBufferText.includes('Priya Sharma') &&
        pdfBufferText.includes('React.js') &&
        pdfBufferText.includes('priya.sharma@example.com'),
      'PDF Parser: Extract and Normalize Text from In-Memory Buffer',
      `Extracted: "${pdfBufferText.substring(0, 100)}..."`
    );

    // -----------------------------------------------------------
    // 8. DOCX Parser — Binary .docx Document Extraction (Mammoth)
    // -----------------------------------------------------------
    const validDocxPath = path.join(__dirname, 'sample_valid_resume.docx');
    const docxExtractedText = await extractTextFromDocx(validDocxPath);
    assert(
      typeof docxExtractedText === 'string' &&
        docxExtractedText.includes('Alex Mercer') &&
        docxExtractedText.includes('alex.mercer@test.com') &&
        docxExtractedText.includes('Node.js') &&
        docxExtractedText.includes('PostgreSQL'),
      'DOCX Parser: Extract and Normalize Text from DOCX Document (Paragraphs & Tables)',
      `Extracted: "${docxExtractedText.substring(0, 120)}..."`
    );

    // -----------------------------------------------------------
    // 9. DOCX Parser — Plain-Text Pseudo-DOCX Fallback Extraction
    // -----------------------------------------------------------
    const mockDocxPath = path.join(__dirname, `mock_resume_${timestamp}.docx`);
    const mockDocxContent = `John Doe\nEmail: john.doe@mocktest.com\nSkills: Python, Django, PostgreSQL\nExperience: 3 years building web apps.`;
    fs.writeFileSync(mockDocxPath, mockDocxContent, 'utf-8');
    tempFiles.push(mockDocxPath);

    const mockDocxExtracted = await extractTextFromDocx(mockDocxPath);
    assert(
      mockDocxExtracted.includes('John Doe') &&
        mockDocxExtracted.includes('john.doe@mocktest.com') &&
        mockDocxExtracted.includes('Python'),
      'DOCX Parser: Graceful Fallback for Non-Zipped / Mock DOCX Files',
      `Extracted: "${mockDocxExtracted.substring(0, 100)}..."`
    );

    // -----------------------------------------------------------
    // 10. extractTextFromFile Unified Router (PDF, DOCX, TXT)
    // -----------------------------------------------------------
    const filePdfText = await extractTextFromFile(validPdfPath, 'application/pdf');
    const fileDocxText = await extractTextFromFile(
      validDocxPath,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    assert(
      filePdfText.includes('Priya Sharma') && fileDocxText.includes('Alex Mercer'),
      'Unified extractTextFromFile: Correctly Route PDF and DOCX Files',
      `PDF: ${filePdfText.length} chars, DOCX: ${fileDocxText.length} chars`
    );

    // -----------------------------------------------------------
    // 9. Contact Info and Skills Extraction from Normalized Text
    // -----------------------------------------------------------
    const contacts = extractContactInfo(docxExtractedText);
    assert(
      contacts.email === 'alex.mercer@test.com' &&
        contacts.phone &&
        contacts.phone.includes('555') &&
        contacts.linkedin === 'https://linkedin.com/in/alex-mercer',
      'Extract Contact Info (Email, Phone, LinkedIn) from Normalized Text',
      JSON.stringify(contacts)
    );

    const skills = extractSkills(docxExtractedText);
    assert(
      skills.includes('Node.js') &&
        skills.includes('Express.js') &&
        skills.includes('PostgreSQL') &&
        skills.includes('Redis') &&
        skills.includes('Docker'),
      'Extract Recognized Skills from Normalized Text',
      JSON.stringify(skills)
    );

    // -----------------------------------------------------------
    // 13. Full parseResume Integration Workflow
    // -----------------------------------------------------------
    const parsedResume = await parseResume(validDocxPath, 'application/docx');
    assert(
      parsedResume.extractedText &&
        parsedResume.parsedData &&
        parsedResume.parsedData.contactInfo.email === 'alex.mercer@test.com' &&
        parsedResume.parsedData.skills.length >= 4 &&
        parsedResume.parsedData.experience.length >= 1,
      'Full parseResume Workflow: Clean Text, Contacts, Skills, and Sections',
      JSON.stringify(parsedResume.parsedData)
    );

    // -----------------------------------------------------------
    // 14. Error Handling: Non-Existent File
    // -----------------------------------------------------------
    let errorCaught = false;
    try {
      await extractTextFromFile('non_existent_file_path_12345.pdf');
    } catch (err) {
      errorCaught = err.message.includes('File not found');
    }
    assert(
      errorCaught,
      'Error Handling: Gracefully Throw on Non-Existent File Path'
    );

    console.log('\n====================================================');
    console.log(`Results: ${passedTests}/${totalTests} tests passed successfully!`);
    console.log('====================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 Step 14 Resume Parsing & Normalization verified successfully!\n');
    } else {
      console.error('⚠️ Some tests failed. Please review the output above.\n');
    }
  } catch (err) {
    console.error('Fatal Test Execution Error:', err);
  } finally {
    // Clean up temporary test files
    tempFiles.forEach((file) => {
      try {
        if (fs.existsSync(file)) fs.unlinkSync(file);
      } catch (e) {
        // ignore
      }
    });
    process.exit(passedTests === totalTests ? 0 : 1);
  }
};

runStep14Tests();
