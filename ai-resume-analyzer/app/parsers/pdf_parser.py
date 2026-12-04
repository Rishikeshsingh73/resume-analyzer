"""
PDF Resume Parser using PyMuPDF (fitz).
Extracts plain text, normalizes whitespace, and handles multi-page PDFs,
encrypted files, and edge-case exceptions cleanly.
"""

import os
from typing import Dict, Any, Union, Optional
import pymupdf
from .cleaner import clean_text


class PDFParsingError(Exception):
    """Raised when PDF file cannot be parsed or read."""
    pass


class PasswordProtectedPDFError(PDFParsingError):
    """Raised when PDF is encrypted with a password."""
    pass


def extract_text_from_pdf(
    source: Union[str, bytes],
    normalize: bool = True
) -> Dict[str, Any]:
    """
    Extract plain text and metadata from a PDF file path or raw PDF bytes.

    Args:
        source: File path (str) or raw binary bytes (bytes) of the PDF.
        normalize: If True, normalizes whitespace and removes unnecessary characters.

    Returns:
        Dict containing:
            - text: Clean extracted plain text
            - raw_text: Uncleaned extracted text
            - page_count: Total number of pages
            - metadata: PDF document metadata (title, author, etc.)
            - format: 'pdf'
    """
    doc: Optional[pymupdf.Document] = None

    try:
        if isinstance(source, bytes):
            if len(source) == 0:
                raise PDFParsingError("Cannot parse empty PDF byte buffer")
            doc = pymupdf.open(stream=source, filetype="pdf")
        elif isinstance(source, str):
            if not os.path.exists(source):
                raise FileNotFoundError(f"PDF file not found at: {source}")
            if os.path.getsize(source) == 0:
                raise PDFParsingError(f"PDF file is empty (0 bytes): {source}")
            doc = pymupdf.open(source)
        else:
            raise TypeError(f"Expected source as str (file path) or bytes, got {type(source).__name__}")

        # Check if password protected
        if doc.is_encrypted:
            # Try authenticating with empty string (standard for some unprotected encrypted PDFs)
            auth_success = doc.authenticate("")
            if not auth_success:
                raise PasswordProtectedPDFError("PDF is password protected and cannot be opened without credentials")

        page_count = doc.page_count
        page_texts = []

        for page_num in range(page_count):
            page = doc.load_page(page_num)
            page_text = page.get_text("text")
            if page_text:
                page_texts.append(page_text)

        raw_combined = "\n\n".join(page_texts)

        # Apply cleaning and whitespace normalization
        cleaned_combined = clean_text(raw_combined) if normalize else raw_combined

        doc_metadata = {
            "title": doc.metadata.get("title", ""),
            "author": doc.metadata.get("author", ""),
            "creator": doc.metadata.get("creator", ""),
            "producer": doc.metadata.get("producer", ""),
            "creationDate": doc.metadata.get("creationDate", "")
        }

        return {
            "text": cleaned_combined,
            "raw_text": raw_combined,
            "page_count": page_count,
            "metadata": doc_metadata,
            "format": "pdf"
        }

    except (FileNotFoundError, PasswordProtectedPDFError, PDFParsingError):
        raise
    except pymupdf.FileDataError as e:
        raise PDFParsingError(f"Corrupted or invalid PDF file: {str(e)}") from e
    except Exception as e:
        raise PDFParsingError(f"Failed to parse PDF document: {str(e)}") from e
    finally:
        if doc is not None:
            try:
                doc.close()
            except Exception:
                pass
