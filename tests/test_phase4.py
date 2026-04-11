"""Phase 4 tests: FSRS scheduler, queue builder, points, streak, and all session/stats endpoints.

No real Supabase or py-fsrs side-effects needed — Supabase is mocked, FSRS runs live
because it is pure Python with no I/O.
"""

from datetime import date, datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from api.dependencies import get_current_user
from api.main import app
from db.sessions import update_streak_and_points
from srs.queue import build_session_queue
from srs.scheduler import apply_review

# ── Shared constants ──────────────────────────────────────────────────────────

FAKE_USER_ID    = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
FAKE_DECK_ID    = "11111111-2222-3333-4444-555555555555"
FAKE_SESSION_ID = "99999999-8888-7777-6666-555555555555"
FAKE_CARD_ID    = "cccccccc-dddd-eeee-ffff-000000000000"
AUTH_HEADER     = {"Authorization": "Bearer fake.token"}

_NOW = datetime.now(timezone.utc)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _make_cards(n: int, id_prefix: str = "card") -> list[dict]:
    return [
        {"id": f"{id_prefix}-{i}", "question": f"Q{i}", "answer": f"A{i}", "tags": ["topic"]}
        for i in range(n)
    ]


def _make_state(card_id: str, reps: int = 3, stability: float = 5.0, days_until_due: int = 5) -> dict:
    return {
        "card_id":    card_id,
        "reps":       reps,
        "stability":  stability,
        "lapses":     0,
        "fsrs_state": 2,
        "due_date":   (_NOW + timedelta(days=days_until_due)).isoformat(),
        "last_review": (_NOW - timedelta(days=days_until_due)).isoformat(),
    }


def _mock_chain(return_data=None):
    """Supabase fluent-chain mock that covers the common .select().eq()...execute() pattern."""
    result = MagicMock()
    result.data  = return_data if return_data is not None else []
    result.count = len(return_data) if isinstance(return_data, list) else 0
    chain = MagicMock()
    for attr in ("select", "eq", "neq", "in_", "gte", "lte", "order", "limit",
                 "insert", "update", "upsert", "maybe_single", "single"):
        getattr(chain, attr).return_value = chain
    chain.execute.return_value = result
    return chain


@pytest.fixture
def authed_client():
    app.dependency_overrides[get_current_user] = lambda: FAKE_USER_ID
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.pop(get_current_user, None)


# ═══════════════════════════════════════════════════════════════════════════════
# FSRS SCHEDULER — pure unit tests, no mocking
# ═══════════════════════════════════════════════════════════════════════════════

def test_apply_review_new_card_grade_good_increments_reps():
    state = apply_review(None, 3)
    assert state["reps"] == 1
    assert state["stability"] > 0
    assert state["due_date"] is not None


def test_apply_review_new_card_grade_again_enforces_1_day_floor():
    # FSRS would schedule "Again" on a new card for minutes; floor must push it to 1 day
    state = apply_review(None, 1)
    due = datetime.fromisoformat(state["due_date"])
    if due.tzinfo is None:
        due = due.replace(tzinfo=timezone.utc)
    interval = (due - datetime.now(timezone.utc)).total_seconds()
    # Allow 5-second tolerance for test execution time
    assert interval >= 86400 - 5, f"Floor not applied: interval={interval:.0f}s"


def test_apply_review_existing_card_increments_reps():
    # First review
    s1 = apply_review(None, 3)
    # Second review uses persisted state
    s2 = apply_review(s1, 3)
    assert s2["reps"] == 2


def test_apply_review_lapse_increments_lapses():
    # A lapse only counts when a GRADUATED (Review state) card is forgotten.
    # Learning cards don't count as lapses — they're still being acquired.
    s1 = apply_review(None, 3)   # Good → still Learning (step 0→1)
    s2 = apply_review(s1, 3)     # Good → graduates to Review (step→None)
    assert s2["fsrs_state"] == 2  # must be in Review before lapse is possible
    s3 = apply_review(s2, 1)     # Again on Review card → lapse
    assert s3["lapses"] == 1


def test_apply_review_again_on_learning_does_not_increment_lapses():
    # Again during the learning phase is just a retry — not a forgotten card
    s1 = apply_review(None, 1)   # Again on brand-new card
    assert s1["lapses"] == 0


def test_apply_review_easy_gives_longer_interval_than_again():
    state_easy  = apply_review(None, 4)
    state_again = apply_review(None, 1)
    due_easy  = datetime.fromisoformat(state_easy["due_date"])
    due_again = datetime.fromisoformat(state_again["due_date"])
    assert due_easy > due_again


def test_apply_review_roundtrip_state_fields():
    # Serialise → deserialise → review again — reps must accumulate and state must be valid
    s1 = apply_review(None, 3)
    s2 = apply_review(s1, 3)
    assert s2["reps"]       == 2
    # fsrs v6 state values: 1=Learning, 2=Review, 3=Relearning
    assert s2["fsrs_state"] in (1, 2, 3)
    # step is None for Review, int for Learning/Relearning
    if s2["fsrs_state"] == 2:
        assert s2["step"] is None
    else:
        assert isinstance(s2["step"], int)


# ═══════════════════════════════════════════════════════════════════════════════
# SESSION QUEUE BUILDER — pure unit tests
# ═══════════════════════════════════════════════════════════════════════════════

def test_queue_caps_new_cards_at_10():
    cards = _make_cards(15)
    queue = build_session_queue(cards, [], [])
    assert len(queue) == 10
    assert all(not c["is_historical"] for c in queue)


def test_queue_all_new_cards_when_fewer_than_10():
    cards = _make_cards(5)
    queue = build_session_queue(cards, [], [])
    assert len(queue) == 5


def test_queue_puts_overdue_cards_before_new():
    new_cards = _make_cards(3, "new")
    overdue_card = {"id": "overdue-0", "question": "Q", "answer": "A", "tags": []}
    overdue_state = {
        "card_id":    "overdue-0",
        "reps":       2,
        "stability":  4.0,
        "lapses":     0,
        "fsrs_state": 2,
        "due_date":   (_NOW - timedelta(days=2)).isoformat(),  # 2 days overdue
        "last_review": (_NOW - timedelta(days=6)).isoformat(),
    }
    queue = build_session_queue([overdue_card] + new_cards, [overdue_state], [])
    # Overdue card must appear before new cards
    assert queue[0]["id"] == "overdue-0"


def test_queue_injects_historical_cards():
    cards   = _make_cards(5)
    states  = [_make_state(f"card-{i}") for i in range(2)]  # cards 0 and 1 reviewed + not due
    recent  = ["card-0", "card-1"]
    queue   = build_session_queue(cards, states, recent)
    historical = [c for c in queue if c["is_historical"]]
    assert len(historical) == 2


def test_queue_historical_cards_not_duplicated_if_already_due():
    # card-0 is overdue AND in recent sessions — should only appear once (as due, not historical)
    card = {"id": "card-0", "question": "Q", "answer": "A", "tags": []}
    overdue_state = {
        "card_id": "card-0", "reps": 3, "stability": 4.0, "lapses": 0,
        "fsrs_state": 2,
        "due_date":   (_NOW - timedelta(days=1)).isoformat(),
        "last_review": (_NOW - timedelta(days=5)).isoformat(),
    }
    queue = build_session_queue([card], [overdue_state], ["card-0"])
    assert len(queue) == 1
    assert not queue[0]["is_historical"]  # it's in the queue as a due card, not historical


def test_queue_empty_deck_returns_empty_list():
    assert build_session_queue([], [], []) == []


# ═══════════════════════════════════════════════════════════════════════════════
# POINTS CALCULATOR
# ═══════════════════════════════════════════════════════════════════════════════

from api.routes.sessions import _calc_points


def test_points_correct_regular_card():
    assert _calc_points(3, False) == 10
    assert _calc_points(4, False) == 10


def test_points_correct_historical_card_is_double():
    assert _calc_points(3, True) == 20
    assert _calc_points(4, True) == 20


def test_points_incorrect_answer_zero():
    assert _calc_points(1, False) == 0
    assert _calc_points(2, False) == 0
    assert _calc_points(1, True)  == 0   # historical but wrong — still zero
    assert _calc_points(2, True)  == 0


# ═══════════════════════════════════════════════════════════════════════════════
# STREAK LOGIC — injectable _today so no datetime patching needed
# ═══════════════════════════════════════════════════════════════════════════════

def _mock_client_for_streak(existing: dict | None):
    chain = _mock_chain([existing] if existing else None)
    chain.execute.return_value.data = existing  # maybe_single returns single dict or None
    client = MagicMock()
    client.table.return_value = chain
    return client


def test_streak_first_session_sets_streak_to_1():
    client = _mock_client_for_streak(None)
    today  = date(2026, 4, 11)
    result = update_streak_and_points(client, FAKE_USER_ID, 10, _today=today)
    assert result["current_streak"] == 1
    assert result["total_points"]   == 10


def test_streak_consecutive_day_increments():
    yesterday = date(2026, 4, 10)
    existing  = {
        "current_streak": 3, "longest_streak": 3,
        "last_study_date": str(yesterday), "total_points": 100,
    }
    client = _mock_client_for_streak(existing)
    today  = date(2026, 4, 11)
    result = update_streak_and_points(client, FAKE_USER_ID, 20, _today=today)
    assert result["current_streak"] == 4
    assert result["total_points"]   == 120


def test_streak_same_day_does_not_increment():
    today    = date(2026, 4, 11)
    existing = {
        "current_streak": 5, "longest_streak": 5,
        "last_study_date": str(today), "total_points": 200,
    }
    client = _mock_client_for_streak(existing)
    result = update_streak_and_points(client, FAKE_USER_ID, 10, _today=today)
    # Streak stays at 5 — user already studied today
    assert result["current_streak"] == 5
    assert result["total_points"]   == 210  # points still added


def test_streak_resets_after_gap():
    two_days_ago = date(2026, 4, 9)
    existing     = {
        "current_streak": 7, "longest_streak": 7,
        "last_study_date": str(two_days_ago), "total_points": 300,
    }
    client = _mock_client_for_streak(existing)
    today  = date(2026, 4, 11)
    result = update_streak_and_points(client, FAKE_USER_ID, 10, _today=today)
    assert result["current_streak"] == 1   # streak broken, reset


# ═══════════════════════════════════════════════════════════════════════════════
# SESSION API ENDPOINTS
# ═══════════════════════════════════════════════════════════════════════════════

def test_start_session_returns_session_id_and_queue(authed_client):
    fake_deck = {
        "id": FAKE_DECK_ID, "title": "Bio", "card_count": 2,
        "cards": _make_cards(2),
    }
    fake_session = {"id": FAKE_SESSION_ID, "user_id": FAKE_USER_ID, "deck_id": FAKE_DECK_ID}

    with patch("api.routes.sessions.get_deck_with_cards", return_value=fake_deck), \
         patch("api.routes.sessions.reviews_db.get_deck_states", return_value=[]), \
         patch("api.routes.sessions.sessions_db.get_recent_reviewed_card_ids", return_value=[]), \
         patch("api.routes.sessions.sessions_db.create_session", return_value=fake_session), \
         patch("api.routes.sessions.get_service_client") as mock_svc:

        # Streak row query inside start_session
        mock_svc.return_value.table.return_value = _mock_chain(None)
        mock_svc.return_value.table.return_value.execute.return_value.data = None

        resp = authed_client.post(
            "/sessions/start",
            json={"deck_id": FAKE_DECK_ID},
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["session_id"] == FAKE_SESSION_ID
    assert isinstance(data["queue"], list)


def test_start_session_deck_not_found_returns_404(authed_client):
    with patch("api.routes.sessions.get_deck_with_cards", return_value=None), \
         patch("api.routes.sessions.get_service_client"):
        resp = authed_client.post(
            "/sessions/start",
            json={"deck_id": "nonexistent"},
            headers=AUTH_HEADER,
        )
    assert resp.status_code == 404


def test_submit_review_returns_next_due_and_points(authed_client):
    fake_session_row = {"deck_id": FAKE_DECK_ID, "is_complete": False}

    with patch("api.routes.sessions.reviews_db.get_card_state", return_value=None), \
         patch("api.routes.sessions.reviews_db.upsert_card_state", return_value={}), \
         patch("api.routes.sessions.sessions_db.record_review"), \
         patch("api.routes.sessions.get_service_client") as mock_svc:

        chain = _mock_chain([fake_session_row])
        chain.execute.return_value.data = fake_session_row
        mock_svc.return_value.table.return_value = chain

        resp = authed_client.post(
            f"/sessions/{FAKE_SESSION_ID}/review",
            json={"card_id": FAKE_CARD_ID, "grade": 3, "is_historical": False},
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 200
    data = resp.json()
    assert "next_due"      in data
    assert "points_earned" in data
    assert data["points_earned"] == 10  # grade=3, not historical


def test_submit_review_historical_card_earns_double_points(authed_client):
    fake_session_row = {"deck_id": FAKE_DECK_ID, "is_complete": False}

    with patch("api.routes.sessions.reviews_db.get_card_state", return_value=None), \
         patch("api.routes.sessions.reviews_db.upsert_card_state", return_value={}), \
         patch("api.routes.sessions.sessions_db.record_review"), \
         patch("api.routes.sessions.get_service_client") as mock_svc:

        chain = _mock_chain([fake_session_row])
        chain.execute.return_value.data = fake_session_row
        mock_svc.return_value.table.return_value = chain

        resp = authed_client.post(
            f"/sessions/{FAKE_SESSION_ID}/review",
            json={"card_id": FAKE_CARD_ID, "grade": 4, "is_historical": True},
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 200
    assert resp.json()["points_earned"] == 20


def test_submit_review_wrong_answer_earns_zero_points(authed_client):
    fake_session_row = {"deck_id": FAKE_DECK_ID, "is_complete": False}

    with patch("api.routes.sessions.reviews_db.get_card_state", return_value=None), \
         patch("api.routes.sessions.reviews_db.upsert_card_state", return_value={}), \
         patch("api.routes.sessions.sessions_db.record_review"), \
         patch("api.routes.sessions.get_service_client") as mock_svc:

        chain = _mock_chain([fake_session_row])
        chain.execute.return_value.data = fake_session_row
        mock_svc.return_value.table.return_value = chain

        resp = authed_client.post(
            f"/sessions/{FAKE_SESSION_ID}/review",
            json={"card_id": FAKE_CARD_ID, "grade": 1, "is_historical": False},
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 200
    assert resp.json()["points_earned"] == 0


def test_submit_review_invalid_grade_rejected(authed_client):
    resp = authed_client.post(
        f"/sessions/{FAKE_SESSION_ID}/review",
        json={"card_id": FAKE_CARD_ID, "grade": 5},  # 5 is out of range
        headers=AUTH_HEADER,
    )
    assert resp.status_code == 422


def test_submit_review_session_not_found_returns_404(authed_client):
    with patch("api.routes.sessions.get_service_client") as mock_svc:
        chain = _mock_chain(None)
        chain.execute.return_value.data = None  # session not found
        mock_svc.return_value.table.return_value = chain

        resp = authed_client.post(
            f"/sessions/{FAKE_SESSION_ID}/review",
            json={"card_id": FAKE_CARD_ID, "grade": 3},
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 404


def test_submit_review_already_ended_session_returns_400(authed_client):
    with patch("api.routes.sessions.get_service_client") as mock_svc:
        chain = _mock_chain(None)
        chain.execute.return_value.data = {"deck_id": FAKE_DECK_ID, "is_complete": True}
        mock_svc.return_value.table.return_value = chain

        resp = authed_client.post(
            f"/sessions/{FAKE_SESSION_ID}/review",
            json={"card_id": FAKE_CARD_ID, "grade": 3},
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 400


def test_end_session_returns_summary(authed_client):
    fake_ended_session = {
        "id": FAKE_SESSION_ID, "user_id": FAKE_USER_ID,
        "cards_reviewed": 5, "points_earned": 40, "is_complete": True,
    }

    with patch("api.routes.sessions.sessions_db.end_session", return_value=fake_ended_session), \
         patch("api.routes.sessions.sessions_db.update_streak_and_points",
               return_value={"current_streak": 3, "total_points": 140}):

        resp = authed_client.post(
            f"/sessions/{FAKE_SESSION_ID}/end",
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["cards_reviewed"] == 5
    assert data["points_earned"]  == 40
    assert data["streak"]         == 3
    assert data["total_points"]   == 140


def test_end_session_not_found_returns_404(authed_client):
    # end_session returns {} when session not found or already ended
    with patch("api.routes.sessions.sessions_db.end_session", return_value={}):
        resp = authed_client.post(
            f"/sessions/{FAKE_SESSION_ID}/end",
            headers=AUTH_HEADER,
        )
    assert resp.status_code == 404


# ═══════════════════════════════════════════════════════════════════════════════
# STATS ENDPOINTS
# ═══════════════════════════════════════════════════════════════════════════════

def test_deck_stats_returns_all_categories(authed_client):
    fake_stats = {
        "deck_id": FAKE_DECK_ID, "total_cards": 10, "new_cards": 4,
        "mastered": 2, "shaky": 1, "due_today": 2, "not_due": 1,
        "retention_rate": 0.8,
    }
    with patch("api.routes.stats.stats_db.get_deck_stats", return_value=fake_stats):
        resp = authed_client.get(
            f"/decks/{FAKE_DECK_ID}/stats",
            headers=AUTH_HEADER,
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["total_cards"]    == 10
    assert data["mastered"]       == 2
    assert data["retention_rate"] == 0.8


def test_weekly_report_no_reviews_returns_zeros(authed_client):
    fake_report = {
        "week_start": "2026-04-04", "cards_reviewed": 0, "retention_pct": 0.0,
        "total_points": 0, "current_streak": 0,
        "weakest_topics": [], "strongest_topics": [], "daily_reviews": [],
    }
    with patch("api.routes.stats.stats_db.get_weekly_report", return_value=fake_report):
        resp = authed_client.get("/users/me/report", headers=AUTH_HEADER)

    assert resp.status_code == 200
    data = resp.json()
    assert data["cards_reviewed"]  == 0
    assert data["weakest_topics"]  == []


def test_weekly_report_returns_topic_breakdown(authed_client):
    fake_report = {
        "week_start": "2026-04-04", "cards_reviewed": 20, "retention_pct": 75.0,
        "total_points": 150, "current_streak": 5,
        "weakest_topics":  ["integration", "limits"],
        "strongest_topics": ["algebra", "trigonometry"],
        "daily_reviews": [{"date": "2026-04-10", "count": 5}],
    }
    with patch("api.routes.stats.stats_db.get_weekly_report", return_value=fake_report):
        resp = authed_client.get("/users/me/report", headers=AUTH_HEADER)

    assert resp.status_code == 200
    data = resp.json()
    assert "integration" in data["weakest_topics"]
    assert data["current_streak"] == 5
