"""Serialize the flashcard deck to structured JSON."""

import json
import os
from datetime import datetime, timezone

from .generate import Flashcard


def build_deck_json(
    cards: list[Flashcard],
    source_filename: str,
    deck_title: str | None = None,
) -> dict:
    """
    Wrap a list of Flashcard objects into a deck envelope.

    Structure:
    {
      "deck_title": str,
      "source": str,
      "generated_at": ISO-8601 string,
      "card_count": int,
      "cards": [ { question, answer, difficulty, tags }, ... ]
    }
    """
    title = deck_title or os.path.splitext(os.path.basename(source_filename))[0]
    return {
        "deck_title": title,
        "source": source_filename,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "card_count": len(cards),
        "cards": [card.model_dump() for card in cards],
    }


def save_deck(deck: dict, output_dir: str, filename: str | None = None) -> str:
    """
    Write the deck dict to a JSON file in output_dir.

    Returns the absolute path to the written file.
    """
    os.makedirs(output_dir, exist_ok=True)
    if filename is None:
        safe_title = deck["deck_title"].replace(" ", "_").replace("/", "-")
        filename = f"{safe_title}.json"
    path = os.path.join(output_dir, filename)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(deck, f, indent=2, ensure_ascii=False)
    return os.path.abspath(path)
