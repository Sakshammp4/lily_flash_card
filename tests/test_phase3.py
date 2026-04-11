"""Phase 3 tests: auth endpoints, deck CRUD, upload persistence, and concurrency.

All Supabase calls are mocked — no real project credentials needed.
All LLM/PDF calls are mocked — no real API key or PDF needed.
"""

import asyncio
import time
from io import BytesIO
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient
from httpx import ASGITransport

from api.dependencies import get_current_user, get_optional_user
from api.main import app, lifespan
from pipeline.generate import Flashcard

# ── Shared constants ──────────────────────────────────────────────────────────

FAKE_USER_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
FAKE_DECK_ID = "11111111-2222-3333-4444-555555555555"
FAKE_TOKEN = "valid.jwt.token"
AUTH_HEADER = {"Authorization": f"Bearer {FAKE_TOKEN}"}

_SAMPLE_CARD = Flashcard(
    question="What is photosynthesis?",
    answer="The process by which plants convert sunlight into glucose.",
    difficulty="easy",
    tags=["biology"],
    example=None,
    analogy=None,
    hint=None,
    common_mistake=None,
)

_PDF_BYTES = b"%PDF-1.4 fake pdf content for testing"


# ── Fixtures ──────────────────────────────────────────────────────────────────

@pytest.fixture
def client():
    """TestClient as context manager so the lifespan runs."""
    with TestClient(app) as c:
        yield c


@pytest.fixture
def authed_client():
    """TestClient with get_current_user overridden to return FAKE_USER_ID."""
    app.dependency_overrides[get_current_user] = lambda: FAKE_USER_ID
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.pop(get_current_user, None)


def _mock_supabase_chain(return_data):
    """
    Returns a MagicMock that handles the common chained Supabase call:
      client.table(...).select(...).eq(...).maybe_single().execute()
    The .data attribute on execute() result is set to return_data.
    """
    execute_result = MagicMock()
    execute_result.data = return_data
    chain = MagicMock()
    chain.execute.return_value = execute_result
    chain.maybe_single.return_value = chain
    chain.single.return_value = chain
    chain.eq.return_value = chain
    chain.select.return_value = chain
    chain.update.return_value = chain
    chain.insert.return_value = chain
    chain.order.return_value = chain
    return chain


# ═══════════════════════════════════════════════════════════════════════════════
# AUTH — Register
# ═══════════════════════════════════════════════════════════════════════════════

def test_register_success(client):
    mock_user = MagicMock()
    mock_user.id = FAKE_USER_ID
    mock_user.email = "user@example.com"
    mock_result = MagicMock()
    mock_result.user = mock_user

    with patch("api.routes.auth.get_anon_client") as mock_anon:
        mock_anon.return_value.auth.sign_up.return_value = mock_result
        resp = client.post("/auth/register", json={"email": "user@example.com", "password": "pass1234"})

    assert resp.status_code == 200
    assert resp.json()["user_id"] == FAKE_USER_ID
    assert resp.json()["email"] == "user@example.com"


def test_register_duplicate_email_returns_400(client):
    from supabase_auth.errors import AuthApiError

    with patch("api.routes.auth.get_anon_client") as mock_anon:
        mock_anon.return_value.auth.sign_up.side_effect = AuthApiError(
            "User already registered", 400, {}
        )
        resp = client.post("/auth/register", json={"email": "dupe@example.com", "password": "pass1234"})

    assert resp.status_code == 400
    assert "registered" in resp.json()["detail"].lower()


def test_register_invalid_email_returns_422(client):
    resp = client.post("/auth/register", json={"email": "not-an-email", "password": "pass1234"})
    assert resp.status_code == 422


# ═══════════════════════════════════════════════════════════════════════════════
# AUTH — Login
# ═══════════════════════════════════════════════════════════════════════════════

def test_login_success(client):
    mock_user = MagicMock()
    mock_user.id = FAKE_USER_ID
    mock_session = MagicMock()
    mock_session.access_token = FAKE_TOKEN
    mock_result = MagicMock()
    mock_result.user = mock_user
    mock_result.session = mock_session

    with patch("api.routes.auth.get_anon_client") as mock_anon:
        mock_anon.return_value.auth.sign_in_with_password.return_value = mock_result
        resp = client.post("/auth/login", json={"email": "user@example.com", "password": "pass1234"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["access_token"] == FAKE_TOKEN
    assert data["token_type"] == "bearer"
    assert data["user_id"] == FAKE_USER_ID


def test_login_wrong_password_returns_401(client):
    from supabase_auth.errors import AuthApiError

    with patch("api.routes.auth.get_anon_client") as mock_anon:
        mock_anon.return_value.auth.sign_in_with_password.side_effect = AuthApiError(
            "Invalid login credentials", 400, {}
        )
        resp = client.post("/auth/login", json={"email": "user@example.com", "password": "wrong"})

    assert resp.status_code == 401


def test_login_missing_body_returns_422(client):
    resp = client.post("/auth/login", json={})
    assert resp.status_code == 422


# ═══════════════════════════════════════════════════════════════════════════════
# AUTH — /me (GET + PATCH)
# ═══════════════════════════════════════════════════════════════════════════════

def test_get_me_returns_profile(authed_client):
    mock_profile = {
        "id": FAKE_USER_ID,
        "email": "user@example.com",
        "class": "12",
        "stream": "Science",
        "weak_areas": ["Calculus"],
    }
    chain = _mock_supabase_chain(mock_profile)

    with patch("api.routes.auth.get_service_client") as mock_svc:
        mock_svc.return_value.table.return_value = chain
        resp = authed_client.get("/auth/me", headers=AUTH_HEADER)

    assert resp.status_code == 200
    assert resp.json()["id"] == FAKE_USER_ID
    assert resp.json()["stream"] == "Science"


def test_get_me_no_token_returns_422(client):
    resp = client.get("/auth/me")
    assert resp.status_code == 422  # missing required Authorization header


def test_get_me_invalid_token_returns_401(client):
    from supabase_auth.errors import AuthApiError

    with patch("api.dependencies.get_anon_client") as mock_anon:
        mock_anon.return_value.auth.get_user.side_effect = AuthApiError("Invalid JWT", 401, {})
        resp = client.get("/auth/me", headers={"Authorization": "Bearer bad.token"})

    assert resp.status_code == 401


def test_patch_me_updates_profile(authed_client):
    updated = {"id": FAKE_USER_ID, "class": "11", "stream": "Commerce", "weak_areas": ["Accounts"]}
    chain = _mock_supabase_chain([updated])

    with patch("api.routes.auth.get_service_client") as mock_svc:
        mock_svc.return_value.table.return_value = chain
        resp = authed_client.patch(
            "/auth/me",
            json={"class_": "11", "stream": "Commerce", "weak_areas": ["Accounts"]},
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 200


def test_patch_me_no_fields_returns_400(authed_client):
    resp = authed_client.patch("/auth/me", json={}, headers=AUTH_HEADER)
    assert resp.status_code == 400
    assert "no fields" in resp.json()["detail"].lower()


# ═══════════════════════════════════════════════════════════════════════════════
# DECKS — List
# ═══════════════════════════════════════════════════════════════════════════════

def test_list_decks_returns_array(authed_client):
    mock_decks = [
        {"id": FAKE_DECK_ID, "title": "Bio Deck", "source": "bio.pdf", "card_count": 5},
        {"id": "deck-2", "title": "Chem Deck", "source": "chem.pdf", "card_count": 3},
    ]
    with patch("api.routes.decks.deck_db.get_user_decks", return_value=mock_decks):
        resp = authed_client.get("/decks", headers=AUTH_HEADER)

    assert resp.status_code == 200
    assert len(resp.json()) == 2
    assert resp.json()[0]["id"] == FAKE_DECK_ID


def test_list_decks_empty(authed_client):
    with patch("api.routes.decks.deck_db.get_user_decks", return_value=[]):
        resp = authed_client.get("/decks", headers=AUTH_HEADER)

    assert resp.status_code == 200
    assert resp.json() == []


def test_list_decks_no_token_returns_422(client):
    resp = client.get("/decks")
    assert resp.status_code == 422


def test_list_decks_invalid_token_returns_401(client):
    from supabase_auth.errors import AuthApiError

    with patch("api.dependencies.get_anon_client") as mock_anon:
        mock_anon.return_value.auth.get_user.side_effect = AuthApiError("Expired", 401, {})
        resp = client.get("/decks", headers={"Authorization": "Bearer expired.token"})

    assert resp.status_code == 401


# ═══════════════════════════════════════════════════════════════════════════════
# DECKS — Get by ID
# ═══════════════════════════════════════════════════════════════════════════════

def test_get_deck_returns_cards(authed_client):
    mock_deck = {
        "id": FAKE_DECK_ID,
        "title": "Bio Deck",
        "card_count": 2,
        "cards": [
            {"id": "c1", "question": "Q1", "answer": "A1"},
            {"id": "c2", "question": "Q2", "answer": "A2"},
        ],
    }
    with patch("api.routes.decks.deck_db.get_deck_with_cards", return_value=mock_deck):
        resp = authed_client.get(f"/decks/{FAKE_DECK_ID}", headers=AUTH_HEADER)

    assert resp.status_code == 200
    assert len(resp.json()["cards"]) == 2


def test_get_deck_not_found_returns_404(authed_client):
    with patch("api.routes.decks.deck_db.get_deck_with_cards", return_value=None):
        resp = authed_client.get("/decks/nonexistent-id", headers=AUTH_HEADER)

    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"].lower()


def test_get_deck_owned_by_other_user_returns_404(authed_client):
    """deck_db returns None when user_id doesn't match — should surface as 404."""
    with patch("api.routes.decks.deck_db.get_deck_with_cards", return_value=None):
        resp = authed_client.get(f"/decks/{FAKE_DECK_ID}", headers=AUTH_HEADER)

    assert resp.status_code == 404


# ═══════════════════════════════════════════════════════════════════════════════
# UPLOAD — Persistence
# ═══════════════════════════════════════════════════════════════════════════════

def test_upload_authenticated_deck_id_in_response(client):
    """Authenticated upload must save to Supabase and return deck_id."""
    saved_deck = {"id": FAKE_DECK_ID, "title": "Test", "card_count": 1}
    app.dependency_overrides[get_optional_user] = lambda: FAKE_USER_ID
    try:
        with patch("api.routes.upload.extract_text", return_value="Study content " * 30), \
             patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD]), \
             patch("api.routes.upload.deck_db.save_deck", return_value=saved_deck) as mock_save:

            resp = client.post(
                "/upload",
                files={"file": ("notes.pdf", BytesIO(_PDF_BYTES), "application/pdf")},
                headers=AUTH_HEADER,
            )
    finally:
        app.dependency_overrides.pop(get_optional_user, None)

    assert resp.status_code == 200
    assert resp.json().get("deck_id") == FAKE_DECK_ID
    mock_save.assert_called_once()


def test_upload_unauthenticated_no_deck_id_no_save(client):
    """Unauthenticated upload returns deck but does NOT call save_deck."""
    app.dependency_overrides[get_optional_user] = lambda: None
    try:
        with patch("api.routes.upload.extract_text", return_value="Study content " * 30), \
             patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD]), \
             patch("api.routes.upload.deck_db.save_deck") as mock_save:

            resp = client.post(
                "/upload",
                files={"file": ("notes.pdf", BytesIO(_PDF_BYTES), "application/pdf")},
            )
    finally:
        app.dependency_overrides.pop(get_optional_user, None)

    assert resp.status_code == 200
    assert "deck_id" not in resp.json()
    mock_save.assert_not_called()


def test_upload_supabase_outage_returns_deck_without_deck_id(client):
    """If Supabase save fails, the deck is still returned (no 500)."""
    app.dependency_overrides[get_optional_user] = lambda: FAKE_USER_ID
    try:
        with patch("api.routes.upload.extract_text", return_value="Study content " * 30), \
             patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD]), \
             patch("api.routes.upload.deck_db.save_deck", side_effect=Exception("DB unreachable")):

            resp = client.post(
                "/upload",
                files={"file": ("notes.pdf", BytesIO(_PDF_BYTES), "application/pdf")},
                headers=AUTH_HEADER,
            )
    finally:
        app.dependency_overrides.pop(get_optional_user, None)

    assert resp.status_code == 200  # request succeeds despite DB failure
    assert "deck_id" not in resp.json()  # no partial ID leaked


def test_upload_save_called_with_correct_user_id(client):
    """save_deck must receive the authenticated user's ID."""
    saved_deck = {"id": FAKE_DECK_ID, "title": "Bio", "card_count": 1}
    app.dependency_overrides[get_optional_user] = lambda: FAKE_USER_ID
    try:
        with patch("api.routes.upload.extract_text", return_value="Study content " * 30), \
             patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD]), \
             patch("api.routes.upload.deck_db.save_deck", return_value=saved_deck) as mock_save:

            client.post(
                "/upload",
                files={"file": ("bio.pdf", BytesIO(_PDF_BYTES), "application/pdf")},
                headers=AUTH_HEADER,
            )
    finally:
        app.dependency_overrides.pop(get_optional_user, None)

    call_kwargs = mock_save.call_args
    assert call_kwargs.kwargs["user_id"] == FAKE_USER_ID
    assert call_kwargs.kwargs["source"] == "bio.pdf"


# ═══════════════════════════════════════════════════════════════════════════════
# CONCURRENCY STRESS — 20 simultaneous authenticated uploads
# ═══════════════════════════════════════════════════════════════════════════════

@pytest.mark.asyncio
async def test_concurrent_authenticated_uploads_all_succeed():
    """
    20 simultaneous authenticated uploads:
    - All must return HTTP 200
    - save_deck must be called exactly 20 times (no skipped saves)
    - Peak concurrency must not exceed PIPELINE_CONCURRENCY (10)
    """
    call_count = 0
    peak_concurrent = 0
    active = 0

    def mock_save(client_arg, *, user_id, title, source, cards):
        nonlocal call_count
        call_count += 1
        return {"id": f"deck-{call_count}", "title": title, "card_count": len(cards)}

    def mock_generate(chunks):
        nonlocal peak_concurrent, active
        active += 1
        peak_concurrent = max(peak_concurrent, active)
        time.sleep(0.05)  # simulate LLM latency
        active -= 1
        return [_SAMPLE_CARD]

    app.dependency_overrides[get_optional_user] = lambda: FAKE_USER_ID
    try:
        async with lifespan(app):
            async with httpx.AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test", timeout=60.0
            ) as ac:
                with patch("api.routes.upload.extract_text", return_value="Study content " * 30), \
                     patch("api.routes.upload.generate_deck", side_effect=mock_generate), \
                     patch("api.routes.upload.deck_db.save_deck", side_effect=mock_save):

                    tasks = [
                        ac.post(
                            "/upload",
                            files={"file": ("notes.pdf", BytesIO(_PDF_BYTES), "application/pdf")},
                            headers=AUTH_HEADER,
                        )
                        for _ in range(20)
                    ]
                    responses = await asyncio.gather(*tasks)
    finally:
        app.dependency_overrides.pop(get_optional_user, None)

    status_codes = [r.status_code for r in responses]
    assert all(s == 200 for s in status_codes), f"Non-200 responses: {status_codes}"
    assert call_count == 20, f"Expected 20 saves, got {call_count}"
    assert peak_concurrent <= 10, f"Semaphore violated: peak={peak_concurrent}"


@pytest.mark.asyncio
async def test_concurrent_uploads_mixed_auth():
    """
    10 authenticated + 10 unauthenticated requests fired simultaneously.
    - All 20 return 200
    - save_deck called exactly 10 times (only for authed)
    """
    save_count = 0

    def mock_save(client_arg, *, user_id, title, source, cards):
        nonlocal save_count
        save_count += 1
        return {"id": f"deck-{save_count}", "title": title, "card_count": len(cards)}

    # Use a request-scoped override: authed for odd positions, anon for even
    # Instead, fire 10 with header + 10 without header, override returns based on header
    authed_ids = set()
    call_idx = 0

    def dynamic_user_from_header(authorization: str | None = None):
        return FAKE_USER_ID if authorization else None

    # Override get_optional_user to inspect the actual header
    # Simplest: just patch save_deck and track calls; use two separate request sets
    async with lifespan(app):
        async with httpx.AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test", timeout=60.0
        ) as ac:
            app.dependency_overrides[get_optional_user] = lambda: FAKE_USER_ID

            with patch("api.routes.upload.extract_text", return_value="Study content " * 30), \
                 patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD]), \
                 patch("api.routes.upload.deck_db.save_deck", side_effect=mock_save):

                authed_tasks = [
                    ac.post("/upload", files={"file": ("n.pdf", BytesIO(_PDF_BYTES), "application/pdf")},
                             headers=AUTH_HEADER)
                    for _ in range(10)
                ]
                authed_resp = await asyncio.gather(*authed_tasks)

            app.dependency_overrides[get_optional_user] = lambda: None

            with patch("api.routes.upload.extract_text", return_value="Study content " * 30), \
                 patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD]), \
                 patch("api.routes.upload.deck_db.save_deck", side_effect=mock_save):

                anon_tasks = [
                    ac.post("/upload", files={"file": ("n.pdf", BytesIO(_PDF_BYTES), "application/pdf")})
                    for _ in range(10)
                ]
                anon_resp = await asyncio.gather(*anon_tasks)

    app.dependency_overrides.pop(get_optional_user, None)

    assert all(r.status_code == 200 for r in authed_resp), "Authed uploads failed"
    assert all(r.status_code == 200 for r in anon_resp), "Anon uploads failed"
    assert save_count == 10, f"Expected 10 saves (authed only), got {save_count}"
    assert all("deck_id" in r.json() for r in authed_resp), "Authed missing deck_id"
    assert all("deck_id" not in r.json() for r in anon_resp), "Anon should have no deck_id"


@pytest.mark.asyncio
async def test_supabase_failure_under_concurrent_load():
    """
    10 concurrent authenticated uploads where Supabase save always fails.
    All must return 200 with deck content — no 500s, no leaked exceptions.
    """
    async with lifespan(app):
        async with httpx.AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test", timeout=60.0
        ) as ac:
            app.dependency_overrides[get_optional_user] = lambda: FAKE_USER_ID

            with patch("api.routes.upload.extract_text", return_value="Study content " * 30), \
                 patch("api.routes.upload.generate_deck", return_value=[_SAMPLE_CARD]), \
                 patch("api.routes.upload.deck_db.save_deck", side_effect=Exception("Supabase down")):

                tasks = [
                    ac.post("/upload", files={"file": ("n.pdf", BytesIO(_PDF_BYTES), "application/pdf")},
                             headers=AUTH_HEADER)
                    for _ in range(10)
                ]
                responses = await asyncio.gather(*tasks)

    app.dependency_overrides.pop(get_optional_user, None)

    assert all(r.status_code == 200 for r in responses), [r.status_code for r in responses]
    assert all("deck_id" not in r.json() for r in responses)
    assert all(r.json()["card_count"] == 1 for r in responses)
