"""
Skill extraction and resume entity extraction module using spaCy NLP and regex matcher.
Extracts technical and relevant professional skills, education degrees, and work experience.
Outputs structured JSON such as:
{
  "skills": ["Python", "SQL", "React"],
  "education": ["B.Tech"],
  "experience": []
}
"""

import re
from typing import Dict, List, Any, Set, Tuple, Optional
import spacy
from spacy.matcher import PhraseMatcher

# ---------------------------------------------------------------------------
# Comprehensive Skills Dictionary: Technical and Professional Skills
# ---------------------------------------------------------------------------
SKILLS_DICTIONARY = {
    # Programming Languages
    "python": "Python",
    "javascript": "JavaScript",
    "typescript": "TypeScript",
    "java": "Java",
    "c++": "C++",
    "cpp": "C++",
    "c#": "C#",
    "csharp": "C#",
    "golang": "Go",
    "go": "Go",
    "rust": "Rust",
    "ruby": "Ruby",
    "php": "PHP",
    "swift": "Swift",
    "kotlin": "Kotlin",
    "dart": "Dart",
    "scala": "Scala",
    "r": "R",
    "perl": "Perl",
    "bash": "Bash",
    "shell": "Shell Scripting",
    "powershell": "PowerShell",
    "html": "HTML/CSS",
    "html5": "HTML/CSS",
    "css": "HTML/CSS",
    "css3": "HTML/CSS",

    # Frontend Frameworks & Libraries
    "react": "React",
    "react.js": "React.js",
    "reactjs": "React.js",
    "next.js": "Next.js",
    "nextjs": "Next.js",
    "vue": "Vue.js",
    "vue.js": "Vue.js",
    "vuejs": "Vue.js",
    "angular": "Angular",
    "angularjs": "Angular",
    "svelte": "Svelte",
    "redux": "Redux",
    "tailwind": "Tailwind CSS",
    "tailwind css": "Tailwind CSS",
    "tailwindcss": "Tailwind CSS",
    "bootstrap": "Bootstrap",
    "jquery": "jQuery",
    "sass": "SASS",
    "scss": "SASS",
    "webpack": "Webpack",
    "vite": "Vite",

    # Backend Frameworks & Runtimes
    "node": "Node.js",
    "node.js": "Node.js",
    "nodejs": "Node.js",
    "express": "Express.js",
    "express.js": "Express.js",
    "expressjs": "Express.js",
    "fastapi": "FastAPI",
    "flask": "Flask",
    "django": "Django",
    "spring": "Spring Boot",
    "spring boot": "Spring Boot",
    "springboot": "Spring Boot",
    "asp.net": "ASP.NET",
    ".net": ".NET",
    "dotnet": ".NET",
    "ruby on rails": "Ruby on Rails",
    "rails": "Ruby on Rails",
    "nestjs": "NestJS",
    "laravel": "Laravel",
    "rest": "RESTful APIs",
    "rest api": "RESTful APIs",
    "restful apis": "RESTful APIs",
    "restful": "RESTful APIs",
    "graphql": "GraphQL",
    "microservices": "Microservices",
    "grpc": "gRPC",
    "celery": "Celery",
    "rabbitmq": "RabbitMQ",
    "kafka": "Kafka",

    # Databases & Caching
    "sql": "SQL",
    "mysql": "MySQL",
    "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL",
    "mongodb": "MongoDB",
    "mongo": "MongoDB",
    "redis": "Redis",
    "sqlite": "SQLite",
    "oracle": "Oracle DB",
    "cassandra": "Cassandra",
    "dynamodb": "DynamoDB",
    "elasticsearch": "Elasticsearch",
    "neo4j": "Neo4j",
    "prisma": "Prisma",
    "mongoose": "Mongoose",
    "supabase": "Supabase",
    "firebase": "Firebase",

    # Cloud & DevOps
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "aws": "AWS",
    "amazon web services": "AWS",
    "azure": "Azure",
    "microsoft azure": "Azure",
    "gcp": "GCP",
    "google cloud": "GCP",
    "google cloud platform": "GCP",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "jenkins": "Jenkins",
    "github actions": "GitHub Actions",
    "gitlab ci": "GitLab CI",
    "terraform": "Terraform",
    "ansible": "Ansible",
    "linux": "Linux",
    "unix": "Unix",
    "git": "Git",
    "github": "GitHub",
    "gitlab": "GitLab",
    "nginx": "Nginx",
    "prometheus": "Prometheus",
    "grafana": "Grafana",

    # AI / Machine Learning / Data Science
    "machine learning": "Machine Learning",
    "deep learning": "Deep Learning",
    "artificial intelligence": "AI",
    "nlp": "NLP",
    "natural language processing": "NLP",
    "computer vision": "Computer Vision",
    "large language models": "LLMs",
    "llm": "LLMs",
    "llms": "LLMs",
    "generative ai": "Generative AI",
    "genai": "Generative AI",
    "pytorch": "PyTorch",
    "tensorflow": "TensorFlow",
    "keras": "Keras",
    "scikit-learn": "Scikit-Learn",
    "sklearn": "Scikit-Learn",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "spacy": "spaCy",
    "langchain": "LangChain",
    "hugging face": "Hugging Face",
    "huggingface": "Hugging Face",
    "transformers": "Transformers",
    "opencv": "OpenCV",
    "data analysis": "Data Analysis",
    "data science": "Data Science",
    "tableau": "Tableau",
    "power bi": "Power BI",

    # Engineering, Agile & Professional Skills
    "agile": "Agile",
    "scrum": "Scrum",
    "kanban": "Kanban",
    "jira": "Jira",
    "system design": "System Design",
    "oop": "OOP",
    "object-oriented programming": "OOP",
    "tdd": "TDD",
    "test-driven development": "TDD",
    "unit testing": "Unit Testing",
    "integration testing": "Integration Testing",
    "code review": "Code Review",
    "problem solving": "Problem Solving",
    "project management": "Project Management",
    "team leadership": "Team Leadership",
    "collaboration": "Collaboration",
    "sdlc": "SDLC"
}

# Ambiguous short keywords requiring contextual or case-sensitive verification
AMBIGUOUS_SHORT_WORDS = {"go", "c", "r", "ai", "ml"}

# Degree / Educational qualification patterns and standard abbreviations
DEGREE_PATTERNS: List[Tuple[str, str]] = [
    (r"\b(?:Bachelor\s+of\s+Technology|B\.?\s*Tech(?:\.|\b)|BTech\b)", "B.Tech"),
    (r"\b(?:Bachelor\s+of\s+Engineering|B\.?\s*E(?:\.|\b)|BEng\b)", "B.E."),
    (r"\b(?:Bachelor\s+of\s+Science|B\.?\s*S(?:\.|\b)|BSc\b|B\.?\s*Sc(?:\.|\b))", "B.S."),
    (r"\b(?:Bachelor\s+of\s+Computer\s+Applications|BCA\b)", "BCA"),
    (r"\b(?:Bachelor\s+of\s+Business\s+Administration|BBA\b)", "BBA"),
    (r"\b(?:Bachelor\s+of\s+Arts|B\.?\s*A(?:\.|\b))", "B.A."),
    (r"\b(?:Master\s+of\s+Technology|M\.?\s*Tech(?:\.|\b)|MTech\b)", "M.Tech"),
    (r"\b(?:Master\s+of\s+Engineering|M\.?\s*E(?:\.|\b)|MEng\b)", "M.E."),
    (r"\b(?:Master\s+of\s+Science|M\.?\s*S(?:\.|\b)|MSc\b|M\.?\s*Sc(?:\.|\b))", "M.S."),
    (r"\b(?:Master\s+of\s+Computer\s+Applications|MCA\b)", "MCA"),
    (r"\b(?:Master\s+of\s+Business\s+Administration|MBA\b)", "MBA"),
    (r"\b(?:Master\s+of\s+Arts|M\.?\s*A(?:\.|\b))", "M.A."),
    (r"\b(?:Ph\.?\s*D(?:\.|\b)|Doctor\s+of\s+Philosophy|Doctorate\b)", "Ph.D"),
    (r"\b(?:Associate\s+Degree|Associate\s+of\s+Science|Associate\s+of\s+Arts)\b", "Associate Degree"),
    (r"\b(?:Diploma\s+in\s+[\w\s]+|Diploma\b)", "Diploma")
]


class SkillExtractor:
    """
    Hybrid NLP & Regex Skill and Entity Matcher.
    Uses spaCy blank('en') PhraseMatcher for robust, token-aligned keyword matching,
    combined with word-boundary regex for symbols (C++, C#, .NET, CI/CD).
    """

    def __init__(self, skills_dict: Optional[Dict[str, str]] = None):
        self.skills_dict = skills_dict or SKILLS_DICTIONARY
        self.nlp = spacy.blank("en")
        self.matcher = PhraseMatcher(self.nlp.vocab, attr="LOWER")

        # Compile phrase patterns for all non-ambiguous skills
        patterns = []
        for term in self.skills_dict.keys():
            if term not in AMBIGUOUS_SHORT_WORDS:
                patterns.append(self.nlp.make_doc(term))
        self.matcher.add("TECH_SKILLS", patterns)

        # Precompiled regex patterns for symbols that spaCy might tokenize specially
        self.symbol_patterns = [
            (re.compile(r"(?:^|[^a-zA-Z0-9#+])C\+\+(?:$|[^a-zA-Z0-9#+])"), "C++"),
            (re.compile(r"(?:^|[^a-zA-Z0-9#+])C#(?:$|[^a-zA-Z0-9#+])"), "C#"),
            (re.compile(r"(?:^|[^a-zA-Z0-9#+])\.NET(?:$|[^a-zA-Z0-9#+])", re.IGNORECASE), ".NET"),
            (re.compile(r"(?:^|[^a-zA-Z0-9#+])CI/CD(?:$|[^a-zA-Z0-9#+])", re.IGNORECASE), "CI/CD"),
            (re.compile(r"(?:^|[^a-zA-Z0-9#+])Golang(?:$|[^a-zA-Z0-9#+])", re.IGNORECASE), "Go")
        ]

    def _is_valid_ambiguous_match(self, term: str, text: str, start_char: int, end_char: int) -> bool:
        """Filter out common English verbs/words like 'go', 'to', 'can' masquerading as skills."""
        raw_token = text[start_char:end_char]
        if term == "go":
            if raw_token != "Go":
                return False
            # Check preceding words (e.g. 'to go', 'will go')
            preceding = text[max(0, start_char - 12):start_char].lower()
            if any(preceding.endswith(w) for w in ["to ", "will ", "can ", "let ", "must ", "should "]):
                return False
            return True
        elif term in ("c", "r"):
            # Must be standalone capitalized 'C' or 'R' adjacent to tech skills/programming
            if raw_token not in ("C", "R"):
                return False
            surrounding = text[max(0, start_char - 25):min(len(text), end_char + 25)].lower()
            return "programming" in surrounding or "c++" in surrounding or "developer" in surrounding
        elif term in ("ai", "ml"):
            if raw_token not in ("AI", "ML"):
                return False
            return True
        return True

    def extract_skills(self, text: str) -> List[str]:
        """
        Extract recognized technical and professional skills from text.
        Returns a sorted, deduplicated list of canonical skill names.
        """
        if not text or not isinstance(text, str):
            return []

        doc = self.nlp(text)
        detected: Set[str] = set()

        # 1. Match with spaCy PhraseMatcher
        matches = self.matcher(doc)
        for _, start, end in matches:
            span = doc[start:end]
            term = span.text.lower()
            canonical = self.skills_dict.get(term)
            if canonical:
                detected.add(canonical)

        # 2. Check ambiguous short words with strict context
        for term in AMBIGUOUS_SHORT_WORDS:
            canonical = self.skills_dict.get(term)
            if not canonical:
                continue
            for m in re.finditer(rf"\b{re.escape(term)}\b", text, re.IGNORECASE):
                if self._is_valid_ambiguous_match(term, text, m.start(), m.end()):
                    detected.add(canonical)

        # 3. Check symbol-based skills (C++, C#, .NET, CI/CD)
        for pattern, canonical in self.symbol_patterns:
            if pattern.search(text):
                detected.add(canonical)

        # Deduplicate and sort
        return sorted(list(detected))

    def extract_education(self, text: str) -> List[str]:
        """
        Extract academic degrees and educational qualifications.
        Returns a list of canonical degree names (e.g., ['B.Tech'], ['B.S.', 'M.S.']).
        """
        if not text or not isinstance(text, str):
            return []

        detected_degrees: List[str] = []
        seen = set()

        for pattern, canonical in DEGREE_PATTERNS:
            if re.search(pattern, text, re.IGNORECASE):
                if canonical not in seen:
                    seen.add(canonical)
                    detected_degrees.append(canonical)

        return detected_degrees

    def extract_experience(self, text: str) -> List[str]:
        """
        Extract work experience roles/entries from resume text.
        If no experience section exists (e.g. fresher/student), returns [].
        """
        if not text or not isinstance(text, str):
            return []

        lines = [line.strip() for line in text.splitlines() if line.strip()]
        in_experience_section = False
        exp_lines: List[str] = []

        for line in lines:
            lower = line.lower().strip(":").strip()
            # Detect entry into Experience section
            if re.match(r"^(?:work\s+experience|professional\s+experience|employment\s+history|experience)$", lower, re.I):
                in_experience_section = True
                continue
            elif in_experience_section:
                # Detect transition to another major section
                if any(re.match(rf"^{hdr}$", lower, re.I) for hdr in [
                    r"education", r"academic(?:\s+background)?", r"skills",
                    r"technical\s+skills", r"core\s+competencies", r"projects",
                    r"certifications", r"awards", r"publications", r"interests"
                ]):
                    in_experience_section = False
                    break
                exp_lines.append(line)

        if not exp_lines:
            return []

        # Filter lines that describe a role (e.g., job title at company with optional dates)
        roles: List[str] = []
        action_prefixes = ("built", "developed", "architected", "reduced", "improved", "led", "implemented", "managed", "designed", "created")

        for line in exp_lines:
            cleaned = re.sub(r"^[•●▪\-\*\s]+", "", line).strip()
            if not cleaned:
                continue

            has_at = bool(re.search(r"\b(?:at|@)\b", cleaned, re.I))
            has_dates = bool(re.search(r"\(\s*\d{4}\s*[-–]\s*(?:\d{4}|present)\s*\)", cleaned, re.I))
            has_title_word = bool(re.search(
                r"\b(?:engineer|developer|architect|lead|manager|consultant|analyst|intern|specialist|designer|administrator)\b",
                cleaned,
                re.I
            ))

            if (has_at or has_dates or has_title_word) and not cleaned.lower().startswith(action_prefixes):
                roles.append(cleaned)

        if roles:
            return roles[:10]

        # If no role headings detected, return top lines from the section
        filtered_lines = [
            re.sub(r"^[•●▪\-\*\s]+", "", l).strip()
            for l in exp_lines
            if len(l) > 10
        ]
        return filtered_lines[:5]

    def extract_resume_entities(self, text: str) -> Dict[str, Any]:
        """
        Extract all relevant resume entities into structured JSON:
        {
          "skills": ["Python", "SQL", "React"],
          "education": ["B.Tech"],
          "experience": []
        }
        """
        return {
            "skills": self.extract_skills(text),
            "education": self.extract_education(text),
            "experience": self.extract_experience(text)
        }


# Global singleton instance for module-level usage
default_extractor = SkillExtractor()


def extract_skills(text: str) -> List[str]:
    """Identify matched skills from canonical dictionary using NLP phrase matching."""
    return default_extractor.extract_skills(text)


def extract_education(text: str) -> List[str]:
    """Extract recognized academic degrees (e.g., B.Tech, M.S., Ph.D)."""
    return default_extractor.extract_education(text)


def extract_experience(text: str) -> List[str]:
    """Extract experience positions or return empty array for freshers."""
    return default_extractor.extract_experience(text)


def extract_resume_entities(text: str) -> Dict[str, Any]:
    """
    Unified extractor returning structured JSON:
    {
      "skills": ["Python", "SQL", "React"],
      "education": ["B.Tech"],
      "experience": []
    }
    """
    return default_extractor.extract_resume_entities(text)


# Backwards compatibility alias
SKILLS_MAP = SKILLS_DICTIONARY
