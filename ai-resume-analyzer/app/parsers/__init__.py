"""
Resume parsers package: PDF, DOCX, text cleaning, and unified parser.
"""

from .cleaner import (
    clean_text,
    normalize_whitespace,
    remove_unnecessary_characters,
    normalize_unicode_punctuation,
    normalize_bullets
)
from .pdf_parser import extract_text_from_pdf, PDFParsingError, PasswordProtectedPDFError
from .docx_parser import extract_text_from_docx, DOCXParsingError
from .resume_parser import (
    parse_resume_file,
    parse_resume_bytes,
    UnsupportedFileTypeError
)
from .skill_extractor import (
    SkillExtractor,
    SKILLS_DICTIONARY,
    extract_skills,
    extract_education,
    extract_experience,
    extract_resume_entities
)

__all__ = [
    "clean_text",
    "normalize_whitespace",
    "remove_unnecessary_characters",
    "normalize_unicode_punctuation",
    "normalize_bullets",
    "extract_text_from_pdf",
    "PDFParsingError",
    "PasswordProtectedPDFError",
    "extract_text_from_docx",
    "DOCXParsingError",
    "parse_resume_file",
    "parse_resume_bytes",
    "UnsupportedFileTypeError",
    "SkillExtractor",
    "SKILLS_DICTIONARY",
    "extract_skills",
    "extract_education",
    "extract_experience",
    "extract_resume_entities"
]
