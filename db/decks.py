"""Deck and card CRUD against Supabase using the service-role client."""

from __future__ import annotations

from datetime import datetime, timezone

from supabase import Client

from pipeline.generate import Flashcard


def save_deck(
    client: Client,
    user_id: str,
    title: str,
    source: str,
    cards: list[Flashcard],
) -> dict:
    """Insert a deck row then bulk-insert its cards. Returns the deck row."""
    deck_result = (
        client.table("decks")
        .insert({"user_id": user_id, "title": title, "source": source, "card_count": len(cards)})
        .execute()
    )
    deck = deck_result.data[0]
    deck_id = deck["id"]

    card_rows = [
        {
            "deck_id": deck_id,
            "question": c.question,
            "answer": c.answer,
            "difficulty": c.difficulty,
            "tags": c.tags or [],
            "example": c.example,
            "analogy": c.analogy,
            "hint": c.hint,
            "common_mistake": c.common_mistake,
        }
        for c in cards
    ]
    client.table("cards").insert(card_rows).execute()
    return deck


def get_user_decks(client: Client, user_id: str) -> list[dict]:
    """Return all decks owned by user_id, newest first, with due_today count."""
    decks = (
        client.table("decks")
        .select("id, title, source, card_count, created_at")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .execute()
    ).data
    if not decks:
        return decks

    # Build card_id → deck_id map in one query
    deck_ids = [d["id"] for d in decks]
    cards = (
        client.table("cards")
        .select("id, deck_id")
        .in_("deck_id", deck_ids)
        .execute()
    ).data
    card_to_deck = {c["id"]: c["deck_id"] for c in cards}

    # Count due cards per deck in one query (filter server-side by due_date ≤ now)
    due_by_deck: dict[str, int] = {d["id"]: 0 for d in decks}
    if card_to_deck:
        now = datetime.now(timezone.utc).isoformat()
        due_rows = (
            client.table("card_reviews")
            .select("card_id")
            .eq("user_id", user_id)
            .in_("card_id", list(card_to_deck.keys()))
            .lte("due_date", now)
            .execute()
        ).data
        for r in due_rows:
            deck_id = card_to_deck.get(r["card_id"])
            if deck_id:
                due_by_deck[deck_id] += 1

    for d in decks:
        d["due_today"] = due_by_deck[d["id"]]
    return decks


def delete_deck(client: Client, deck_id: str, user_id: str) -> bool:
    """
    Delete a deck and all its cards (CASCADE handles cards/card_reviews/sessions).
    Returns True if a row was deleted, False if not found or not owned by user.
    """
    result = (
        client.table("decks")
        .delete()
        .eq("id", deck_id)
        .eq("user_id", user_id)
        .execute()
    )
    return bool(result.data)


def get_deck_with_cards(client: Client, deck_id: str, user_id: str) -> dict | None:
    """Return deck + its cards, or None if not found / not owned by user."""
    deck_result = (
        client.table("decks")
        .select("*")
        .eq("id", deck_id)
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    if not (deck_result and deck_result.data):
        return None
    deck = deck_result.data
    cards_result = (
        client.table("cards")
        .select("*")
        .eq("deck_id", deck_id)
        .execute()
    )
    deck["cards"] = cards_result.data
    return deck
