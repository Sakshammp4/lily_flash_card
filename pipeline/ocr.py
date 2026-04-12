"""LLM-based OCR for handwritten/scanned PDFs using Groq vision.

Sends up to 5 page images in a single request to:
  meta-llama/llama-4-scout-17b-16e-instruct

Groq limits (hard constraints built into this module):
  - Max 5 images per request
  - Max 4 MB total base64 payload
  - Max 33 MP per image (~33 177 600 px)
"""

import base64
import logging
import os

import fitz  # PyMuPDF — already a project dependency
from dotenv import load_dotenv
from langchain_core.messages import HumanMessage
from langchain_groq import ChatGroq
from tenacity import (
    before_sleep_log,
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

load_dotenv()

_OCR_MODEL   = "meta-llama/llama-4-scout-17b-16e-instruct"
_SCALE_HIGH  = 1.5     # ~144 DPI — preferred quality
_SCALE_LOW   = 0.9     # ~86 DPI  — fallback if payload is too large
_MAX_PAYLOAD = 3_600_000   # 3.6 MB in base64 chars — gives ~10 % headroom under 4 MB
_MAX_IMAGES  = 5           # hard Groq limit

_PROMPT = (
    "You are a precise transcription assistant. "
    "The images show handwritten notes. "
    "Transcribe every word exactly as written, preserving headings, "
    "bullet points, numbered lists, and paragraph breaks. "
    "Output only the transcribed text — no commentary, no corrections, "
    "no formatting changes."
)

logger = logging.getLogger("lilyflashcard.ocr")


# ── Rendering ────────────────────────────────────────────────────────────────

def render_pages_to_images(pdf_bytes: bytes) -> list[str]:
    """
    Render every page of a PDF to a base64-encoded PNG string.

    Tries _SCALE_HIGH first. If the total payload exceeds _MAX_PAYLOAD,
    re-renders at _SCALE_LOW. This keeps us safely under the 4 MB Groq limit
    without sacrificing quality unless necessary.

    Returns:
        List of base64 PNG strings (one per page).
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")

    def _render(scale: float) -> list[str]:
        mat = fitz.Matrix(scale, scale)
        result = []
        for page in doc:
            pixmap  = page.get_pixmap(matrix=mat)
            png     = pixmap.tobytes("png")
            result.append(base64.b64encode(png).decode())
        return result

    images     = _render(_SCALE_HIGH)
    total_size = sum(len(b) for b in images)

    if total_size > _MAX_PAYLOAD:
        logger.info(
            "OCR payload %.1f KB > limit; re-rendering at reduced resolution",
            total_size / 1024,
        )
        images     = _render(_SCALE_LOW)
        total_size = sum(len(b) for b in images)

    logger.info(
        "OCR: rendered %d page(s), total payload %.1f KB",
        len(images),
        total_size / 1024,
    )
    return images


# ── LLM vision call ──────────────────────────────────────────────────────────

@retry(
    retry=retry_if_exception_type(RuntimeError),
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=10),
    before_sleep=before_sleep_log(logger, logging.WARNING),
    reraise=True,
)
def _call_vision_llm(b64_images: list[str]) -> str:
    """
    Send all page images in one Groq vision request.

    All pages travel in a single API call because:
    1. Groq allows up to 5 images per request.
    2. One call = one latency hop instead of N sequential hops.
    3. The model sees all pages together → better context for multi-page notes.

    Raises:
        EnvironmentError: GROQ_API_KEY missing.
        RuntimeError: API call failed (retried up to 3×).
    """
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise EnvironmentError("GROQ_API_KEY is not set. Add it to your .env file.")

    content: list[dict] = [{"type": "text", "text": _PROMPT}]
    for b64 in b64_images:
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:image/png;base64,{b64}"},
        })

    try:
        llm      = ChatGroq(model=_OCR_MODEL, temperature=0, api_key=api_key)
        response = llm.invoke([HumanMessage(content=content)])
        return str(response.content)
    except EnvironmentError:
        raise
    except Exception as exc:
        raise RuntimeError(f"Vision LLM call failed: {exc}") from exc


# ── Public entry point ───────────────────────────────────────────────────────

def ocr_pdf(pdf_bytes: bytes) -> str:
    """
    Extract text from a handwritten/scanned PDF using Groq LLM vision.

    Caller is responsible for ensuring len(pages) <= _MAX_IMAGES before
    calling this function (enforced in ingest.py).

    Raises:
        ValueError: LLM returned empty transcription.
        EnvironmentError: GROQ_API_KEY missing.
        RuntimeError: Vision API call failed after 3 retries.
    """
    images = render_pages_to_images(pdf_bytes)
    text   = _call_vision_llm(images)

    if not text or not text.strip():
        raise ValueError(
            "The LLM could not extract any text from this handwritten PDF. "
            "Make sure the pages are clear and well-lit, then re-upload."
        )

    logger.info("OCR complete — extracted %d characters", len(text))
    return text
