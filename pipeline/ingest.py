"""PDF ingestion using PyMuPDF — extracts raw text and detects handwritten PDFs."""

import fitz  # PyMuPDF


# Threshold: if fewer than this many characters per page on average,
# the PDF is likely scanned/handwritten with no embedded text.
_MIN_CHARS_PER_PAGE = 100


def extract_text(pdf_path: str) -> str:
    """
    Extract all embedded text from a PDF.

    Raises:
        ValueError: if the PDF appears to be handwritten or scanned
                    (insufficient embedded text).
        FileNotFoundError: if the path does not exist.
    """
    doc = fitz.open(pdf_path)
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
