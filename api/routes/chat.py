"""POST /decks/{deck_id}/chat — RAG-powered chat with a deck's source PDF."""

import logging
import os

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from groq import Groq

from api.dependencies import get_current_user
from db.client import get_service_client
from rag.store import upsert_chunks, search_chunks, deck_has_embeddings
from pipeline.chunk import chunk_text

router = APIRouter()
logger = logging.getLogger("lilyflashcard.chat")

CHAT_MODEL = os.getenv("MODEL_NAME", "llama3-70b-8192")

_SYSTEM_PROMPT = """\
You are a helpful study assistant. You answer questions strictly based on the \
provided excerpts from the student's own notes or PDF.

Rules:
- Answer only from the context below. Do not use outside knowledge.
- If the context doesn't contain enough information, say so clearly.
- Be concise, clear, and educational.
- Use bullet points or numbered lists when helpful.
"""


class ChatRequest(BaseModel):
    message: str


def _get_groq_client() -> Groq:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise EnvironmentError("GROQ_API_KEY is not set.")
    return Groq(api_key=api_key)


def _fetch_deck_chunks(deck_id: str, user_id: str) -> list[str] | None:
    """
    Fetch the deck's source text from Supabase cards table and rechunk it.
    Returns None if the deck doesn't exist or doesn't belong to the user.
    """
    result = (
        get_service_client()
        .table("decks")
        .select("id")
        .eq("id", deck_id)
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    if not (result and result.data):
        return None

    cards_result = (
        get_service_client()
        .table("cards")
        .select("question, answer, example, analogy")
        .eq("deck_id", deck_id)
        .execute()
    )
    if not (cards_result and cards_result.data):
        return []

    # Reconstruct text blocks from card content to use as RAG source
    blocks = []
    for card in cards_result.data:
        parts = [card["question"], card["answer"]]
        if card.get("example"):
            parts.append(f"Example: {card['example']}")
        if card.get("analogy"):
            parts.append(f"Analogy: {card['analogy']}")
        blocks.append(" | ".join(parts))

    return chunk_text("\n\n".join(blocks))


@router.post(
    "/decks/{deck_id}/chat",
    summary="Chat with a deck using RAG",
    responses={
        200: {"description": "Streaming text response from the LLM."},
        403: {"description": "Deck not found or does not belong to you."},
        400: {"description": "Message is empty."},
    },
)
async def chat_with_deck(
    deck_id: str,
    body: ChatRequest,
    user_id: str = Depends(get_current_user),
):
    """
    Ask a question about a deck's content. Uses RAG:
    1. On first call: embeds the deck's card content and stores in Pinecone (lazy).
    2. On every call: retrieves the top-5 most relevant chunks and streams an answer.
    """
    if not body.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    # ── 1. Lazy embedding — only runs on first chat for this deck ──────────
    if not deck_has_embeddings(deck_id):
        logger.info(f"No embeddings found for deck {deck_id!r} — building now (lazy)")
        chunks = _fetch_deck_chunks(deck_id, user_id)
        if chunks is None:
            raise HTTPException(status_code=403, detail="Deck not found or access denied.")
        if not chunks:
            raise HTTPException(status_code=422, detail="Deck has no content to chat with.")
        upsert_chunks(deck_id, chunks)

    # ── 2. Semantic search — find relevant chunks ──────────────────────────
    hits = search_chunks(deck_id, body.message, top_k=5)
    if not hits:
        raise HTTPException(status_code=422, detail="Could not find relevant content in this deck.")

    context = "\n\n---\n\n".join(hit["text"] for hit in hits)

    # ── 3. Stream LLM response ─────────────────────────────────────────────
    def generate():
        try:
            client = _get_groq_client()
            stream = client.chat.completions.create(
                model=CHAT_MODEL,
                messages=[
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": (
                            f"Context from my notes:\n\n{context}\n\n"
                            f"My question: {body.message}"
                        ),
                    },
                ],
                stream=True,
            )
            for chunk in stream:
                delta = chunk.choices[0].delta.content
                if delta:
                    yield delta
        except Exception as e:
            logger.error(f"Chat stream error for deck {deck_id!r}: {e}")
            yield f"\n\n[Error: {e}]"

    return StreamingResponse(generate(), media_type="text/plain")
