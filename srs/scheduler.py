from datetime import datetime, timedelta, timezone

from fsrs import Card, Rating, Scheduler, State

# Module-level singleton — Scheduler is stateless so sharing across threads is safe
_scheduler = Scheduler()

# Minimum days before any card comes back for review.
# Without this floor, FSRS v6 schedules "Again" on a learning card for ~2 minutes later,
# which floods the same session instead of deferring to the next day.
_MIN_INTERVAL_DAYS = 1

# fsrs v6 uses State.Review (value=2) for graduated cards.
# We need this to detect lapses: Again on a Review card = the user forgot it.
_REVIEW_STATE_VALUE = State.Review.value


def apply_review(card_state: dict | None, grade: int) -> dict:
    """
    Apply a rating to a card and return the updated state dict (DB-ready).

    reps and lapses are tracked here because fsrs v6 removed them from the Card model.
    The scheduler only manages the scheduling math; we own the review counters.
    """
    card   = _card_from_state(card_state)
    rating = Rating(grade)
    now    = datetime.now(timezone.utc)

    updated_card, _ = _scheduler.review_card(card, rating)

    # Enforce 1-day floor AFTER FSRS computes the interval so stability/difficulty stay correct.
    # Only the due date is clamped; the memory model is left untouched.
    if (updated_card.due - now).total_seconds() < _MIN_INTERVAL_DAYS * 86400:
        updated_card.due = now + timedelta(days=_MIN_INTERVAL_DAYS)

    # Increment reps unconditionally; increment lapses only when a graduated card is forgotten
    prev_reps   = int((card_state or {}).get("reps")   or 0)
    prev_lapses = int((card_state or {}).get("lapses") or 0)
    was_review  = int((card_state or {}).get("state") or 1) == _REVIEW_STATE_VALUE
    new_lapses  = prev_lapses + (1 if grade == 1 and was_review else 0)

    # Build the flat DB row from the fsrs Card plus our own counters.
    # Keys match actual card_reviews columns: state, stability, difficulty,
    # due_date, last_review, reps, lapses, updated_at. No deck_id or step column.
    card_dict = updated_card.to_dict()
    return {
        "state":      card_dict["state"],
        "step":       card_dict["step"],
        "stability":  card_dict["stability"],
        "difficulty": card_dict["difficulty"],
        "due_date":   card_dict["due"],
        "last_review": card_dict["last_review"] or now.isoformat(),
        "reps":        prev_reps + 1,
        "lapses":      new_lapses,
        "updated_at":  now.isoformat(),
    }


def _card_from_state(state: dict | None) -> Card:
    """Reconstruct a fsrs Card from a DB row. Returns a blank Learning card for new cards."""
    # Let FSRS initialise a fresh card on the first review rather than guessing defaults
    if state is None or (state.get("reps") or 0) == 0:
        return Card()

    now_iso = datetime.now(timezone.utc).isoformat()
    return Card.from_dict({
        "card_id":    0,
        "state":      int(state.get("state") or 1),
        "step":       state.get("step"),
        "stability":  state.get("stability"),
        "difficulty": state.get("difficulty"),
        # Fallback to now if due_date is somehow missing — prevents fromisoformat crash
        "due":        state.get("due_date") or now_iso,
        "last_review": state.get("last_review"),
    })
