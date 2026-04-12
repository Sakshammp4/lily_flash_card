from datetime import date, datetime, timedelta, timezone

from supabase import Client


def get_active_session(client: Client, user_id: str, deck_id: str) -> dict | None:
    """Return the most recent incomplete session for this user+deck, or None."""
    result = (
        client.table("sessions")
        .select("id, started_at")
        .eq("user_id", user_id)
        .eq("deck_id", deck_id)
        .eq("is_complete", False)
        .order("started_at", desc=True)
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None


def get_reviewed_card_ids_in_session(client: Client, session_id: str) -> list[str]:
    """Return card IDs already reviewed in a given session."""
    result = (
        client.table("session_reviews")
        .select("card_id")
        .eq("session_id", session_id)
        .execute()
    )
    return [r["card_id"] for r in result.data]


def create_session(client: Client, user_id: str, deck_id: str) -> dict:
    result = (
        client.table("sessions")
        .insert({"user_id": user_id, "deck_id": deck_id})
        .execute()
    )
    return result.data[0]


def record_review(
    client: Client,
    session_id: str,
    user_id: str,
    card_id: str,
    deck_id: str,
    grade: int,
    is_historical: bool,
    points_earned: int,
) -> None:
    # session_reviews is append-only during a session; totals are aggregated at end_session
    # so we never need to read-then-update this table during a live session
    client.table("session_reviews").insert({
        "session_id":    session_id,
        "user_id":       user_id,
        "card_id":       card_id,
        "deck_id":       deck_id,
        "grade":         grade,
        "is_historical": is_historical,
        "points_earned": points_earned,
    }).execute()


def end_session(client: Client, session_id: str, user_id: str) -> dict:
    # Aggregate points and card count from session_reviews rather than tracking
    # them incrementally — avoids race conditions and keeps record_review simple
    reviews = (
        client.table("session_reviews")
        .select("grade, points_earned")
        .eq("session_id", session_id)
        .execute()
    ).data

    cards_reviewed = len(reviews)
    points_earned  = sum(r["points_earned"] for r in reviews)

    result = (
        client.table("sessions")
        .update({
            "ended_at":      datetime.now(timezone.utc).isoformat(),
            "is_complete":   True,
            "cards_reviewed": cards_reviewed,
            "points_earned":  points_earned,
        })
        .eq("id", session_id)
        .eq("user_id", user_id)
        # Guard against double-ending; already-ended sessions are silently skipped
        .eq("is_complete", False)
        .execute()
    )
    if not result.data:
        return {}

    return {"cards_reviewed": cards_reviewed, "points_earned": points_earned}


def _get_recent_session_ids(
    client: Client,
    user_id: str,
    deck_id: str,
    n: int,
) -> list[str]:
    """Return IDs of the last n completed sessions for this user+deck."""
    result = (
        client.table("sessions")
        .select("id")
        .eq("user_id", user_id)
        .eq("deck_id", deck_id)
        .eq("is_complete", True)
        .order("ended_at", desc=True)
        .limit(n)
        .execute()
    )
    return [s["id"] for s in result.data]


def get_recent_hard_card_ids(
    client: Client,
    user_id: str,
    deck_id: str,
    n: int = 3,
) -> list[str]:
    """
    Return card IDs rated Again or Hard (grade <= 2) in the last n sessions.
    These are the only candidates for bonus card injection — cards the user
    genuinely struggled with, not random recently-seen cards.
    """
    session_ids = _get_recent_session_ids(client, user_id, deck_id, n)
    if not session_ids:
        return []

    result = (
        client.table("session_reviews")
        .select("card_id")
        .in_("session_id", session_ids)
        .lte("grade", 2)          # Again (1) or Hard (2) only
        .execute()
    )
    # Deduplicate — same hard card can appear across multiple sessions
    return list({r["card_id"] for r in result.data})


def get_deck_retention(
    client: Client,
    user_id: str,
    deck_id: str,
    days: int = 30,
) -> float:
    """
    Compute retention rate (0–100) for this deck over the last N days.
    A review is correct if grade >= 3 (Good or Easy).
    Returns 75.0 as a neutral default when the user has no review history yet.
    """
    from datetime import datetime, timedelta, timezone
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()

    result = (
        client.table("session_reviews")
        .select("grade")
        .eq("user_id", user_id)
        .eq("deck_id", deck_id)
        .gte("created_at", cutoff)
        .execute()
    )
    reviews = result.data
    if not reviews:
        return 75.0  # no history → neutral; don't flood a brand-new user with bonus cards

    correct = sum(1 for r in reviews if r["grade"] >= 3)
    return round(correct / len(reviews) * 100, 1)


def update_streak_and_points(
    client: Client,
    user_id: str,
    points_to_add: int,
    _today: date | None = None,   # injectable so tests don't need to patch datetime
) -> dict:
    today = _today or date.today()
    yesterday = today - timedelta(days=1)

    _existing_res = (
        client.table("user_streaks")
        .select("*")
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    existing = _existing_res.data if _existing_res else None

    if existing is None:
        new_streak = 1
        longest    = 1
        new_points = points_to_add
    else:
        current    = existing.get("current_streak", 0)
        longest    = existing.get("longest_streak", 0)
        new_points = (existing.get("total_points") or 0) + points_to_add
        last_raw   = existing.get("last_study_date")

        if last_raw is None:
            new_streak = 1
        else:
            last_date = date.fromisoformat(str(last_raw)[:10])
            if last_date == today:
                # User already studied today (e.g. second session in a day) — no increment
                new_streak = current
            elif last_date == yesterday:
                # Consecutive day — extend the streak
                new_streak = current + 1
            else:
                # Gap of 2+ days — reset; losing a streak hurts but teaches consistency
                new_streak = 1

        longest = max(longest, new_streak)

    client.table("user_streaks").upsert(
        {
            "user_id":         user_id,
            "current_streak":  new_streak,
            "longest_streak":  longest,
            "last_study_date": str(today),
            "total_points":    new_points,
            "updated_at":      datetime.now(timezone.utc).isoformat(),
        },
        on_conflict="user_id",
    ).execute()

    return {"current_streak": new_streak, "total_points": new_points}
