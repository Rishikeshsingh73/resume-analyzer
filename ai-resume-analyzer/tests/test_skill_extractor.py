"""
Unit and integration tests for Skill Extraction, NLP Matcher, and Resume Entity Extraction.
Covers technical & professional skills dictionary, education degrees, experience extraction,
and FastAPI endpoint /api/ai/extract-skills.
"""

import os
import sys
import unittest
import tempfile
from fastapi.testclient import TestClient

# Add project root to path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.parsers.skill_extractor import (
    SkillExtractor,
    extract_skills,
    extract_education,
    extract_experience,
    extract_resume_entities,
    SKILLS_DICTIONARY
)
from main import app


class TestSkillExtractor(unittest.TestCase):
    """Unit tests for skills dictionary and spaCy phrase matcher."""

    def setUp(self):
        self.extractor = SkillExtractor()

    def test_extract_exact_user_prompt_skills(self):
        """Verify extraction of Python, SQL, and React from sample text."""
        text = "Candidate is proficient in Python, SQL, and React."
        skills = self.extractor.extract_skills(text)
        self.assertIn("Python", skills)
        self.assertIn("SQL", skills)
        self.assertIn("React", skills)

    def test_extract_technical_categories(self):
        """Verify languages, frontend, backend, databases, cloud, and AI/ML skills."""
        text = """
        Technical Skills:
        - Languages: TypeScript, Java, C++, C#, Go, Rust
        - Frontend: Next.js, Vue.js, Tailwind CSS, Redux
        - Backend: FastAPI, Node.js, Express.js, Spring Boot, GraphQL, Microservices
        - Databases: PostgreSQL, MongoDB, Redis, Elasticsearch
        - Cloud & DevOps: AWS, Docker, Kubernetes, CI/CD, Terraform, Linux
        - AI & Data: Machine Learning, NLP, PyTorch, Pandas, Scikit-Learn
        """
        skills = self.extractor.extract_skills(text)
        expected = [
            "TypeScript", "Java", "C++", "C#", "Go", "Rust",
            "Next.js", "Vue.js", "Tailwind CSS", "Redux",
            "FastAPI", "Node.js", "Express.js", "Spring Boot", "GraphQL", "Microservices",
            "PostgreSQL", "MongoDB", "Redis", "Elasticsearch",
            "AWS", "Docker", "Kubernetes", "CI/CD", "Terraform", "Linux",
            "Machine Learning", "NLP", "PyTorch", "Pandas", "Scikit-Learn"
        ]
        for skill in expected:
            self.assertIn(skill, skills, f"Expected skill '{skill}' to be extracted")

    def test_extract_professional_and_engineering_skills(self):
        """Verify engineering methodologies and soft skills."""
        text = "Skilled in Agile, Scrum, System Design, Test-Driven Development (TDD), Unit Testing, and Code Review."
        skills = self.extractor.extract_skills(text)
        self.assertIn("Agile", skills)
        self.assertIn("Scrum", skills)
        self.assertIn("System Design", skills)
        self.assertIn("TDD", skills)
        self.assertIn("Unit Testing", skills)
        self.assertIn("Code Review", skills)

    def test_special_symbols_handling(self):
        """Verify symbols like C++, C#, .NET, CI/CD are accurately matched."""
        text = "Built backend services using C++, C#, and .NET core with CI/CD deployment pipelines."
        skills = self.extractor.extract_skills(text)
        self.assertIn("C++", skills)
        self.assertIn("C#", skills)
        self.assertIn(".NET", skills)
        self.assertIn("CI/CD", skills)

    def test_ambiguous_short_words_filtering(self):
        """Verify English words like 'go' as a verb do not trigger false positives."""
        negative_text = "I like to go to movies and can run fast."
        skills_neg = self.extractor.extract_skills(negative_text)
        self.assertNotIn("Go", skills_neg)

        positive_text = "Core languages: Go, Python, and Docker."
        skills_pos = self.extractor.extract_skills(positive_text)
        self.assertIn("Go", skills_pos)

    def test_case_insensitivity(self):
        """Verify case-insensitive skill recognition."""
        text = "pYtHoN, rEaCt, dOcKeR, kUbErNeTeS, pOsTgReSqL"
        skills = self.extractor.extract_skills(text)
        self.assertIn("Python", skills)
        self.assertIn("React", skills)
        self.assertIn("Docker", skills)
        self.assertIn("Kubernetes", skills)
        self.assertIn("PostgreSQL", skills)


class TestEducationExtraction(unittest.TestCase):
    """Unit tests for academic degree and education extraction."""

    def test_extract_btech_degree(self):
        """Verify B.Tech extraction matching the user prompt specification."""
        text = "Education:\nB.Tech in Computer Science and Engineering"
        degrees = extract_education(text)
        self.assertEqual(degrees, ["B.Tech"])

    def test_extract_multiple_degrees(self):
        """Verify multiple degrees like B.S., M.S., Ph.D."""
        text = """
        Education:
        B.S. in Computer Science - Stanford University
        M.S. in Artificial Intelligence - MIT
        Ph.D in Computer Science
        """
        degrees = extract_education(text)
        self.assertIn("B.S.", degrees)
        self.assertIn("M.S.", degrees)
        self.assertIn("Ph.D", degrees)

    def test_extract_other_standard_degrees(self):
        """Verify BCA, MCA, MBA, M.Tech, B.E. extraction."""
        text = "Candidate has MCA and MBA degrees after completing B.E. in Information Technology."
        degrees = extract_education(text)
        self.assertIn("MCA", degrees)
        self.assertIn("MBA", degrees)
        self.assertIn("B.E.", degrees)

    def test_no_education_returns_empty_list(self):
        """Verify returns [] when no degree is mentioned."""
        text = "Self-taught developer with extensive open-source contributions."
        degrees = extract_education(text)
        self.assertEqual(degrees, [])


class TestExperienceExtraction(unittest.TestCase):
    """Unit tests for work experience role extraction."""

    def test_fresher_returns_empty_experience_list(self):
        """Verify empty list for resumes without work experience."""
        text = """
        Priya Sharma
        Skills: Python, SQL, React
        Education:
        B.Tech in Computer Science
        """
        exp = extract_experience(text)
        self.assertEqual(exp, [])

    def test_extract_experienced_roles(self):
        """Verify roles extracted from work experience section."""
        text = """
        Alex Mercer
        Work Experience
        Senior Backend Engineer at CloudScale (2020 - Present)
        - Architected RESTful microservices using Node.js and PostgreSQL.
        - Reduced latency by 50%.
        Software Engineer at DataCorp (2018 - 2020)
        - Developed APIs with Python.
        Education
        B.S. in Computer Science
        """
        exp = extract_experience(text)
        self.assertTrue(len(exp) >= 1)
        self.assertTrue(any("CloudScale" in e for e in exp))


class TestStructuredResumeEntities(unittest.TestCase):
    """Unit tests for the exact structured JSON required by Step 15."""

    def test_exact_user_prompt_structured_json(self):
        """
        Verify the exact output format from Step 15 prompt:
        {
          "skills": ["Python", "SQL", "React"],
          "education": ["B.Tech"],
          "experience": []
        }
        """
        resume_text = """
        Priya Sharma
        priya@example.com

        Skills: Python, SQL, React
        Education:
        B.Tech in Computer Science
        """
        result = extract_resume_entities(resume_text)

        # 1. Structure validation
        self.assertIsInstance(result, dict)
        self.assertIn("skills", result)
        self.assertIn("education", result)
        self.assertIn("experience", result)

        # 2. Content validation
        self.assertIn("Python", result["skills"])
        self.assertIn("SQL", result["skills"])
        self.assertIn("React", result["skills"])
        self.assertEqual(result["education"], ["B.Tech"])
        self.assertEqual(result["experience"], [])


class TestSkillExtractionEndpoint(unittest.TestCase):
    """Integration tests for FastAPI /api/ai/extract-skills endpoint."""

    def setUp(self):
        self.client = TestClient(app)

    def test_extract_skills_json_payload(self):
        """Verify POST /api/ai/extract-skills with rawText payload."""
        payload = {
            "rawText": "Priya Sharma\nSkills: Python, SQL, React\nEducation: B.Tech"
        }
        response = self.client.post("/api/ai/extract-skills", json=payload)
        self.assertEqual(response.status_code, 200)
        json_data = response.json()
        self.assertEqual(json_data["status"], "success")

        data = json_data["data"]
        self.assertIn("Python", data["skills"])
        self.assertIn("SQL", data["skills"])
        self.assertIn("React", data["skills"])
        self.assertEqual(data["education"], ["B.Tech"])
        self.assertEqual(data["experience"], [])

    def test_extract_skills_file_path_payload(self):
        """Verify POST /api/ai/extract-skills with temporary file path."""
        with tempfile.NamedTemporaryFile(suffix=".txt", delete=False, mode="w", encoding="utf-8") as tf:
            tf.write("Skills: Python, SQL, React, Docker\nEducation: B.Tech in IT\n")
            temp_path = tf.name

        try:
            response = self.client.post("/api/ai/extract-skills", json={"filePath": temp_path})
            self.assertEqual(response.status_code, 200)
            data = response.json()["data"]
            self.assertIn("Python", data["skills"])
            self.assertIn("SQL", data["skills"])
            self.assertIn("React", data["skills"])
            self.assertIn("Docker", data["skills"])
            self.assertEqual(data["education"], ["B.Tech"])
        finally:
            if os.path.exists(temp_path):
                os.unlink(temp_path)

    def test_extract_skills_multipart_file_upload(self):
        """Verify POST /api/ai/extract-skills with multipart file upload."""
        file_content = b"Skills: Python, React, SQL\nEducation: B.Tech"
        files = {"file": ("test_resume.txt", file_content, "text/plain")}
        response = self.client.post("/api/ai/extract-skills", files=files)
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertIn("Python", data["skills"])
        self.assertIn("React", data["skills"])
        self.assertIn("SQL", data["skills"])
        self.assertEqual(data["education"], ["B.Tech"])

    def test_analyze_resume_endpoint_includes_structured_parsed_data(self):
        """Verify POST /api/ai/analyze-resume returns skills, education, and experience in parsedData."""
        payload = {
            "rawText": "Priya Sharma\nEmail: priya@test.com\nSkills: Python, SQL, React\nEducation: B.Tech"
        }
        response = self.client.post("/api/ai/analyze-resume", json=payload)
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertIn("parsedData", data)
        parsed = data["parsedData"]
        self.assertIn("skills", parsed)
        self.assertIn("education", parsed)
        self.assertIn("experience", parsed)
        self.assertEqual(parsed["education"], ["B.Tech"])
        self.assertEqual(parsed["experience"], [])


if __name__ == "__main__":
    unittest.main()
