import random
from datetime import datetime, timezone

from db.utils import parse_dt

# Maximum new (never-reviewed) cards introduced per session.
# FSRS can create a heavy initial workload if too many new cards hit at once.
_NEW_CARD_CAP = 10

# Absolute ceiling on bonus cards per session regardless of retention.
# 10 new + 4 bonus = 14 max — keeps sessions from feeling overwhelming.
_MAX_BONUS = 4


def _bonus_count(retention_pct: float) -> int:
    """
    How many hard cards to inject as bonus cards, based on deck retention.

    The worse the retention, the more reinforcement the student needs.
    A student acing 80 %+ doesn't need much review of old mistakes.
    A student below 40 % is struggling — bring back more hard cards.

        retention >= 80 %  →  1 bonus card
        retention 60–79 %  →  2 bonus cards
        retention 40–59 %  →  3 bonus cards
        retention  < 40 %  →  4 bonus cards
    """
    if retention_pct >= 80:
        return 1
    if retention_pct >= 60:
        return 2
    if retention_pct >= 40:
        return 3
    return _MAX_BONUS


def build_session_queue(
    all_cards: list[dict],
    fsrs_states: list[dict],
    hard_card_ids: list[str],
    retention_pct: float = 75.0,
) -> list[dict]:
    """
    Compose a session queue from three layers:

      1. Cards due today / overdue          — unlimited, most-overdue first
      2. New cards (reps == 0)              — capped at _NEW_CARD_CAP
      3. Bonus cards (graded Again/Hard     — _bonus_count(retention_pct) injected
         in previous 3 sessions)              at random positions

    Bonus cards are drawn exclusively from `hard_card_ids` (grade <= 2 in recent
    sessions) so only genuinely difficult cards get reinforced — not random ones.
    The count scales with how poorly the user is retaining the deck, so struggling
    students get more reinforcement automatically.

    Each card gets an `is_historical` bool the frontend uses for the bonus badge
    and that the review endpoint uses to award 2× points.
    """
    now       = datetime.now(timezone.utc)
    state_map = {s["card_id"]: s for s in fsrs_states}
    hard_set  = set(hard_card_ids)

    due_cards: list[dict] = []
    new_cards: list[dict] = []

    for card in all_cards:
        state = state_map.get(card["id"])
        reps  = int((state or {}).get("reps") or 0)

        if reps == 0:
            new_cards.append({**card, "is_historical": False})
            continue

        raw_due = (state or {}).get("due_date")
        if raw_due:
            due_dt = parse_dt(raw_due)
            if due_dt <= now:
                due_cards.append({**card, "is_historical": False, "_due_dt": due_dt})

    # Most-overdue first — highest-priority review always leads the session
    due_cards.sort(key=lambda c: c["_due_dt"])
    for c in due_cards:
        c.pop("_due_dt")

    # New cards fill remaining slots after due cards (capped)
    new_slots = max(0, _NEW_CARD_CAP - len(due_cards))
    queue     = due_cards + new_cards[:new_slots]

    # ── Bonus card injection ──────────────────────────────────────────────────
    # Pool = hard cards from recent sessions that aren't already in the queue.
    # We never show a card twice in the same session.
    queue_ids    = {c["id"] for c in queue}
    bonus_pool   = [
        {**c, "is_historical": True}
        for c in all_cards
        if c["id"] in hard_set and c["id"] not in queue_ids
    ]

    target       = _bonus_count(retention_pct)
    bonus_cards  = random.sample(bonus_pool, min(target, len(bonus_pool)))

    # Splice at random positions — clustering them at start/end feels artificial
    for bonus in bonus_cards:
        pos = random.randint(0, len(queue))
        queue.insert(pos, bonus)

    return queue
