"""
Unified Resume Parser Coordinator.
Inspects file type (PDF, DOCX, TXT), runs the appropriate parser,
and returns clean normalized text and structural metadata.
"""

import os
from typing import Dict, Any, Union, Optional
from .pdf_parser import extract_text_from_pdf, PDFParsingError
from .docx_parser import extract_text_from_docx, DOCXParsingError
from .cleaner import clean_text


class UnsupportedFileTypeError(Exception):
    """Raised when an uploaded file is not a supported resume format."""
    pass


def parse_resume_file(
    file_path: str,
    mime_type: Optional[str] = None,
    normalize: bool = True
) -> Dict[str, Any]:
    """
    Parse an uploaded resume file from disk, extracting clean plain text.

    Args:
        file_path: Path to the resume file on disk
        mime_type: Optional MIME type (e.g. 'application/pdf')
        normalize: Whether to normalize whitespace and remove unnecessary characters

    Returns:
        Dict containing:
            - text: Clean normalized plain text
            - raw_text: Original extracted text before normalization
            - format: 'pdf', 'docx', or 'txt'
            - word_count: Number of words in normalized text
            - char_count: Number of characters in normalized text
            - metadata: File and document metadata
            - success: True
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found at: {file_path}")

    lower_path = file_path.lower()
    ext = os.path.splitext(lower_path)[1]

    # PDF format
    if ext == ".pdf" or mime_type == "application/pdf":
        result = extract_text_from_pdf(file_path, normalize=normalize)
    # DOCX format
    elif (
        ext in (".docx", ".doc") or
        mime_type in (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/msword"
        )
    ):
        result = extract_text_from_docx(file_path, normalize=normalize)
    # Plain text format
    elif ext in (".txt", ".text") or mime_type == "text/plain":
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            raw_text = f.read()
        cleaned_text = clean_text(raw_text) if normalize else raw_text
        result = {
            "text": cleaned_text,
            "raw_text": raw_text,
            "metadata": {},
            "format": "txt"
        }
    else:
        raise UnsupportedFileTypeError(
            f"Unsupported resume file type: '{ext or mime_type}'. Only PDF, DOCX, and TXT files are supported."
        )

    clean_str = result.get("text", "")
    words = clean_str.split()

    return {
        "success": True,
        "text": clean_str,
        "raw_text": result.get("raw_text", ""),
        "format": result.get("format", ext.lstrip(".")),
        "word_count": len(words),
        "char_count": len(clean_str),
        "page_count": result.get("page_count"),
        "paragraph_count": result.get("paragraph_count"),
        "table_count": result.get("table_count"),
        "metadata": result.get("metadata", {}),
        "file_name": os.path.basename(file_path),
        "file_size": os.path.getsize(file_path)
    }


def parse_resume_bytes(
    file_bytes: bytes,
    file_name: str,
    mime_type: Optional[str] = None,
    normalize: bool = True
) -> Dict[str, Any]:
    """
    Parse an in-memory resume byte buffer directly (e.g. from an HTTP multipart upload).
    """
    if not file_bytes:
        raise ValueError("Cannot parse empty file bytes")

    lower_name = file_name.lower()
    ext = os.path.splitext(lower_name)[1]

    if ext == ".pdf" or mime_type == "application/pdf" or file_bytes.startswith(b"%PDF-"):
        result = extract_text_from_pdf(file_bytes, normalize=normalize)
    elif (
        ext in (".docx", ".doc") or
        mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document" or
        file_bytes.startswith(b"PK\x03\x04")
    ):
        result = extract_text_from_docx(file_bytes, normalize=normalize)
    elif ext in (".txt", ".text") or mime_type == "text/plain":
        raw_text = file_bytes.decode("utf-8", errors="replace")
        cleaned_text = clean_text(raw_text) if normalize else raw_text
        result = {
            "text": cleaned_text,
            "raw_text": raw_text,
            "metadata": {},
            "format": "txt"
        }
    else:
        raise UnsupportedFileTypeError(
            f"Unsupported resume file type: '{ext or mime_type}'. Only PDF, DOCX, and TXT files are supported."
        )

    clean_str = result.get("text", "")
    words = clean_str.split()

    return {
        "success": True,
        "text": clean_str,
        "raw_text": result.get("raw_text", ""),
        "format": result.get("format", ext.lstrip(".")),
        "word_count": len(words),
        "char_count": len(clean_str),
        "page_count": result.get("page_count"),
        "paragraph_count": result.get("paragraph_count"),
        "table_count": result.get("table_count"),
        "metadata": result.get("metadata", {}),
        "file_name": file_name,
        "file_size": len(file_bytes)
    }
