/**
 * Skill extraction and resume entity extraction module for Node.js backend.
 * Extracts technical and relevant professional skills, academic degrees, and work experience.
 * Returns structured JSON:
 * {
 *   skills: ["Python", "SQL", "React"],
 *   education: ["B.Tech"],
 *   experience: []
 * }
 */

// Categorized Skills Dictionary
const SKILLS_DICTIONARY = [
  // Programming Languages
  'python', 'javascript', 'typescript', 'java', 'c++', 'cpp', 'c#', 'csharp',
  'golang', 'go', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'dart', 'scala',
  'r', 'perl', 'bash', 'shell', 'powershell', 'sql', 'html', 'html5', 'css', 'css3',

  // Frontend Frameworks & Libraries
  'react', 'react.js', 'reactjs', 'next.js', 'nextjs', 'vue', 'vue.js', 'vuejs',
  'angular', 'angularjs', 'svelte', 'redux', 'tailwind', 'tailwind css', 'tailwindcss',
  'bootstrap', 'sass', 'scss', 'webpack', 'vite', 'jquery',

  // Backend Frameworks & Runtimes
  'node.js', 'node', 'nodejs', 'express', 'express.js', 'expressjs', 'fastapi',
  'flask', 'django', 'spring', 'spring boot', 'springboot', 'asp.net', '.net',
  'dotnet', 'ruby on rails', 'rails', 'nestjs', 'laravel', 'graphql', 'rest',
  'rest api', 'restful apis', 'restful', 'microservices', 'grpc', 'celery',
  'rabbitmq', 'kafka',

  // Databases & Caching
  'mysql', 'postgresql', 'postgres', 'mongodb', 'mongo', 'redis', 'sqlite',
  'oracle', 'cassandra', 'dynamodb', 'elasticsearch', 'prisma', 'mongoose',
  'supabase', 'firebase',

  // Cloud & DevOps
  'docker', 'kubernetes', 'k8s', 'aws', 'amazon web services', 'azure',
  'microsoft azure', 'gcp', 'google cloud', 'ci/cd', 'cicd', 'jenkins',
  'github actions', 'gitlab ci', 'terraform', 'ansible', 'linux', 'unix',
  'git', 'github', 'gitlab', 'nginx', 'prometheus', 'grafana',

  // AI / ML / Data Science
  'machine learning', 'deep learning', 'artificial intelligence', 'ai', 'nlp',
  'natural language processing', 'computer vision', 'large language models',
  'llm', 'llms', 'generative ai', 'genai', 'pytorch', 'tensorflow', 'keras',
  'scikit-learn', 'sklearn', 'pandas', 'numpy', 'spacy', 'langchain',
  'data analysis', 'data science', 'tableau', 'power bi',

  // Engineering & Professional Skills
  'agile', 'scrum', 'kanban', 'jira', 'system design', 'oop',
  'object-oriented programming', 'tdd', 'test-driven development',
  'unit testing', 'integration testing', 'code review', 'problem solving',
  'project management', 'team leadership', 'collaboration', 'sdlc'
];

// Canonical mapping from keyword variations to display name
const CANONICAL_SKILLS = {
  // Languages
  'python': 'Python',
  'javascript': 'JavaScript',
  'typescript': 'TypeScript',
  'java': 'Java',
  'c++': 'C++',
  'cpp': 'C++',
  'c#': 'C#',
  'csharp': 'C#',
  'golang': 'Go',
  'go': 'Go',
  'rust': 'Rust',
  'ruby': 'Ruby',
  'php': 'PHP',
  'swift': 'Swift',
  'kotlin': 'Kotlin',
  'dart': 'Dart',
  'scala': 'Scala',
  'r': 'R',
  'perl': 'Perl',
  'bash': 'Bash',
  'shell': 'Shell Scripting',
  'powershell': 'PowerShell',
  'sql': 'SQL',
  'html': 'HTML/CSS',
  'html5': 'HTML/CSS',
  'css': 'HTML/CSS',
  'css3': 'HTML/CSS',

  // Frontend
  'react': 'React',
  'react.js': 'React.js',
  'reactjs': 'React.js',
  'next.js': 'Next.js',
  'nextjs': 'Next.js',
  'vue': 'Vue.js',
  'vue.js': 'Vue.js',
  'vuejs': 'Vue.js',
  'angular': 'Angular',
  'angularjs': 'Angular',
  'svelte': 'Svelte',
  'redux': 'Redux',
  'tailwind': 'Tailwind CSS',
  'tailwind css': 'Tailwind CSS',
  'tailwindcss': 'Tailwind CSS',
  'bootstrap': 'Bootstrap',
  'sass': 'SASS',
  'scss': 'SASS',
  'webpack': 'Webpack',
  'vite': 'Vite',
  'jquery': 'jQuery',

  // Backend
  'node.js': 'Node.js',
  'node': 'Node.js',
  'nodejs': 'Node.js',
  'express': 'Express.js',
  'express.js': 'Express.js',
  'expressjs': 'Express.js',
  'fastapi': 'FastAPI',
  'flask': 'Flask',
  'django': 'Django',
  'spring': 'Spring Boot',
  'spring boot': 'Spring Boot',
  'springboot': 'Spring Boot',
  'asp.net': 'ASP.NET',
  '.net': '.NET',
  'dotnet': '.NET',
  'ruby on rails': 'Ruby on Rails',
  'rails': 'Ruby on Rails',
  'nestjs': 'NestJS',
  'laravel': 'Laravel',
  'graphql': 'GraphQL',
  'rest': 'RESTful APIs',
  'rest api': 'RESTful APIs',
  'restful apis': 'RESTful APIs',
  'restful': 'RESTful APIs',
  'microservices': 'Microservices',
  'grpc': 'gRPC',
  'celery': 'Celery',
  'rabbitmq': 'RabbitMQ',
  'kafka': 'Kafka',

  // Databases
  'mysql': 'MySQL',
  'postgresql': 'PostgreSQL',
  'postgres': 'PostgreSQL',
  'mongodb': 'MongoDB',
  'mongo': 'MongoDB',
  'redis': 'Redis',
  'sqlite': 'SQLite',
  'oracle': 'Oracle DB',
  'cassandra': 'Cassandra',
  'dynamodb': 'DynamoDB',
  'elasticsearch': 'Elasticsearch',
  'prisma': 'Prisma',
  'mongoose': 'Mongoose',
  'supabase': 'Supabase',
  'firebase': 'Firebase',

  // Cloud & DevOps
  'docker': 'Docker',
  'kubernetes': 'Kubernetes',
  'k8s': 'Kubernetes',
  'aws': 'AWS',
  'amazon web services': 'AWS',
  'azure': 'Azure',
  'microsoft azure': 'Azure',
  'gcp': 'GCP',
  'google cloud': 'GCP',
  'ci/cd': 'CI/CD',
  'cicd': 'CI/CD',
  'jenkins': 'Jenkins',
  'github actions': 'GitHub Actions',
  'gitlab ci': 'GitLab CI',
  'terraform': 'Terraform',
  'ansible': 'Ansible',
  'linux': 'Linux',
  'unix': 'Unix',
  'git': 'Git',
  'github': 'GitHub',
  'gitlab': 'GitLab',
  'nginx': 'Nginx',
  'prometheus': 'Prometheus',
  'grafana': 'Grafana',

  // AI & Data
  'machine learning': 'Machine Learning',
  'deep learning': 'Deep Learning',
  'artificial intelligence': 'AI',
  'ai': 'AI',
  'nlp': 'NLP',
  'natural language processing': 'NLP',
  'computer vision': 'Computer Vision',
  'large language models': 'LLMs',
  'llm': 'LLMs',
  'llms': 'LLMs',
  'generative ai': 'Generative AI',
  'genai': 'Generative AI',
  'pytorch': 'PyTorch',
  'tensorflow': 'TensorFlow',
  'keras': 'Keras',
  'scikit-learn': 'Scikit-Learn',
  'sklearn': 'Scikit-Learn',
  'pandas': 'Pandas',
  'numpy': 'NumPy',
  'spacy': 'spaCy',
  'langchain': 'LangChain',
  'data analysis': 'Data Analysis',
  'data science': 'Data Science',
  'tableau': 'Tableau',
  'power bi': 'Power BI',

  // Professional & Soft Skills
  'agile': 'Agile',
  'scrum': 'Scrum',
  'kanban': 'Kanban',
  'jira': 'Jira',
  'system design': 'System Design',
  'oop': 'OOP',
  'object-oriented programming': 'OOP',
  'tdd': 'TDD',
  'test-driven development': 'TDD',
  'unit testing': 'Unit Testing',
  'integration testing': 'Integration Testing',
  'code review': 'Code Review',
  'problem solving': 'Problem Solving',
  'project management': 'Project Management',
  'team leadership': 'Team Leadership',
  'collaboration': 'Collaboration',
  'sdlc': 'SDLC'
};

// Ambiguous words that need case-sensitivity or boundary verification
const AMBIGUOUS_WORDS = new Set(['go', 'c', 'r', 'ai', 'ml']);

// Academic degree patterns mapped to standard abbreviations
const DEGREE_PATTERNS = [
  { regex: /\b(?:Bachelor\s+of\s+Technology|B\.?\s*Tech(?:\.|\b)|BTech\b)/i, canonical: 'B.Tech' },
  { regex: /\b(?:Bachelor\s+of\s+Engineering|B\.?\s*E(?:\.|\b)|BEng\b)/i, canonical: 'B.E.' },
  { regex: /\b(?:Bachelor\s+of\s+Science|B\.?\s*S(?:\.|\b)|BSc\b|B\.?\s*Sc(?:\.|\b))/i, canonical: 'B.S.' },
  { regex: /\b(?:Bachelor\s+of\s+Computer\s+Applications|BCA\b)/i, canonical: 'BCA' },
  { regex: /\b(?:Bachelor\s+of\s+Business\s+Administration|BBA\b)/i, canonical: 'BBA' },
  { regex: /\b(?:Bachelor\s+of\s+Arts|B\.?\s*A(?:\.|\b))/i, canonical: 'B.A.' },
  { regex: /\b(?:Master\s+of\s+Technology|M\.?\s*Tech(?:\.|\b)|MTech\b)/i, canonical: 'M.Tech' },
  { regex: /\b(?:Master\s+of\s+Engineering|M\.?\s*E(?:\.|\b)|MEng\b)/i, canonical: 'M.E.' },
  { regex: /\b(?:Master\s+of\s+Science|M\.?\s*S(?:\.|\b)|MSc\b|M\.?\s*Sc(?:\.|\b))/i, canonical: 'M.S.' },
  { regex: /\b(?:Master\s+of\s+Computer\s+Applications|MCA\b)/i, canonical: 'MCA' },
  { regex: /\b(?:Master\s+of\s+Business\s+Administration|MBA\b)/i, canonical: 'MBA' },
  { regex: /\b(?:Master\s+of\s+Arts|M\.?\s*A(?:\.|\b))/i, canonical: 'M.A.' },
  { regex: /\b(?:Ph\.?\s*D(?:\.|\b)|Doctor\s+of\s+Philosophy|Doctorate\b)/i, canonical: 'Ph.D' },
  { regex: /\b(?:Associate\s+Degree|Associate\s+of\s+Science|Associate\s+of\s+Arts)\b/i, canonical: 'Associate Degree' },
  { regex: /\b(?:Diploma\s+in\s+[\w\s]+|Diploma\b)/i, canonical: 'Diploma' }
];

/**
 * Filter out common English verbs/words like 'go', 'to', 'can' masquerading as skills.
 */
const isValidAmbiguousMatch = (term, text, matchIndex) => {
  const token = text.substring(matchIndex, matchIndex + term.length);
  if (term === 'go') {
    if (token !== 'Go') return false;
    const preceding = text.substring(Math.max(0, matchIndex - 12), matchIndex).toLowerCase();
    if (['to ', 'will ', 'can ', 'let ', 'must ', 'should '].some((w) => preceding.endsWith(w))) {
      return false;
    }
    return true;
  }
  if (term === 'c' || term === 'r') {
    if (token !== 'C' && token !== 'R') return false;
    const surrounding = text.substring(Math.max(0, matchIndex - 25), Math.min(text.length, matchIndex + 25)).toLowerCase();
    return surrounding.includes('programming') || surrounding.includes('c++') || surrounding.includes('developer');
  }
  if (term === 'ai' || term === 'ml') {
    return token === 'AI' || token === 'ML';
  }
  return true;
};

/**
 * Extract technical and relevant professional skills from text.
 * Returns sorted array of canonical skill names.
 */
const extractSkills = (text) => {
  if (!text || typeof text !== 'string') return [];

  const foundSkills = new Set();
  const lowerText = ` ${text.toLowerCase()} `;

  // 1. Symbol-based & special character patterns
  const specialPatterns = [
    { regex: /(?:^|[^a-zA-Z0-9#+])C\+\+(?:$|[^a-zA-Z0-9#+])/, canonical: 'C++' },
    { regex: /(?:^|[^a-zA-Z0-9#+])C#(?:$|[^a-zA-Z0-9#+])/, canonical: 'C#' },
    { regex: /(?:^|[^a-zA-Z0-9#+])\.NET(?:$|[^a-zA-Z0-9#+])/i, canonical: '.NET' },
    { regex: /(?:^|[^a-zA-Z0-9#+])CI\/CD(?:$|[^a-zA-Z0-9#+])/i, canonical: 'CI/CD' }
  ];

  specialPatterns.forEach(({ regex, canonical }) => {
    if (regex.test(text)) {
      foundSkills.add(canonical);
    }
  });

  // 2. Iterate canonical dictionary
  Object.entries(CANONICAL_SKILLS).forEach(([keyword, canonicalName]) => {
    if (specialPatterns.some((sp) => sp.canonical === canonicalName)) return;

    if (AMBIGUOUS_WORDS.has(keyword)) {
      const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (isValidAmbiguousMatch(keyword, text, match.index)) {
          foundSkills.add(canonicalName);
          break;
        }
      }
      return;
    }

    // Word boundary matching
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-zA-Z0-9#+])${escaped}(?:$|[^a-zA-Z0-9#+])`, 'i');
    if (regex.test(lowerText)) {
      foundSkills.add(canonicalName);
    }
  });

  // If text contains 'React.js', also ensure 'React.js' is available for legacy backend test asserts
  if (/\bReact\.js\b/i.test(text) && !foundSkills.has('React.js')) {
    foundSkills.add('React.js');
  }

  return Array.from(foundSkills).sort();
};

/**
 * Extract academic degrees from text.
 * Returns array of canonical degree strings (e.g. ['B.Tech'], ['B.S.', 'M.S.']).
 */
const extractEducation = (text) => {
  if (!text || typeof text !== 'string') return [];

  const foundDegrees = [];
  const seen = new Set();

  DEGREE_PATTERNS.forEach(({ regex, canonical }) => {
    if (regex.test(text)) {
      if (!seen.has(canonical)) {
        seen.add(canonical);
        foundDegrees.push(canonical);
      }
    }
  });

  return foundDegrees;
};

/**
 * Extract work experience entries from text.
 * If no experience section exists (e.g. fresher/student), returns [].
 */
const extractExperience = (text) => {
  if (!text || typeof text !== 'string') return [];

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let inExperienceSection = false;
  const expLines = [];

  for (const line of lines) {
    const lower = line.toLowerCase().replace(/:$/, '').trim();

    // Section start
    if (/^(?:work\s+experience|professional\s+experience|employment\s+history|experience)$/i.test(lower)) {
      inExperienceSection = true;
      continue;
    } else if (inExperienceSection) {
      // Transition to another section
      if (/^(?:education|academic|skills|technical\s+skills|core\s+competencies|projects|certifications|awards|publications|interests)$/i.test(lower)) {
        inExperienceSection = false;
        break;
      }
      expLines.push(line);
    }
  }

  if (expLines.length === 0) {
    return [];
  }

  const roles = [];
  const actionPrefixes = /^(?:built|developed|architected|reduced|improved|led|implemented|managed|designed|created)\b/i;

  for (const line of expLines) {
    const cleaned = line.replace(/^[•●▪\-*\s]+/, '').trim();
    if (!cleaned) continue;

    const hasAt = /\b(?:at|@)\b/i.test(cleaned);
    const hasDates = /\(\s*\d{4}\s*[-–]\s*(?:\d{4}|present)\s*\)/i.test(cleaned);
    const hasTitleWord = /\b(?:engineer|developer|architect|lead|manager|consultant|analyst|intern|specialist|designer|administrator)\b/i.test(cleaned);

    if ((hasAt || hasDates || hasTitleWord) && !actionPrefixes.test(cleaned)) {
      roles.push(cleaned);
    }
  }

  if (roles.length > 0) {
    return roles.slice(0, 10);
  }

  // Fallback to top substantial lines from the section
  return expLines
    .map((l) => l.replace(/^[•●▪\-*\s]+/, '').trim())
    .filter((l) => l.length > 10)
    .slice(0, 5);
};

/**
 * Return structured resume entities matching Step 15 schema:
 * {
 *   skills: ["Python", "SQL", "React"],
 *   education: ["B.Tech"],
 *   experience: []
 * }
 */
const extractResumeEntities = (text) => {
  return {
    skills: extractSkills(text),
    education: extractEducation(text),
    experience: extractExperience(text)
  };
};

module.exports = {
  extractSkills,
  extractEducation,
  extractExperience,
  extractResumeEntities,
  SKILLS_DICTIONARY,
  CANONICAL_SKILLS,
  DEGREE_PATTERNS
};
