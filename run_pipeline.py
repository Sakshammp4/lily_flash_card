"""
run_pipeline.py — CLI entry point for the Phase 1 flashcard generation pipeline.

Usage:
    python run_pipeline.py <path/to/file.pdf> [--title "Deck Title"] [--out ./output]
"""

import argparse
import sys

from pipeline.ingest import extract_text
from pipeline.chunk import chunk_text
from pipeline.generate import generate_deck
from pipeline.output import build_deck_json, save_deck


def main():
    parser = argparse.ArgumentParser(
        description="Generate flashcards from a PDF using Groq LLM."
    )
    parser.add_argument("pdf", help="Path to the input PDF file.")
    parser.add_argument("--title", default=None, help="Optional deck title.")
    parser.add_argument(
        "--out", default="./output", help="Output directory for the JSON deck."
    )
    args = parser.parse_args()

    print(f"[1/4] Extracting text from: {args.pdf}")
    try:
        text = extract_text(args.pdf)
    except (ValueError, FileNotFoundError) as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
    print(f"      Extracted {len(text):,} characters.")

    print("[2/4] Chunking text...")
    chunks = chunk_text(text)
    print(f"      Created {len(chunks)} chunks.")

    print("[3/4] Generating flashcards via Groq LLM...")
    cards = generate_deck(chunks)
    print(f"      Generated {len(cards)} cards.")

    if not cards:
        print("WARNING: No cards were generated. Check your GROQ_API_KEY and PDF content.")
        sys.exit(1)

    print("[4/4] Saving deck to JSON...")
    deck = build_deck_json(cards, source_filename=args.pdf, deck_title=args.title)
    output_path = save_deck(deck, output_dir=args.out)
    print(f"      Deck saved: {output_path}")
    print(f"\nDone. {len(cards)} cards written to {output_path}")


if __name__ == "__main__":
    main()
