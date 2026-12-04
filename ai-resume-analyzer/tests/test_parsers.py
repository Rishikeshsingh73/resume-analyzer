"""
Unit and integration tests for PDF, DOCX parsers, and text cleaner.
Covers whitespace normalization, unnecessary character removal, multi-page PDFs,
DOCX paragraphs and tables, error conditions, and API endpoints.
"""

import os
import sys
import unittest
import tempfile
import io
import pymupdf
import docx

# Add project root to path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.parsers.cleaner import (
    clean_text,
    normalize_whitespace,
    remove_unnecessary_characters,
    normalize_unicode_punctuation,
    normalize_bullets
)
from app.parsers.pdf_parser import extract_text_from_pdf, PDFParsingError
from app.parsers.docx_parser import extract_text_from_docx, DOCXParsingError
from app.parsers.resume_parser import (
    parse_resume_file,
    parse_resume_bytes,
    UnsupportedFileTypeError
)
from app.analyzer import extract_contact_info, extract_skills, calculate_ats_score


class TestTextCleaner(unittest.TestCase):
    """Tests for whitespace normalization and unnecessary character removal."""

    def test_normalize_whitespace_basic(self):
        raw = "  Jane   Doe  \t\t\t\n\n\n\nSoftware   Engineer  \n"
        cleaned = normalize_whitespace(raw)
        self.assertEqual(cleaned, "Jane Doe\n\nSoftware Engineer")

    def test_remove_unnecessary_characters(self):
        # Includes null bytes, control chars, zero-width spaces, replacement char
        raw = "Python\x00Developer\x07with\u200B4 years\uFFFDexperience\x1F."
        cleaned = remove_unnecessary_characters(raw)
        self.assertEqual(cleaned, "PythonDeveloperwith4 yearsexperience.")

    def test_normalize_unicode_punctuation(self):
        raw = "“Expert” in ‘React’ — building high-performance web-apps… 2026."
        cleaned = normalize_unicode_punctuation(raw)
        self.assertEqual(cleaned, '"Expert" in \'React\' - building high-performance web-apps... 2026.')

    def test_normalize_bullets(self):
        raw = "• Developed REST APIs with FastAPI\n● Maintained PostgreSQL databases\n▪ Deployed with Docker"
        cleaned = normalize_bullets(raw)
        lines = cleaned.split("\n")
        self.assertTrue(lines[0].startswith("- Developed"))
        self.assertTrue(lines[1].startswith("- Maintained"))
        self.assertTrue(lines[2].startswith("- Deployed"))

    def test_full_clean_text_pipeline(self):
        dirty_resume_snippet = """
           PRIYA SHARMA   \t\t
        Senior Full Stack Engineer \x00\x08

        • Built scalable cloud services using Python, FastAPI & React.js.\u200B
        ● Improved query latency by 45% using Redis caching.\x07
        ▪ Mentored 5 junior engineers and led sprint planning.


        \n\n\n\n
        Skills: “Docker”, ‘Kubernetes’, SQL — CI/CD…
        """
        result = clean_text(dirty_resume_snippet)

        # Check whitespace normalized
        self.assertNotIn("   ", result)
        self.assertNotIn("\t", result)
        self.assertNotIn("\n\n\n", result)

        # Check control chars removed
        self.assertNotIn("\x00", result)
        self.assertNotIn("\x08", result)
        self.assertNotIn("\x07", result)
        self.assertNotIn("\u200B", result)

        # Check bullets normalized to standard "- "
        self.assertIn("- Built scalable cloud services", result)
        self.assertIn("- Improved query latency", result)
        self.assertIn("- Mentored 5 junior engineers", result)

        # Check quotes and dashes standardized
        self.assertIn('"Docker"', result)
        self.assertIn("'Kubernetes'", result)
        self.assertIn("- CI/CD", result)


class TestPDFParser(unittest.TestCase):
    """Tests for PyMuPDF PDF parsing."""

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()

    def tearDown(self):
        self.temp_dir.cleanup()

    def create_sample_pdf(self, pages_text: list) -> str:
        pdf_path = os.path.join(self.temp_dir.name, "sample_resume.pdf")
        doc = pymupdf.open()
        for page_text in pages_text:
            page = doc.new_page(width=595, height=842)
            page.insert_text((50, 72), page_text)
        doc.save(pdf_path)
        doc.close()
        return pdf_path

    def test_extract_text_from_pdf_file(self):
        sample_text = (
            "Alex Morgan\n"
            "Email: alex.morgan@example.com\n"
            "• 5+ years experience in Full Stack Development\n"
            "• Proficient in Python, React.js, Node.js, and PostgreSQL"
        )
        pdf_path = self.create_sample_pdf([sample_text])

        res = extract_text_from_pdf(pdf_path, normalize=True)
        self.assertEqual(res["format"], "pdf")
        self.assertEqual(res["page_count"], 1)
        self.assertIn("Alex Morgan", res["text"])
        self.assertIn("alex.morgan@example.com", res["text"])
        self.assertIn("Python", res["text"])

    def test_extract_text_from_multi_page_pdf(self):
        page1 = "Page 1: Jane Doe\nSummary: Lead Architect\nSkills: Python, AWS, Docker"
        page2 = "Page 2: Work History\nSenior Engineer at Tech Corp\nEducation: B.Tech in CS"
        pdf_path = self.create_sample_pdf([page1, page2])

        res = extract_text_from_pdf(pdf_path, normalize=True)
        self.assertEqual(res["page_count"], 2)
        self.assertIn("Page 1: Jane Doe", res["text"])
        self.assertIn("Page 2: Work History", res["text"])

    def test_extract_text_from_pdf_bytes(self):
        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text((50, 50), "In-memory PDF text extraction test")
        pdf_bytes = doc.tobytes()
        doc.close()

        res = extract_text_from_pdf(pdf_bytes, normalize=True)
        self.assertIn("In-memory PDF text extraction test", res["text"])

    def test_pdf_file_not_found(self):
        with self.assertRaises(FileNotFoundError):
            extract_text_from_pdf("non_existent_file.pdf")

    def test_empty_pdf_buffer(self):
        with self.assertRaises(PDFParsingError):
            extract_text_from_pdf(b"")


class TestDOCXParser(unittest.TestCase):
    """Tests for python-docx DOCX parsing."""

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()

    def tearDown(self):
        self.temp_dir.cleanup()

    def create_sample_docx(self, paragraphs: list, tables_data: list = None) -> str:
        docx_path = os.path.join(self.temp_dir.name, "sample_resume.docx")
        doc = docx.Document()
        for p in paragraphs:
            doc.add_paragraph(p)

        if tables_data:
            for table_rows in tables_data:
                table = doc.add_table(rows=len(table_rows), cols=len(table_rows[0]))
                for r_idx, row in enumerate(table_rows):
                    for c_idx, cell_value in enumerate(row):
                        table.rows[r_idx].cells[c_idx].text = cell_value

        doc.save(docx_path)
        return docx_path

    def test_extract_text_from_docx_paragraphs(self):
        paragraphs = [
            "Devin Vance",
            "devin@example.com | (555) 123-4567 | linkedin.com/in/devin-vance",
            "Full Stack Developer specializing in React and Node.js."
        ]
        docx_path = self.create_sample_docx(paragraphs)

        res = extract_text_from_docx(docx_path, normalize=True)
        self.assertEqual(res["format"], "docx")
        self.assertIn("Devin Vance", res["text"])
        self.assertIn("devin@example.com", res["text"])
        self.assertIn("React and Node.js", res["text"])

    def test_extract_text_from_docx_tables(self):
        paragraphs = ["Candidate Resume"]
        table_data = [
            ["Skill Category", "Proficiency"],
            ["Frontend", "React.js, TypeScript, Tailwind CSS"],
            ["Backend", "Python, FastAPI, Express.js, PostgreSQL"]
        ]
        docx_path = self.create_sample_docx(paragraphs, tables_data=[table_data])

        res = extract_text_from_docx(docx_path, normalize=True)
        self.assertEqual(res["table_count"], 1)
        self.assertIn("React.js, TypeScript, Tailwind CSS", res["text"])
        self.assertIn("FastAPI, Express.js, PostgreSQL", res["text"])

    def test_extract_text_from_docx_bytes(self):
        doc = docx.Document()
        doc.add_paragraph("In-memory DOCX text test")
        buf = io.BytesIO()
        doc.save(buf)
        buf_bytes = buf.getvalue()

        res = extract_text_from_docx(buf_bytes, normalize=True)
        self.assertIn("In-memory DOCX text test", res["text"])

    def test_docx_file_not_found(self):
        with self.assertRaises(FileNotFoundError):
            extract_text_from_docx("non_existent_file.docx")

    def test_empty_docx_buffer(self):
        with self.assertRaises(DOCXParsingError):
            extract_text_from_docx(b"")


class TestResumeParserCoordinator(unittest.TestCase):
    """Tests for unified parse_resume_file and parse_resume_bytes."""

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_parse_pdf_file_coordinator(self):
        pdf_path = os.path.join(self.temp_dir.name, "resume.pdf")
        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text((50, 50), "Priya Sharma\nEmail: priya@test.com\nSkills: Python, FastAPI, Docker")
        doc.save(pdf_path)
        doc.close()

        result = parse_resume_file(pdf_path, normalize=True)
        self.assertTrue(result["success"])
        self.assertEqual(result["format"], "pdf")
        self.assertGreater(result["word_count"], 5)
        self.assertIn("Priya Sharma", result["text"])
        self.assertIn("FastAPI", result["text"])

    def test_parse_docx_file_coordinator(self):
        docx_path = os.path.join(self.temp_dir.name, "resume.docx")
        doc = docx.Document()
        doc.add_paragraph("Vikram Rao\nPhone: +91-9876543210\nExpertise: React.js, TypeScript")
        doc.save(docx_path)

        result = parse_resume_file(docx_path, normalize=True)
        self.assertTrue(result["success"])
        self.assertEqual(result["format"], "docx")
        self.assertIn("Vikram Rao", result["text"])
        self.assertIn("React.js", result["text"])

    def test_unsupported_file_type(self):
        bad_path = os.path.join(self.temp_dir.name, "image.png")
        with open(bad_path, "wb") as f:
            f.write(b"fake-png-content")

        with self.assertRaises(UnsupportedFileTypeError):
            parse_resume_file(bad_path)


class TestResumeAnalyzer(unittest.TestCase):
    """Tests for contact extraction, skill matching, and ATS score."""

    def test_contact_and_skills_extraction(self):
        sample_text = (
            "Rohit Verma\n"
            "Email: rohit.verma@techcorp.in\n"
            "Phone: +91-9876543210\n"
            "LinkedIn: linkedin.com/in/rohit-verma\n"
            "GitHub: github.com/rohit-verma\n"
            "Work Experience: 4 years as Full Stack Engineer.\n"
            "Skills: Python, FastAPI, Docker, Kubernetes, React.js, PostgreSQL, Git\n"
            "Education: Bachelor of Engineering in Computer Science"
        )
        contact = extract_contact_info(sample_text)
        self.assertEqual(contact["email"], "rohit.verma@techcorp.in")
        self.assertIn("9876543210", contact["phone"])
        self.assertEqual(contact["linkedin"], "https://linkedin.com/in/rohit-verma")
        self.assertEqual(contact["github"], "https://github.com/rohit-verma")

        skills = extract_skills(sample_text)
        self.assertIn("Python", skills)
        self.assertIn("FastAPI", skills)
        self.assertIn("Docker", skills)
        self.assertIn("Kubernetes", skills)
        self.assertIn("React.js", skills)
        self.assertIn("PostgreSQL", skills)

        ats = calculate_ats_score(sample_text, skills, contact)
        self.assertGreaterEqual(ats["atsScore"], 70)
        self.assertIn("breakdown", ats)


class TestFastAPIEndpoints(unittest.TestCase):
    """Tests for FastAPI HTTP endpoints."""

    @classmethod
    def setUpClass(cls):
        from fastapi.testclient import TestClient
        from main import app
        cls.client = TestClient(app)
        cls.temp_dir = tempfile.TemporaryDirectory()

    @classmethod
    def tearDownClass(cls):
        cls.temp_dir.cleanup()

    def test_health_check_endpoint(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["service"], "ai-resume-analyzer")

    def test_parse_pdf_endpoint(self):
        pdf_path = os.path.join(self.temp_dir.name, "api_test_resume.pdf")
        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text((50, 50), "Priya Sharma - Senior Python Developer\nSkills: Python, FastAPI, Docker")
        doc.save(pdf_path)
        doc.close()

        res = self.client.post("/api/ai/parse-resume", json={"filePath": pdf_path, "fileType": "application/pdf"})
        self.assertEqual(res.status_code, 200)
        data = res.json()["data"]
        self.assertIn("Priya Sharma", data["text"])
        self.assertEqual(data["format"], "pdf")

    def test_parse_file_upload_endpoint(self):
        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text((50, 50), "Direct Upload Candidate\nSkills: React, Node.js")
        pdf_bytes = doc.tobytes()
        doc.close()

        files = {"file": ("direct_resume.pdf", pdf_bytes, "application/pdf")}
        res = self.client.post("/api/ai/parse-resume", files=files)
        self.assertEqual(res.status_code, 200)
        data = res.json()["data"]
        self.assertIn("Direct Upload Candidate", data["text"])

    def test_analyze_resume_endpoint(self):
        pdf_path = os.path.join(self.temp_dir.name, "analyze_test_resume.pdf")
        doc = pymupdf.open()
        page = doc.new_page()
        content = (
            "Kavita Patel\n"
            "Email: kavita.patel@test.com\n"
            "Phone: +91-9988776655\n"
            "Experience: 5 years at CloudSolutions Inc.\n"
            "Skills: Python, FastAPI, React.js, PostgreSQL, Docker, AWS\n"
            "Accomplishments: Improved API performance by 40% for 100000 users.\n"
            "Education: Master of Technology"
        )
        page.insert_text((50, 50), content)
        doc.save(pdf_path)
        doc.close()

        res = self.client.post("/api/ai/analyze-resume", json={"filePath": pdf_path, "fileType": "application/pdf"})
        self.assertEqual(res.status_code, 200)
        payload = res.json()
        self.assertEqual(payload["status"], "success")
        data = payload["data"]
        self.assertGreaterEqual(data["atsScore"], 80)
        self.assertIn("Python", data["matchedSkills"])
        self.assertEqual(data["parsedData"]["contactInfo"]["email"], "kavita.patel@test.com")


if __name__ == "__main__":
    unittest.main(verbosity=2)
