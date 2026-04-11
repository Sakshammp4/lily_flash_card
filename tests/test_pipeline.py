"""Unit tests for the Phase 1 pipeline (no LLM calls, no real PDFs required)."""

import json
import os
import tempfile

import pytest

from pipeline.chunk import chunk_text
from pipeline.generate import Flashcard
from pipeline.ingest import extract_text
from pipeline.output import build_deck_json, save_deck


# ── ingest.py ─────────────────────────────────────────────────────────────────

def test_ingest_rejects_non_pdf_extension():
    with pytest.raises(ValueError, match="Unsupported file type"):
        extract_text("notes.docx")


def test_ingest_raises_on_missing_file():
    with pytest.raises(FileNotFoundError):
        extract_text("data/does_not_exist.pdf")


# ── chunk.py ──────────────────────────────────────────────────────────────────

def test_chunk_splits_long_text():
    text = "Word " * 500  # 2500 chars — should produce multiple chunks
    chunks = chunk_text(text)
    assert len(chunks) > 1


def test_chunk_empty_string_returns_empty():
    assert chunk_text("") == []


def test_chunk_short_text_returns_one_chunk():
    text = "Quadratic equations have two solutions."
    chunks = chunk_text(text)
    assert len(chunks) == 1
    assert chunks[0] == text


# ── output.py ─────────────────────────────────────────────────────────────────

_SAMPLE_CARDS = [
    Flashcard(
        question="What is the quadratic formula?",
        answer="x = (-b ± √(b²-4ac)) / 2a",
        difficulty="medium",
        tags=["algebra", "quadratic"],
        example="For x² - 5x + 6 = 0: x = (5 ± √(25-24)) / 2 → x = 3 or x = 2",
        analogy="Like a recipe that always finds where a parabola crosses the x-axis.",
        hint="Identify a, b, c from ax² + bx + c = 0 first.",
        common_mistake="Forgetting to apply the ± — students often only compute one root.",
    ),
    Flashcard(
        question="What does the discriminant tell you?",
        answer="The number and type of roots: positive → two real roots, zero → one real root, negative → no real roots.",
        difficulty="easy",
        tags=["algebra"],
        example=None,
        analogy=None,
        hint="The discriminant is the part under the square root in the quadratic formula.",
        common_mistake="Confusing a negative discriminant with 'no solution' — it means two complex roots.",
    ),
]


def test_build_deck_json_structure():
    deck = build_deck_json(_SAMPLE_CARDS, source_filename="math.pdf", deck_title="Algebra Basics")
    assert deck["deck_title"] == "Algebra Basics"
    assert deck["source"] == "math.pdf"
    assert deck["card_count"] == 2
    assert len(deck["cards"]) == 2
    assert "generated_at" in deck


def test_build_deck_json_title_defaults_to_filename():
    deck = build_deck_json(_SAMPLE_CARDS, source_filename="data/chapter3.pdf")
    assert deck["deck_title"] == "chapter3"


def test_save_deck_writes_valid_json():
    deck = build_deck_json(_SAMPLE_CARDS, source_filename="test.pdf", deck_title="Test Deck")
    with tempfile.TemporaryDirectory() as tmpdir:
        path = save_deck(deck, output_dir=tmpdir, filename="test_output.json")
        assert os.path.exists(path)
        with open(path, encoding="utf-8") as f:
            loaded = json.load(f)
        assert loaded["card_count"] == 2
        assert loaded["cards"][0]["question"] == "What is the quadratic formula?"


def test_flashcard_rich_fields_serialized():
    deck = build_deck_json(_SAMPLE_CARDS, source_filename="test.pdf", deck_title="Rich Fields")
    card = deck["cards"][0]
    assert card["example"] is not None
    assert card["analogy"] is not None
    assert card["hint"] is not None
    assert card["common_mistake"] is not None
    # Second card has nulls — ensure they serialize correctly
    card2 = deck["cards"][1]
    assert card2["example"] is None
    assert card2["analogy"] is None


def test_save_deck_auto_filename():
    deck = build_deck_json(_SAMPLE_CARDS, source_filename="test.pdf", deck_title="My Deck")
    with tempfile.TemporaryDirectory() as tmpdir:
        path = save_deck(deck, output_dir=tmpdir)
        assert "My_Deck.json" in path
