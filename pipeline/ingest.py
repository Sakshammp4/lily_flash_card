"""PDF ingestion using PyMuPDF — extracts raw text and detects handwritten PDFs."""

import os

import fitz  # PyMuPDF


# Threshold: if fewer than this many characters per page on average,
# the PDF is likely scanned/handwritten with no embedded text.
_MIN_CHARS_PER_PAGE = 100

_ALLOWED_EXTENSIONS = {".pdf"}


def extract_text(pdf_source: str | bytes) -> str:
    """
    Extract all embedded text from a PDF.

    Args:
        pdf_source: Either a file path (str) or raw PDF bytes (bytes).
                    Bytes mode is used by the FastAPI endpoint to avoid
                    writing uploaded files to disk.

    Raises:
        ValueError: if the file extension is not .pdf (path mode only),
                    if the PDF has no pages, or if it appears handwritten/scanned.
        FileNotFoundError: if the path does not exist (path mode only).
    """
    if isinstance(pdf_source, str):
        ext = os.path.splitext(pdf_source)[1].lower()
        if ext not in _ALLOWED_EXTENSIONS:
            raise ValueError(
                f"Unsupported file type '{ext}'. Only PDF files are accepted."
            )
        if not os.path.exists(pdf_source):
            raise FileNotFoundError(f"File not found: '{pdf_source}'")
        doc = fitz.open(pdf_source)
    else:
        # bytes path — used by the API (uploaded file content)
        doc = fitz.open(stream=pdf_source, filetype="pdf")

    pages = list(doc)

    if not pages:
        raise ValueError("PDF has no pages.")

    full_text = ""
    for page in pages:
        full_text += page.get_text()

    avg_chars = len(full_text) / len(pages)
    if avg_chars < _MIN_CHARS_PER_PAGE:
        raise ValueError(
            "This PDF appears to be handwritten or scanned (very little embedded text). "
            "Please try a typed/digital PDF. Full OCR support is coming in a later version."
        )

    return full_text
