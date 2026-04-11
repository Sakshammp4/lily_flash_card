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
    return result.data if result else None


def get_deck_states(client: Client, user_id: str, deck_id: str) -> list[dict]:
    # card_reviews has no deck_id column — resolve card IDs via the cards table first
    card_ids = [
        c["id"]
        for c in client.table("cards").select("id").eq("deck_id", deck_id).execute().data
    ]
    if not card_ids:
        return []
    result = (
        client.table("card_reviews")
        .select("*")
        .eq("user_id", user_id)
        .in_("card_id", card_ids)
        .execute()
    )
    return result.data


def upsert_card_state(
    client: Client,
    user_id: str,
    card_id: str,
    state: dict,
) -> dict:
    # UPSERT on (user_id, card_id) — card_reviews has no deck_id column
    row = {"user_id": user_id, "card_id": card_id, **state}
    result = (
        client.table("card_reviews")
        .upsert(row, on_conflict="user_id,card_id")
        .execute()
    )
    return result.data[0]
