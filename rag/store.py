"""Pinecone vector store helpers for the RAG pipeline."""

import os
import logging
import threading
from typing import Any

from dotenv import load_dotenv
from pinecone import Pinecone

from rag.embed import embed_texts, embed_query

load_dotenv()

logger = logging.getLogger("lilyflashcard.rag.store")

INDEX_NAME = "lily-flashcard"

_pc: Pinecone | None = None
_pc_lock = threading.Lock()


def _get_index():
    global _pc
    if _pc is None:
        with _pc_lock:
            if _pc is None:
                api_key = os.getenv("PINECONE_API_KEY")
                if not api_key:
                    raise EnvironmentError("PINECONE_API_KEY is not set.")
                _pc = Pinecone(api_key=api_key)
    return _pc.Index(INDEX_NAME)


def upsert_chunks(deck_id: str, chunks: list[str]) -> int:
    """
    Embed all chunks and upsert them into Pinecone under the deck's namespace.

    Each vector ID is  "<deck_id>#<chunk_index>" so they can be deleted
    by namespace when a deck is removed.

    Returns the number of vectors upserted.
    """
    if not chunks:
        return 0

    embeddings = embed_texts(chunks)
    vectors = [
        {
            "id": f"{deck_id}#{i}",
            "values": embedding,
            "metadata": {"deck_id": deck_id, "chunk_index": i, "text": chunk},
        }
        for i, (chunk, embedding) in enumerate(zip(chunks, embeddings))
    ]

    index = _get_index()
    index.upsert(vectors=vectors, namespace=deck_id)
    logger.info(f"Upserted {len(vectors)} vectors for deck {deck_id!r}")
    return len(vectors)


def search_chunks(deck_id: str, query: str, top_k: int = 5) -> list[dict[str, Any]]:
    """
    Embed the query and return the top_k most relevant chunks for the deck.

    Returns a list of dicts with keys: text, chunk_index, score.
    """
    query_vector = embed_query(query)
    index = _get_index()

    result = index.query(
        namespace=deck_id,
        vector=query_vector,
        top_k=top_k,
        include_metadata=True,
    )

    return [
        {
            "text": match.metadata.get("text", ""),
            "chunk_index": match.metadata.get("chunk_index", -1),
            "score": match.score,
        }
        for match in result.matches
    ]


def deck_has_embeddings(deck_id: str) -> bool:
    """Return True if the deck namespace already has vectors in Pinecone."""
    try:
        index = _get_index()
        stats = index.describe_index_stats()
        ns = stats.namespaces or {}
        return deck_id in ns and ns[deck_id].vector_count > 0
    except Exception as e:
        logger.warning(f"Could not check embeddings for deck {deck_id}: {e}")
        return False


def delete_deck_embeddings(deck_id: str) -> None:
    """Delete all vectors for a deck (called when a deck is deleted)."""
    try:
        index = _get_index()
        index.delete(delete_all=True, namespace=deck_id)
        logger.info(f"Deleted all vectors for deck {deck_id!r}")
    except Exception as e:
        logger.warning(f"Failed to delete embeddings for deck {deck_id}: {e}")
