"""
Unit and integration tests for comparing resume skills with required job skills.
Covers matched skills, missing skills, skill-match percentage, alias normalization,
false-positive prevention (e.g., Java vs JavaScript), and overall explainable match score.
"""

import os
import sys
import unittest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.analyzer import compare_skills_with_job, normalize_skill_keys, recommend_jobs_for_candidate
from main import app


class TestSkillMatchingEngine(unittest.TestCase):
    """Unit tests for compare_skills_with_job and skill normalization."""

    def test_exact_and_alias_skill_comparison(self):
        """Verify React/React.js, Node/Node.js, Postgres/PostgreSQL match cleanly."""
        result = compare_skills_with_job(
            resume_skills=["React", "NodeJS", "Postgres", "Git"],
            job_skills=[
                {"name": "React.js", "isRequired": True, "importanceWeight": 1.0},
                {"name": "Node.js", "isRequired": True, "importanceWeight": 1.0},
                {"name": "PostgreSQL", "isRequired": True, "importanceWeight": 1.0},
                {"name": "Docker", "isRequired": True, "importanceWeight": 1.0},
            ],
        )

        self.assertEqual(result["matchedSkills"], ["React.js", "Node.js", "PostgreSQL"])
        self.assertEqual(result["missingSkills"], ["Docker"])
        self.assertEqual(result["skillMatchPercentage"], 75)
        self.assertEqual(result["matchScore"], 75)
        self.assertIn("components", result["matchBreakdown"])
        self.assertEqual(len(result["matchBreakdown"]["components"]), 1)
        self.assertEqual(result["matchBreakdown"]["counts"]["requiredSkillsMatched"], 3)
        self.assertEqual(result["matchBreakdown"]["counts"]["requiredSkillsTotal"], 4)

    def test_prevents_false_substring_matches(self):
        """Ensure 'Java' does NOT match 'JavaScript' and 'C' does NOT match 'C++'."""
        result = compare_skills_with_job(
            resume_skills=["Java", "C"],
            job_skills=["JavaScript", "C++", "CSS"],
        )

        self.assertEqual(result["matchedSkills"], [])
        self.assertEqual(result["missingSkills"], ["JavaScript", "C++", "CSS"])
        self.assertEqual(result["skillMatchPercentage"], 0)
        self.assertEqual(result["matchScore"], 0)

    def test_explainable_multifactor_score_with_preferred_and_ats(self):
        """Verify weighted required + preferred + context + ATS score breakdown sums transparently."""
        result = compare_skills_with_job(
            resume_skills=["Python", "FastAPI", "NLP", "Machine Learning"],
            job_skills=[
                {"name": "Python", "isRequired": True, "importanceWeight": 1.0},
                {"name": "FastAPI", "isRequired": True, "importanceWeight": 1.0},
                {"name": "NLP", "isRequired": True, "importanceWeight": 1.0},
                {"name": "Machine Learning", "isRequired": True, "importanceWeight": 1.0},
                {"name": "Docker", "isRequired": False, "importanceWeight": 0.5},
            ],
            job_title="AI / ML Engineer",
            job_description="Build NLP pipelines using Python and FastAPI.",
            job_requirements="Python, FastAPI, NLP, Machine Learning",
            ats_score=90,
        )

        self.assertEqual(result["skillMatchPercentage"], 100)
        self.assertEqual(result["requiredMatchedSkills"], ["Python", "FastAPI", "NLP", "Machine Learning"])
        self.assertEqual(result["requiredMissingSkills"], [])
        self.assertEqual(result["preferredMissingSkills"], ["Docker"])
        self.assertEqual(result["missingSkills"], ["Docker"])

        breakdown = result["matchBreakdown"]
        self.assertEqual(len(breakdown["components"]), 4)
        total_max = sum(c["maxScore"] for c in breakdown["components"])
        self.assertAlmostEqual(total_max, 100.0, delta=0.5)
        self.assertGreaterEqual(result["matchScore"], 80)
        self.assertLessEqual(result["matchScore"], 95)

    def test_html_css_compound_normalization(self):
        """Verify HTML/CSS matches HTML5 and CSS3."""
        keys = normalize_skill_keys("HTML/CSS")
        self.assertIn("html", keys)
        self.assertIn("css", keys)

    def test_recommend_jobs_high_overlap_and_reasons(self):
        """Verify recommend_jobs_for_candidate ranks by skill overlap and generates exact reasons."""
        jobs = [
            {
                "id": "job-1",
                "title": "Senior Backend Engineer",
                "company": "CloudScale",
                "status": "active",
                "skills": ["Node.js", "Express.js", "TypeScript", "PostgreSQL", "Docker", "AWS"],
            },
            {
                "id": "job-2",
                "title": "Unrelated Nurse Role",
                "company": "MedCare",
                "status": "active",
                "skills": ["Patient Care", "Triage", "EHR"],
            },
            {
                "id": "job-3",
                "title": "Frontend Specialist",
                "company": "PixelStudio",
                "status": "active",
                "skills": ["React", "TypeScript", "CSS", "GraphQL", "Figma"],
            },
        ]
        candidate_skills = ["Node.js", "Express.js", "TypeScript", "PostgreSQL", "Docker"]
        recommended = recommend_jobs_for_candidate(resume_skills=candidate_skills, jobs=jobs)

        self.assertEqual(len(recommended), 2)
        self.assertEqual(recommended[0]["jobId"], "job-1")
        self.assertEqual(recommended[0]["matchReason"], "Matches 5 of 6 required skills.")
        self.assertIn("Matches 5 of 6 required skills.", recommended[0]["recommendationReasons"])
        self.assertEqual(recommended[0]["overlapTier"], "High")
        self.assertEqual(recommended[1]["jobId"], "job-3")
        self.assertEqual(recommended[1]["matchReason"], "Matches 1 of 5 required skills.")


class TestSkillMatchingEndpoints(unittest.TestCase):
    """Integration tests for FastAPI /api/ai/match-skills and /api/ai/analyze-resume."""

    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_match_skills_endpoint_with_raw_text(self):
        """Verify /api/ai/match-skills extracts resume skills from rawText and compares with job skills."""
        response = self.client.post(
            "/api/ai/match-skills",
            json={
                "rawText": """
                Jane Doe
                jane@example.com | +1-555-0100
                Skills: Python, SQL, React, Docker
                Experience:
                Software Engineer at Acme (2022-2025)
                - Improved API throughput by 40% across 10000 users.
                Education: B.Tech
                """,
                "jobTitle": "Full Stack Engineer",
                "requiredSkills": ["Python", "SQL", "React.js", "Kubernetes"]
            }
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["status"], "success")
        data = payload["data"]
        self.assertEqual(data["matchedSkills"], ["Python", "SQL", "React.js"])
        self.assertEqual(data["missingSkills"], ["Kubernetes"])
        self.assertEqual(data["skillMatchPercentage"], 75)
        self.assertIn("matchScore", data)
        self.assertIn("matchBreakdown", data)
        self.assertGreater(data["matchScore"], 60)

    def test_analyze_resume_with_job_skills(self):
        """Verify /api/ai/analyze-resume returns explainable job match metrics when jobSkills are supplied."""
        response = self.client.post(
            "/api/ai/analyze-resume",
            json={
                "rawText": "John Smith\njohn@example.com\nSkills: Python, FastAPI, Docker\nEducation: B.S.",
                "jobRole": "Backend Python Developer",
                "jobSkills": ["Python", "FastAPI", "PostgreSQL", "Docker"]
            }
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertEqual(data["matchedSkills"], ["Python", "FastAPI", "Docker"])
        self.assertEqual(data["missingSkills"], ["PostgreSQL"])
        self.assertEqual(data["skillMatchPercentage"], 75)
        self.assertIsNotNone(data["matchScore"])
        self.assertIsNotNone(data["matchBreakdown"])

    def test_recommend_jobs_endpoint_with_raw_text(self):
        """Verify /api/ai/recommend-jobs extracts skills from rawText and ranks overlapping jobs with reasons."""
        response = self.client.post(
            "/api/ai/recommend-jobs",
            json={
                "rawText": "Alex Dev\nSkills: Node.js, Express.js, TypeScript, PostgreSQL, Docker\nEducation: B.Tech",
                "jobs": [
                    {
                        "id": "j1",
                        "title": "Senior Backend & Cloud Engineer",
                        "company": "CloudScale",
                        "skills": ["Node.js", "Express.js", "TypeScript", "PostgreSQL", "Docker", "AWS"],
                    },
                    {
                        "id": "j2",
                        "title": "iOS Developer",
                        "company": "MobileCo",
                        "skills": ["Swift", "Xcode", "UIKit"],
                    },
                ],
            },
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]
        self.assertEqual(data["totalRecommended"], 1)
        self.assertEqual(data["jobs"][0]["jobId"], "j1")
        self.assertEqual(data["jobs"][0]["matchReason"], "Matches 5 of 6 required skills.")


if __name__ == "__main__":
    unittest.main()
