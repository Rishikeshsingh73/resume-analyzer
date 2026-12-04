"""
DOCX Resume Parser using python-docx.
Extracts plain text from paragraphs, tables, and headers/footers in DOCX files,
normalizes whitespace, and strips unnecessary characters.
"""

import os
import io
from typing import Dict, Any, Union, Optional
import docx
from .cleaner import clean_text


class DOCXParsingError(Exception):
    """Raised when DOCX file cannot be parsed or read."""
    pass


def extract_text_from_docx(
    source: Union[str, bytes],
    normalize: bool = True
) -> Dict[str, Any]:
    """
    Extract plain text and structural data from a DOCX file path or raw DOCX bytes.

    Args:
        source: File path (str) or raw binary bytes (bytes) of the DOCX document.
        normalize: If True, normalizes whitespace and removes unnecessary characters.

    Returns:
        Dict containing:
            - text: Clean extracted plain text
            - raw_text: Uncleaned extracted text
            - paragraph_count: Number of non-empty paragraphs
            - table_count: Number of tables detected
            - metadata: Extracted core properties (author, title, etc.)
            - format: 'docx'
    """
    try:
        if isinstance(source, bytes):
            if len(source) == 0:
                raise DOCXParsingError("Cannot parse empty DOCX byte buffer")
            file_stream = io.BytesIO(source)
            doc = docx.Document(file_stream)
        elif isinstance(source, str):
            if not os.path.exists(source):
                raise FileNotFoundError(f"DOCX file not found at: {source}")
            if os.path.getsize(source) == 0:
                raise DOCXParsingError(f"DOCX file is empty (0 bytes): {source}")
            # Check for legacy binary .doc format
            with open(source, "rb") as f:
                header = f.read(8)
                if header.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
                    raise DOCXParsingError(
                        "Legacy binary .doc format detected. Please convert the file to .docx or .pdf for ATS parsing."
                    )
            doc = docx.Document(source)
        else:
            raise TypeError(f"Expected source as str (file path) or bytes, got {type(source).__name__}")

        text_blocks = []

        # 1. Extract headers (often contain candidate contact info)
        for section in doc.sections:
            if section.header and not section.header.is_linked_to_previous:
                header_text = "\n".join([p.text.strip() for p in section.header.paragraphs if p.text.strip()])
                if header_text:
                    text_blocks.append(header_text)

        # 2. Extract standard paragraphs
        paragraph_count = 0
        for p in doc.paragraphs:
            val = p.text.strip()
            if val:
                paragraph_count += 1
                text_blocks.append(val)

        # 3. Extract tables (resumes frequently put skills, education, or dates in tables)
        table_count = len(doc.tables)
        for table in doc.tables:
            for row in table.rows:
                # Deduplicate cells (merged cells appear multiple times in python-docx row.cells)
                seen_cells = set()
                cell_texts = []
                for cell in row.cells:
                    if cell._tc not in seen_cells:
                        seen_cells.add(cell._tc)
                        txt = cell.text.strip()
                        if txt:
                            cell_texts.append(txt)
                if cell_texts:
                    text_blocks.append(" | ".join(cell_texts))

        raw_combined = "\n\n".join(text_blocks)

        # Apply cleaning and whitespace normalization
        cleaned_combined = clean_text(raw_combined) if normalize else raw_combined

        # Extract document core properties if available
        metadata = {}
        try:
            core_props = doc.core_properties
            metadata = {
                "author": core_props.author or "",
                "title": core_props.title or "",
                "created": str(core_props.created) if core_props.created else "",
                "modified": str(core_props.modified) if core_props.modified else "",
                "category": core_props.category or ""
            }
        except Exception:
            pass

        return {
            "text": cleaned_combined,
            "raw_text": raw_combined,
            "paragraph_count": paragraph_count,
            "table_count": table_count,
            "metadata": metadata,
            "format": "docx"
        }

    except (FileNotFoundError, DOCXParsingError):
        raise
    except Exception as e:
        raise DOCXParsingError(f"Failed to parse DOCX document: {str(e)}") from e
