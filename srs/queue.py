import random
from datetime import datetime, timezone

from db.utils import parse_dt

# Maximum new (never-reviewed) cards introduced per session.
# FSRS can create a heavy initial workload if too many new cards hit at once,
# so we gate them here rather than in the scheduler.
_NEW_CARD_CAP = 10

# Number of historical cards injected into the queue per session.
# These come from the past N sessions and are shown in a different colour
# with a 2x points bonus to reinforce earlier learning.
_HISTORICAL_INJECT = 2


def build_session_queue(
    all_cards: list[dict],
    fsrs_states: list[dict],
    recent_card_ids: list[str],
) -> list[dict]:
    """
    Compose a session queue from:
      1. Cards due today / overdue          — unlimited, sorted most-overdue first
      2. New cards (reps == 0)              — capped at _NEW_CARD_CAP
      3. Historical cards (past 3 sessions) — up to _HISTORICAL_INJECT, spliced randomly

    Each card gets an `is_historical` bool the frontend uses for colour-coding
    and that the review endpoint uses to award bonus points.
    """
    now = datetime.now(timezone.utc)
    state_map = {s["card_id"]: s for s in fsrs_states}
    recent_set = set(recent_card_ids)

    due_cards: list[dict] = []
    new_cards: list[dict] = []

    for card in all_cards:
        state = state_map.get(card["id"])
        reps = int((state or {}).get("reps") or 0)

        if reps == 0:
            new_cards.append({**card, "is_historical": False})
            continue

        raw_due = (state or {}).get("due_date")
        if raw_due:
            due_dt = parse_dt(raw_due)
            if due_dt <= now:
                # Store _due_dt temporarily for sorting; stripped below
                due_cards.append({**card, "is_historical": False, "_due_dt": due_dt})

    # Most-overdue first so the highest-priority review always leads the session
    due_cards.sort(key=lambda c: c["_due_dt"])
    for c in due_cards:
        c.pop("_due_dt")

    # New cards fill remaining slots after due cards
    new_slots = max(0, _NEW_CARD_CAP - len(due_cards))
    queue = due_cards + new_cards[:new_slots]

    # Inject historical cards — reviewed before but not currently due or new
    queue_ids = {c["id"] for c in queue}
    historical_pool = [
        {**c, "is_historical": True}
        for c in all_cards
        if c["id"] in recent_set and c["id"] not in queue_ids
    ]

    # Random sampling so the user doesn't always see the same historical cards
    historical = random.sample(historical_pool, min(_HISTORICAL_INJECT, len(historical_pool)))

    # Splice at random positions — clustering them at the start/end feels artificial
    for h in historical:
        pos = random.randint(0, len(queue))
        queue.insert(pos, h)

    return queue


