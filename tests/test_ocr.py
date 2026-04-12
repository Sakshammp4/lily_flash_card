"""Tests for OCR pipeline — classifier, renderer, LLM vision call, and routing."""

import base64
import io
from unittest.mock import MagicMock, patch

import fitz
import pytest

from pipeline.ocr import (
    _MAX_IMAGES,
    _MAX_PAYLOAD,
    _OCR_MODEL,
    _call_vision_llm,
    ocr_pdf,
    render_pages_to_images,
)
from pipeline.ingest import (
    _MAX_OCR_PAGES,
    _MIN_CHARS_PER_PAGE,
    classify_pdf,
    extract_text,
)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _make_text_pdf(char_count: int = 300) -> bytes:
    """
    Create a PDF whose pages contain extractable text.
    Uses insert_textbox with the built-in Helvetica font so get_text()
    can actually pull the characters back out (ToUnicode is set correctly).
    """
    doc  = fitz.open()
    page = doc.new_page(width=595, height=842)  # A4
    rect = fitz.Rect(50, 50, 545, 800)
    # 'A' repeated — simple ASCII, always extractable with any PDF font
    page.insert_textbox(rect, "A" * char_count, fontname="helv", fontsize=11)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _make_blank_pdf(n_pages: int = 1) -> bytes:
    """Create a PDF with image-only pages (no embedded text → simulates handwritten)."""
    doc = fitz.open()
    for _ in range(n_pages):
        page = doc.new_page(width=595, height=842)
        # Draw a rectangle so the page isn't completely empty and can be saved
        page.draw_rect(fitz.Rect(100, 100, 200, 200), color=(0, 0, 0))
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


# ── classify_pdf ──────────────────────────────────────────────────────────────

class TestClassifyPdf:
    def test_text_pdf_classified_as_text(self):
        pdf_bytes = _make_text_pdf(char_count=300)
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        assert classify_pdf(doc) == "text"

    def test_blank_pdf_classified_as_handwritten(self):
        pdf_bytes = _make_blank_pdf()
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        assert classify_pdf(doc) == "handwritten"

    def test_boundary_enough_chars_is_text(self):
        # 200 chars is clearly above the 100 threshold
        pdf_bytes = _make_text_pdf(char_count=200)
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        assert classify_pdf(doc) == "text"

    def test_blank_page_below_threshold_is_handwritten(self):
        # A drawn-only page has 0 extractable chars → handwritten
        pdf_bytes = _make_blank_pdf(n_pages=1)
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        assert classify_pdf(doc) == "handwritten"

    def test_multi_page_averages_across_all_pages(self):
        # 2-page: page 1 = 300 chars, page 2 = blank → avg = 150 → "text"
        doc_in  = fitz.open()
        page1   = doc_in.new_page(width=595, height=842)
        page1.insert_textbox(fitz.Rect(50, 50, 545, 800), "A" * 300, fontname="helv", fontsize=11)
        page2   = doc_in.new_page(width=595, height=842)
        page2.draw_rect(fitz.Rect(10, 10, 50, 50), color=(0, 0, 0))
        buf = io.BytesIO()
        doc_in.save(buf)
        doc = fitz.open(stream=buf.getvalue(), filetype="pdf")
        # avg = (300 + 0) / 2 = 150 → text
        assert classify_pdf(doc) == "text"


# ── render_pages_to_images ────────────────────────────────────────────────────

class TestRenderPagesToImages:
    def test_returns_one_image_per_page(self):
        pdf_bytes = _make_blank_pdf(n_pages=2)
        images = render_pages_to_images(pdf_bytes)
        assert len(images) == 2

    def test_images_are_valid_base64(self):
        pdf_bytes = _make_blank_pdf()
        images = render_pages_to_images(pdf_bytes)
        for b64 in images:
            decoded = base64.b64decode(b64)
            # PNG magic bytes
            assert decoded[:4] == b"\x89PNG"

    def test_falls_back_to_low_res_when_over_limit(self):
        pdf_bytes = _make_blank_pdf(n_pages=3)
        # Patch _MAX_PAYLOAD to 1 byte to force the low-res fallback
        with patch("pipeline.ocr._MAX_PAYLOAD", 1):
            images = render_pages_to_images(pdf_bytes)
        assert len(images) == 3
        # Images should exist and be valid base64
        for b64 in images:
            assert base64.b64decode(b64)[:4] == b"\x89PNG"

    def test_single_page_pdf(self):
        pdf_bytes = _make_blank_pdf(n_pages=1)
        images = render_pages_to_images(pdf_bytes)
        assert len(images) == 1


# ── _call_vision_llm ─────────────────────────────────────────────────────────

class TestCallVisionLlm:
    def test_raises_env_error_when_no_api_key(self):
        with patch.dict("os.environ", {}, clear=True):
            with pytest.raises(EnvironmentError, match="GROQ_API_KEY"):
                _call_vision_llm(["fake_b64"])

    def test_returns_llm_text_on_success(self):
        mock_response = MagicMock()
        mock_response.content = "Extracted handwritten text"

        with patch("pipeline.ocr.ChatGroq") as MockChatGroq:
            with patch.dict("os.environ", {"GROQ_API_KEY": "test-key"}):
                MockChatGroq.return_value.invoke.return_value = mock_response
                result = _call_vision_llm(["fake_b64_image"])

        assert result == "Extracted handwritten text"

    def test_uses_correct_model(self):
        mock_response = MagicMock()
        mock_response.content = "text"

        with patch("pipeline.ocr.ChatGroq") as MockChatGroq:
            with patch.dict("os.environ", {"GROQ_API_KEY": "test-key"}):
                MockChatGroq.return_value.invoke.return_value = mock_response
                _call_vision_llm(["b64"])

        call_kwargs = MockChatGroq.call_args
        assert call_kwargs.kwargs["model"] == _OCR_MODEL

    def test_wraps_api_error_as_runtime_error(self):
        with patch("pipeline.ocr.ChatGroq") as MockChatGroq:
            with patch.dict("os.environ", {"GROQ_API_KEY": "test-key"}):
                MockChatGroq.return_value.invoke.side_effect = Exception("API down")
                with pytest.raises(RuntimeError, match="Vision LLM call failed"):
                    _call_vision_llm(["b64"])

    def test_message_includes_all_images(self):
        mock_response = MagicMock()
        mock_response.content = "ok"
        images = ["b64_1", "b64_2", "b64_3"]

        with patch("pipeline.ocr.ChatGroq") as MockChatGroq:
            with patch.dict("os.environ", {"GROQ_API_KEY": "test-key"}):
                MockChatGroq.return_value.invoke.return_value = mock_response
                _call_vision_llm(images)

        invoke_args = MockChatGroq.return_value.invoke.call_args[0][0]
        # First arg is list of messages; first message has content list
        content = invoke_args[0].content
        # First item is text prompt, remaining are images
        image_items = [c for c in content if c.get("type") == "image_url"]
        assert len(image_items) == 3
        assert image_items[0]["image_url"]["url"] == "data:image/png;base64,b64_1"


# ── ocr_pdf ───────────────────────────────────────────────────────────────────

class TestOcrPdf:
    def test_returns_extracted_text(self):
        pdf_bytes = _make_blank_pdf()

        with patch("pipeline.ocr.render_pages_to_images", return_value=["b64"]):
            with patch("pipeline.ocr._call_vision_llm", return_value="My note content"):
                result = ocr_pdf(pdf_bytes)

        assert result == "My note content"

    def test_raises_on_empty_llm_response(self):
        pdf_bytes = _make_blank_pdf()

        with patch("pipeline.ocr.render_pages_to_images", return_value=["b64"]):
            with patch("pipeline.ocr._call_vision_llm", return_value="   "):
                with pytest.raises(ValueError, match="could not extract any text"):
                    ocr_pdf(pdf_bytes)

    def test_raises_on_empty_string_response(self):
        pdf_bytes = _make_blank_pdf()

        with patch("pipeline.ocr.render_pages_to_images", return_value=["b64"]):
            with patch("pipeline.ocr._call_vision_llm", return_value=""):
                with pytest.raises(ValueError):
                    ocr_pdf(pdf_bytes)


# ── extract_text routing ──────────────────────────────────────────────────────

class TestExtractTextRouting:
    def test_text_pdf_uses_pymupdf_not_ocr(self):
        pdf_bytes = _make_text_pdf(char_count=300)

        with patch("pipeline.ingest.ocr_pdf") as mock_ocr:
            result = extract_text(pdf_bytes)

        mock_ocr.assert_not_called()
        assert len(result) > 0

    def test_handwritten_pdf_calls_ocr(self):
        pdf_bytes = _make_blank_pdf()

        with patch("pipeline.ingest.ocr_pdf", return_value="Handwritten text") as mock_ocr:
            result = extract_text(pdf_bytes)

        mock_ocr.assert_called_once_with(pdf_bytes)
        assert result == "Handwritten text"

    def test_handwritten_over_page_limit_raises(self):
        pdf_bytes = _make_blank_pdf(n_pages=_MAX_OCR_PAGES + 1)

        with pytest.raises(ValueError, match=f"limited to {_MAX_OCR_PAGES} pages"):
            extract_text(pdf_bytes)

    def test_handwritten_at_page_limit_passes(self):
        pdf_bytes = _make_blank_pdf(n_pages=_MAX_OCR_PAGES)

        with patch("pipeline.ingest.ocr_pdf", return_value="notes"):
            result = extract_text(pdf_bytes)

        assert result == "notes"

    def test_empty_pdf_raises(self):
        # Can't create a 0-page PDF via tobytes() — PyMuPDF refuses to save it.
        # Simulate the "no pages" branch by patching fitz.open to return an empty doc.
        mock_doc = MagicMock()
        mock_doc.__iter__ = MagicMock(return_value=iter([]))
        mock_doc.__len__ = MagicMock(return_value=0)

        with patch("pipeline.ingest.fitz.open", return_value=mock_doc):
            with pytest.raises(ValueError, match="no pages"):
                extract_text(b"fake-pdf-bytes")

    def test_non_pdf_extension_raises(self, tmp_path):
        txt_file = tmp_path / "notes.txt"
        txt_file.write_bytes(b"hello")
        with pytest.raises(ValueError, match="Unsupported file type"):
            extract_text(str(txt_file))

    def test_missing_file_raises(self):
        with pytest.raises(FileNotFoundError):
            extract_text("/nonexistent/path/file.pdf")
