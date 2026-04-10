"""Structured logging configuration for the LilyFlashCard API."""

import logging
import sys


def setup_logging() -> None:
    """
    Configure root logger to write structured lines to stdout.

    Format: 2026-04-11 10:23:01 | INFO     | lilyflashcard.upload | [a1b2c3d4] Pipeline started (waited 0.12s)
    Called once inside the FastAPI lifespan so it does not pollute test output
    during unit-test runs (tests never call lifespan).
    """
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(
        logging.Formatter(
            fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
    )
    root = logging.getLogger()
    if not root.handlers:          # avoid duplicate handlers on reload
        root.setLevel(logging.INFO)
        root.addHandler(handler)
