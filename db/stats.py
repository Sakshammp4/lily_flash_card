from collections import defaultdict
from datetime import datetime, timedelta, timezone

from supabase import Client

from db.utils import parse_dt

# Cards with stability >= 21 days are treated as "mastered" (memory likely persists 3+ weeks)
_MASTERED_STABILITY = 21.0

# Cards below this stability threshold AND with repeated lapses need urgent attention
_SHAKY_STABILITY    = 7.0
_SHAKY_LAPSE_MIN    = 2

# Tags with fewer than this many reviews are excluded from the weekly topic ranking
# to avoid ranking tags that only appeared once or twice
_MIN_TAG_REVIEWS    = 3


def get_deck_stats(client: Client, user_id: str, deck_id: str) -> dict:
    # Fetch card IDs for this deck — used both for the total count and
    # to look up FSRS state (card_reviews has no deck_id column)
    cards_result = (
        client.table("cards")
        .select("id")
        .eq("deck_id", deck_id)
        .execute()
    )
    card_ids = [c["id"] for c in cards_result.data]
    total = len(card_ids)

    if not card_ids:
        return {
            "deck_id":        deck_id,
            "total_cards":    0,
            "new_cards":      0,
            "mastered":       0,
            "shaky":          0,
            "due_today":      0,
            "not_due":        0,
            "retention_rate": 0.0,
        }

    states = (
        client.table("card_reviews")
        .select("stability, lapses, reps, due_date")
        .eq("user_id", user_id)
        .in_("card_id", card_ids)
        .execute()
    ).data

    now      = datetime.now(timezone.utc)
    # Cards with no FSRS row are "new" — user has never reviewed them
    new      = total - len(states)
    mastered = due_today = not_due = shaky = 0

    for s in states:
        stab    = float(s.get("stability") or 0)
        laps    = int(s.get("lapses")      or 0)
        reps    = int(s.get("reps")        or 0)
        raw_due = s.get("due_date")

        if reps == 0:
            new += 1
            continue

        if stab >= _MASTERED_STABILITY:
            mastered += 1
        elif stab < _SHAKY_STABILITY and laps > _SHAKY_LAPSE_MIN:
            shaky += 1

        if raw_due:
            due_dt = parse_dt(raw_due)
            if due_dt <= now:
                due_today += 1
            else:
                not_due += 1

    # Retention rate from the last 30 days so it reflects recent performance, not all-time
    month_ago = (now - timedelta(days=30)).isoformat()
    recent = (
        client.table("session_reviews")
        .select("grade")
        .eq("user_id", user_id)
        .eq("deck_id", deck_id)
        .gte("reviewed_at", month_ago)
        .execute()
    ).data

    total_r   = len(recent)
    correct_r = sum(1 for r in recent if r["grade"] >= 3)
    retention = round(correct_r / total_r, 3) if total_r > 0 else 0.0

    return {
        "deck_id":        deck_id,
        "total_cards":    total,
        "new_cards":      new,
        "mastered":       mastered,
        "shaky":          shaky,
        "due_today":      due_today,
        "not_due":        not_due,
        "retention_rate": retention,
    }


def get_weekly_report(client: Client, user_id: str) -> dict:
    now      = datetime.now(timezone.utc)
    week_ago = (now - timedelta(days=7)).isoformat()

    reviews = (
        client.table("session_reviews")
        .select("card_id, grade, reviewed_at")
        .eq("user_id", user_id)
        .gte("reviewed_at", week_ago)
        .execute()
    ).data

    _streak_res = (
        client.table("user_streaks")
        .select("current_streak, total_points")
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    streak_row = (_streak_res.data if _streak_res else None) or {}

    # Return early rather than hitting the cards table for nothing
    if not reviews:
        return {
            "week_start":       (now - timedelta(days=7)).date().isoformat(),
            "cards_reviewed":   0,
            "retention_pct":    0.0,
            "total_points":     streak_row.get("total_points", 0),
            "current_streak":   streak_row.get("current_streak", 0),
            "weakest_topics":   [],
            "strongest_topics": [],
            "daily_reviews":    [],
        }

    # Tag-level retention — join cards to get their tags in Python rather than SQL
    # because tags is a JSONB array and the aggregation is simple enough to do here
    card_ids = list({r["card_id"] for r in reviews})
    cards = (
        client.table("cards")
        .select("id, tags")
        .in_("id", card_ids)
        .execute()
    ).data
    tags_by_card = {c["id"]: c.get("tags") or [] for c in cards}

    tag_stats: dict[str, dict] = defaultdict(lambda: {"correct": 0, "total": 0})
    for r in reviews:
        for tag in tags_by_card.get(r["card_id"], []):
            tag_stats[tag]["total"] += 1
            if r["grade"] >= 3:
                tag_stats[tag]["correct"] += 1

    # Require a minimum sample size so a single wrong answer doesn't label a topic "weakest"
    qualified = {t: s for t, s in tag_stats.items() if s["total"] >= _MIN_TAG_REVIEWS}
    sorted_tags = sorted(qualified, key=lambda t: qualified[t]["correct"] / qualified[t]["total"])
    # Split strictly: weakest = bottom half, strongest = top half — never overlap
    mid       = len(sorted_tags) // 2
    weakest   = sorted_tags[:min(3, mid)]
    strongest = sorted_tags[max(mid, len(sorted_tags) - 3):][::-1]

    daily: dict[str, int] = defaultdict(int)
    for r in reviews:
        daily[r["reviewed_at"][:10]] += 1

    total_r   = len(reviews)
    correct_r = sum(1 for r in reviews if r["grade"] >= 3)

    return {
        "week_start":       (now - timedelta(days=7)).date().isoformat(),
        "cards_reviewed":   total_r,
        "retention_pct":    round(correct_r / total_r * 100, 1),
        "total_points":     streak_row.get("total_points", 0),
        "current_streak":   streak_row.get("current_streak", 0),
        "weakest_topics":   weakest,
        "strongest_topics": strongest,
        "daily_reviews": [
            {"date": d, "count": c}
            for d, c in sorted(daily.items())
        ],
    }


