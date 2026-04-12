import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from api.dependencies import get_current_user
from db import reviews as reviews_db
from db import sessions as sessions_db
from db.client import get_service_client
from db.decks import get_deck_with_cards
from srs.queue import build_session_queue
from srs.scheduler import apply_review

# Column name used for the retention timestamp filter.
# Supabase auto-populates `created_at` on insert for session_reviews.
_REVIEW_TIMESTAMP_COL = "created_at"

router = APIRouter(prefix="/sessions", tags=["Sessions"])
logger = logging.getLogger("lilyflashcard.sessions")


class StartSessionRequest(BaseModel):
    deck_id: str
    force_new: bool = False


class ReviewRequest(BaseModel):
    card_id:       str
    grade:         int  = Field(ge=1, le=4, description="1=Again  2=Hard  3=Good  4=Easy")
    # Frontend knows which cards are historical from the session start response.
    # In production this should be verified server-side against the session queue.
    is_historical: bool = Field(default=False)


@router.get("/active/{deck_id}", summary="Check whether an incomplete session exists for this deck")
async def get_active_session(
    deck_id: str,
    user_id: str = Depends(get_current_user),
):
    client = get_service_client()
    active = sessions_db.get_active_session(client, user_id, deck_id)
    if active:
        already_reviewed = sessions_db.get_reviewed_card_ids_in_session(client, active["id"])
        return {"has_active": True, "session_id": active["id"], "cards_done": len(already_reviewed)}
    return {"has_active": False, "session_id": None, "cards_done": 0}


@router.post("/start", summary="Start a study session — returns ordered card queue")
async def start_session(
    body: StartSessionRequest,
    user_id: str = Depends(get_current_user),
):
    client = get_service_client()

    deck = get_deck_with_cards(client, body.deck_id, user_id)
    if deck is None:
        raise HTTPException(status_code=404, detail="Deck not found.")

    # If force_new, end any active session first so we start clean
    if body.force_new:
        existing = sessions_db.get_active_session(client, user_id, body.deck_id)
        if existing:
            sessions_db.end_session(client, existing["id"], user_id)

    # Fetch shared inputs used by both resume and fresh paths
    fsrs_states   = reviews_db.get_deck_states(client, user_id, body.deck_id)
    hard_card_ids = sessions_db.get_recent_hard_card_ids(client, user_id, body.deck_id, n=3)
    retention_pct = sessions_db.get_deck_retention(client, user_id, body.deck_id)

    logger.info(
        f"[{user_id[:8]}] deck={body.deck_id[:8]} "
        f"retention={retention_pct}% hard_pool={len(hard_card_ids)}"
    )

    # Resume an existing incomplete session rather than starting a duplicate
    active = sessions_db.get_active_session(client, user_id, body.deck_id)
    if active:
        already_reviewed = set(
            sessions_db.get_reviewed_card_ids_in_session(client, active["id"])
        )
        full_queue = build_session_queue(
            deck["cards"], fsrs_states, hard_card_ids, retention_pct
        )
        # Filter out cards already reviewed in this session
        queue      = [c for c in full_queue if c["id"] not in already_reviewed]
        session_id = active["id"]
        is_resumed = True
        logger.info(f"[{user_id[:8]}] Resumed session {session_id[:8]} — {len(queue)} cards remaining")
    else:
        queue      = build_session_queue(
            deck["cards"], fsrs_states, hard_card_ids, retention_pct
        )
        session    = sessions_db.create_session(client, user_id, body.deck_id)
        session_id = session["id"]
        is_resumed = False
        bonus_count = sum(1 for c in queue if c["is_historical"])
        logger.info(
            f"[{user_id[:8]}] Session {session_id[:8]} started — "
            f"{len(queue)} cards ({bonus_count} bonus)"
        )

    _streak_res = (
        client.table("user_streaks")
        .select("current_streak, total_points")
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    streak_row = (_streak_res.data if _streak_res else None) or {}

    return {
        "session_id":   session_id,
        "queue":        queue,
        "streak":       streak_row.get("current_streak", 0),
        "total_points": streak_row.get("total_points", 0),
        "is_resumed":   is_resumed,
    }


@router.post(
    "/{session_id}/review",
    summary="Submit a card rating (1–4) — updates FSRS state and returns points earned",
)
async def submit_review(
    session_id: str,
    body: ReviewRequest,
    user_id: str = Depends(get_current_user),
):
    client = get_service_client()

    _session_res = (
        client.table("sessions")
        .select("deck_id, is_complete")
        .eq("id", session_id)
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    session_row = _session_res.data if _session_res else None
    if session_row is None:
        raise HTTPException(status_code=404, detail="Session not found.")
    if session_row.get("is_complete"):
        raise HTTPException(status_code=400, detail="Session already ended.")

    deck_id = session_row["deck_id"]

    existing_state = reviews_db.get_card_state(client, user_id, body.card_id)
    new_state      = apply_review(existing_state, body.grade)
    reviews_db.upsert_card_state(client, user_id, body.card_id, new_state)

    points = _calc_points(body.grade, body.is_historical)
    sessions_db.record_review(
        client,
        session_id=session_id,
        user_id=user_id,
        card_id=body.card_id,
        deck_id=deck_id,
        grade=body.grade,
        is_historical=body.is_historical,
        points_earned=points,
    )

    logger.info(
        f"[{user_id[:8]}] card={body.card_id[:8]} grade={body.grade} "
        f"hist={body.is_historical} pts={points} next={new_state['due_date'][:10]}"
    )
    return {
        "next_due":      new_state["due_date"],
        "stability":     new_state["stability"],
        "points_earned": points,
    }


@router.post(
    "/{session_id}/end",
    summary="End a session — finalises totals and updates streak",
)
async def end_session(
    session_id: str,
    user_id: str = Depends(get_current_user),
):
    client = get_service_client()

    session = sessions_db.end_session(client, session_id, user_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found or already ended.")

    cards_reviewed = session.get("cards_reviewed", 0)
    points_earned  = session.get("points_earned",  0)

    streak_data = sessions_db.update_streak_and_points(client, user_id, points_earned)

    logger.info(
        f"[{user_id[:8]}] Session {session_id[:8]} ended — "
        f"{cards_reviewed} cards, {points_earned} pts, streak={streak_data['current_streak']}"
    )
    return {
        "session_id":     session_id,
        "cards_reviewed": cards_reviewed,
        "points_earned":  points_earned,
        "streak":         streak_data["current_streak"],
        "total_points":   streak_data["total_points"],
    }


def _calc_points(grade: int, is_historical: bool) -> int:
    # Wrong answers (Again/Hard) earn nothing — points reinforce success, not failure
    if grade < 3:
        return 0
    # Historical cards earn double to reward retaining older learning
    return 20 if is_historical else 10
