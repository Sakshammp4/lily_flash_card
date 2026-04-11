"""Integration tests for the FastAPI /upload endpoint.

All LLM calls and PDF extraction are mocked — no real API key or PDF needed.
"""

from io import BytesIO
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from api.main import app
from pipeline.generate import Flashcard

# ------------------------------------------------------------------
# Shared test data
# ------------------------------------------------------------------

_SAMPLE_CARD = Flashcard(
    question="What is a virtual environment?",
    answer="An isolated Python environment with its own packages and interpreter.",
    difficulty="easy",
    tags=["python", "virtual-environment"],
    example="python -m venv myenv creates a fresh environment in ./myenv",
    analogy=None,
    hint="Think about what 'isolated' means for a Python project.",
    common_mistake="Forgetting to activate the environment before installing packages.",
)

_RICHER_CARD = Flashcard(
    question="What is a virtual environment?",
    answer="An isolated Python runtime.",
    difficulty="easy",
    tags=["python"],
    example="python -m venv myenv",
    analogy="Like a separate room for each project.",
    hint="Think isolation.",
    common_mistake="Not activating before pip install.",
)

_PDF_BYTES = b"%PDF-1.4 fake pdf content for testing"


# ------------------------------------------------------------------
# Fixtures
# ------------------------------------------------------------------

@pytest.fixture
def client():
    """
    TestClient as a context manager so the lifespan runs.
    This ensures app.state.semaphore and app.state.executor are initialised
    before any request hits the endpoint.
    """
    with TestClient(app) as c:
        yield c


def _post_pdf(client, filename: str = "notes.pdf", extra_data: dict | None = None):
    return client.post(
        "/upload",
        files={"file": (filename, BytesIO(_PDF_BYTES), "application/pdf")},
        data=extra_data or {},
    )


# ------------------------------------------------------------------
# Happy path
# ------------------------------------------------------------------

@patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD])
@patch("api.routes.upload.extract_text", return_value="Study content about virtual environments.")
def test_upload_returns_deck_structure(mock_extract, mock_generate, client):
    response = _post_pdf(client)
    assert response.status_code == 200
    body = response.json()
    assert "deck_title" in body
    assert "generated_at" in body
    assert body["card_count"] == 1
    assert len(body["cards"]) == 1
    assert body["cards"][0]["question"] == "What is a virtual environment?"


@patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD])
@patch("api.routes.upload.extract_text", return_value="Study content.")
def test_upload_with_custom_title(mock_extract, mock_generate, client):
    response = client.post(
        "/upload",
        files={"file": ("notes.pdf", BytesIO(_PDF_BYTES), "application/pdf")},
        data={"title": "My Custom Deck"},
    )
    assert response.status_code == 200
    assert response.json()["deck_title"] == "My Custom Deck"


@patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD])
@patch("api.routes.upload.generate_deck_title", return_value="Algebra Quadratic Equations")
@patch("api.routes.upload.extract_text", return_value="Study content.")
def test_upload_without_title_uses_llm_title(mock_extract, mock_title, mock_generate, client):
    response = _post_pdf(client, filename="algebra_notes.pdf")
    assert response.status_code == 200
    assert response.json()["deck_title"] == "Algebra Quadratic Equations"


@patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD])
@patch("api.routes.upload.generate_deck_title", return_value=None)
@patch("api.routes.upload.extract_text", return_value="Study content.")
def test_upload_without_title_falls_back_to_filename(mock_extract, mock_title, mock_generate, client):
    response = _post_pdf(client, filename="algebra_notes.pdf")
    assert response.status_code == 200
    assert response.json()["deck_title"] == "algebra_notes"


# ------------------------------------------------------------------
# Error paths
# ------------------------------------------------------------------

def test_upload_non_pdf_extension_returns_400(client):
    response = client.post(
        "/upload",
        files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
    )
    assert response.status_code == 400
    assert "PDF" in response.json()["detail"]


@patch(
    "api.routes.upload.extract_text",
    side_effect=ValueError(
        "This PDF appears to be handwritten or scanned. Please upload a typed PDF."
    ),
)
def test_upload_handwritten_pdf_returns_400(mock_extract, client):
    response = _post_pdf(client)
    assert response.status_code == 400
    assert "handwritten" in response.json()["detail"].lower()


@patch("api.routes.upload.generate_deck", return_value=[])
@patch("api.routes.upload.extract_text", return_value="Valid content.")
def test_upload_no_cards_returns_422(mock_extract, mock_generate, client):
    response = _post_pdf(client)
    assert response.status_code == 422


@patch(
    "api.routes.upload.generate_deck",
    side_effect=EnvironmentError("GROQ_API_KEY is not set."),
)
@patch("api.routes.upload.extract_text", return_value="Valid content.")
def test_upload_missing_api_key_returns_500(mock_extract, mock_generate, client):
    response = _post_pdf(client)
    assert response.status_code == 500
    assert "GROQ_API_KEY" in response.json()["detail"]


# ------------------------------------------------------------------
# Deduplication (end-to-end through the endpoint)
# ------------------------------------------------------------------

@patch(
    "api.routes.upload.generate_deck",
    return_value=[_SAMPLE_CARD, _RICHER_CARD],  # two near-identical questions
)
@patch("api.routes.upload.extract_text", return_value="Study content.")
def test_upload_deduplicates_similar_cards(mock_extract, mock_generate, client):
    response = _post_pdf(client)
    assert response.status_code == 200
    body = response.json()
    # Two near-identical cards should collapse to one
    assert body["card_count"] == 1


# ------------------------------------------------------------------
# Health endpoint
# ------------------------------------------------------------------

def test_health_returns_ok(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "pipeline_slots_free" in body


# ------------------------------------------------------------------
# Back-pressure: 503 at capacity
# ------------------------------------------------------------------

def test_upload_returns_503_when_at_capacity(client):
    """If pending requests == MAX_PENDING the endpoint rejects immediately with 503."""
    from api.routes.upload import MAX_PENDING
    original = app.state.pending
    app.state.pending = MAX_PENDING
    try:
        response = _post_pdf(client)
        assert response.status_code == 503
        assert "capacity" in response.json()["detail"].lower()
    finally:
        app.state.pending = original


# ------------------------------------------------------------------
# Back-pressure: 503 on pipeline slot timeout
# ------------------------------------------------------------------

def test_upload_returns_503_when_pipeline_slot_times_out(client):
    """If all pipeline slots are occupied and the timeout fires, return 503."""
    import asyncio

    original_semaphore = app.state.semaphore
    original_timeout = app.state.queue_wait_timeout

    # Replace the semaphore with one that has no available slots (simulates
    # all 10 workers busy) and shrink the timeout so the test doesn't hang.
    app.state.semaphore = asyncio.Semaphore(0)
    app.state.queue_wait_timeout = 0.05  # 50 ms — fast enough for tests

    try:
        with patch("api.routes.upload.extract_text", return_value="Valid study content."):
            response = _post_pdf(client)
        assert response.status_code == 503
        assert "busy" in response.json()["detail"].lower()
    finally:
        app.state.semaphore = original_semaphore
        app.state.queue_wait_timeout = original_timeout
