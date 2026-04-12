"""PDF ingestion — routes automatically between two extraction paths.

Text PDF    → PyMuPDF embedded text (fast, free, no LLM call)
Handwritten → Groq LLM vision OCR via pipeline/ocr.py (max 5 pages)

Detection heuristic: average embedded characters per page.
  >= 100 chars/page → text PDF
  <  100 chars/page → handwritten / scanned
"""

import os
from typing import Literal

import fitz  # PyMuPDF

from pipeline.ocr import ocr_pdf, _MAX_IMAGES

_MIN_CHARS_PER_PAGE = 100
_MAX_OCR_PAGES      = _MAX_IMAGES   # 5 — mirrors Groq's hard image-per-request limit
_MAX_TEXT_PAGES     = 15            # beyond this, LLM rate limits spiral and results degrade
_ALLOWED_EXTENSIONS = {".pdf"}


# ── Classifier ───────────────────────────────────────────────────────────────

def classify_pdf(doc: fitz.Document) -> Literal["text", "handwritten"]:
    """
    Return "text" if the PDF has enough embedded characters, else "handwritten".

    Samples ALL pages (not just the first) so a document with an image-heavy
    cover page but text content isn't misclassified.
    """
    pages     = list(doc)
    full_text = "".join(page.get_text() for page in pages)
    avg_chars = len(full_text) / len(pages)
    return "text" if avg_chars >= _MIN_CHARS_PER_PAGE else "handwritten"


# ── Internal helpers ─────────────────────────────────────────────────────────

def _extract_text_pdf(doc: fitz.Document) -> str:
    """Extract embedded text from all pages. Fast path — no LLM call."""
    return "".join(page.get_text() for page in doc)


def _open_doc(pdf_source: str | bytes) -> tuple[fitz.Document, bytes]:
    """
    Open a fitz Document from a file path or raw bytes.
    Also returns the raw bytes (reading from disk if given a path)
    so the OCR path can pass them to ocr_pdf().
    """
    if isinstance(pdf_source, str):
        ext = os.path.splitext(pdf_source)[1].lower()
        if ext not in _ALLOWED_EXTENSIONS:
            raise ValueError(
                f"Unsupported file type '{ext}'. Only PDF files are accepted."
            )
        if not os.path.exists(pdf_source):
            raise FileNotFoundError(f"File not found: '{pdf_source}'")
        with open(pdf_source, "rb") as f:
            raw_bytes = f.read()
        doc = fitz.open(pdf_source)
    else:
        raw_bytes = pdf_source
        doc       = fitz.open(stream=pdf_source, filetype="pdf")

    return doc, raw_bytes


# ── Public entry point ───────────────────────────────────────────────────────

def extract_text(pdf_source: str | bytes) -> str:
    """
    Extract all text from a PDF, routing automatically:

      Text PDF  (avg >= 100 chars/page) → PyMuPDF direct extraction
      Handwritten (avg < 100 chars/page) → Groq LLM vision OCR

    Args:
        pdf_source: File path (str) or raw PDF bytes (bytes).
                    Bytes mode is used by the FastAPI endpoint.

    Raises:
        ValueError:       Non-PDF extension, empty PDF, page-count over OCR limit,
                          or LLM returned empty transcription.
        FileNotFoundError: Path not found (path mode only).
        EnvironmentError: GROQ_API_KEY missing (handwritten path only).
        RuntimeError:     Vision API call failed after 3 retries (handwritten path only).
    """
    doc, raw_bytes = _open_doc(pdf_source)

    pages = list(doc)
    if not pages:
        raise ValueError("PDF has no pages.")

    pdf_type = classify_pdf(doc)

    if pdf_type == "text":
        if len(pages) > _MAX_TEXT_PAGES:
            raise ValueError(
                f"Your PDF has {len(pages)} pages. Text PDFs are limited to {_MAX_TEXT_PAGES} pages "
                "to keep generation fast and avoid rate limits. "
                "Please split it into smaller sections and upload each part separately."
            )
        return _extract_text_pdf(doc)

    # ── Handwritten path ─────────────────────────────────────────────────────
    if len(pages) > _MAX_OCR_PAGES:
        raise ValueError(
            f"Handwritten PDFs are limited to {_MAX_OCR_PAGES} pages "
            f"(your file has {len(pages)} pages). "
            "Please split it into smaller sections and re-upload each part."
        )

    return ocr_pdf(raw_bytes)
