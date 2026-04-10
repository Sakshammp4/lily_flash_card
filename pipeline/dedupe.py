"""Remove near-identical flashcards generated from overlapping chunks."""

from difflib import SequenceMatcher

from .generate import Flashcard


def _similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, a.lower(), b.lower()).ratio()


def _richness(card: Flashcard) -> int:
    """Count non-null optional fields — used to pick the better duplicate."""
    return sum(
        1
        for f in [card.example, card.analogy, card.hint, card.common_mistake]
        if f is not None
    )


def deduplicate(cards: list[Flashcard], threshold: float = 0.85) -> list[Flashcard]:
    """
    Remove near-duplicate cards by comparing question similarity.

    When two questions score >= threshold similarity, the card with more
    non-null optional fields is kept. The first card wins on a tie.

    Args:
        cards: List of Flashcard objects from the full deck.
        threshold: Similarity ratio above which two questions are considered duplicates.

    Returns:
        Deduplicated list of Flashcard objects.
    """
    kept: list[Flashcard] = []
    for card in cards:
        duplicate_index = -1
        for i, existing in enumerate(kept):
            if _similarity(card.question, existing.question) >= threshold:
                duplicate_index = i
                break
        if duplicate_index == -1:
            kept.append(card)
        elif _richness(card) > _richness(kept[duplicate_index]):
            kept[duplicate_index] = card
    return kept
