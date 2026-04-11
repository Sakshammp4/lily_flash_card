"""OpenAI embedding helpers for the RAG pipeline."""

import os
import logging
import threading

from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()

logger = logging.getLogger("lilyflashcard.rag.embed")

EMBED_MODEL = "text-embedding-3-small"
EMBED_DIMENSIONS = 1536

_client: OpenAI | None = None
_client_lock = threading.Lock()


def _get_client() -> OpenAI:
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                api_key = os.getenv("OPENAI_API_KEY")
                if not api_key:
                    raise EnvironmentError("OPENAI_API_KEY is not set.")
                _client = OpenAI(api_key=api_key)
    return _client


def embed_texts(texts: list[str]) -> list[list[float]]:
    """
    Embed a list of text strings using OpenAI text-embedding-3-small.
    Returns a list of float vectors in the same order as the input.

    Raises:
        EnvironmentError: OPENAI_API_KEY missing.
        RuntimeError: OpenAI API call failed.
    """
    if not texts:
        return []
    try:
        response = _get_client().embeddings.create(
            model=EMBED_MODEL,
            input=texts,
        )
        return [item.embedding for item in response.data]
    except Exception as e:
        raise RuntimeError(f"Embedding failed: {e}") from e


def embed_query(text: str) -> list[float]:
    """Embed a single query string. Used at search time."""
    return embed_texts([text])[0]
