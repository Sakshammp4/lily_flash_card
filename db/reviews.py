from supabase import Client


def get_card_state(client: Client, user_id: str, card_id: str) -> dict | None:
    result = (
        client.table("card_reviews")
        .select("*")
        .eq("user_id", user_id)
        .eq("card_id", card_id)
        .maybe_single()
        .execute()
    )
    return result.data


def get_deck_states(client: Client, user_id: str, deck_id: str) -> list[dict]:
    # Fetch all FSRS states in one query; the queue builder joins them to deck cards in Python
    result = (
        client.table("card_reviews")
        .select("*")
        .eq("user_id", user_id)
        .eq("deck_id", deck_id)
        .execute()
    )
    return result.data


def upsert_card_state(
    client: Client,
    user_id: str,
    card_id: str,
    deck_id: str,
    state: dict,
) -> dict:
    # UPSERT on (user_id, card_id) because a user reviews the same card many times;
    # we never want duplicate rows — just update the existing FSRS state in place
    row = {"user_id": user_id, "card_id": card_id, "deck_id": deck_id, **state}
    result = (
        client.table("card_reviews")
        .upsert(row, on_conflict="user_id,card_id")
        .execute()
    )
    return result.data[0]
