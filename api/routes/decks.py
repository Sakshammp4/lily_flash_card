"""Deck retrieval endpoints — list decks, get deck with cards."""

import logging

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_current_user
from db import decks as deck_db
from db.client import get_service_client
from rag.store import delete_deck_embeddings

router = APIRouter(prefix="/decks", tags=["Decks"])
logger = logging.getLogger("lilyflashcard.decks")


@router.get(
    "",
    summary="List all your decks",
    responses={
        200: {"description": "Array of deck summaries (no cards), newest first."},
        401: {"description": "Missing or invalid token."},
    },
)
async def list_decks(user_id: str = Depends(get_current_user)):
    decks = deck_db.get_user_decks(get_service_client(), user_id)
    logger.info(f"[{user_id[:8]}] Listed {len(decks)} decks")
    return decks


@router.get(
    "/{deck_id}",
    summary="Get a deck with all its cards",
    responses={
        200: {"description": "Deck metadata + full card list."},
        401: {"description": "Missing or invalid token."},
        404: {"description": "Deck not found or not owned by you."},
    },
)
async def get_deck(deck_id: str, user_id: str = Depends(get_current_user)):
    deck = deck_db.get_deck_with_cards(get_service_client(), deck_id, user_id)
    if deck is None:
        raise HTTPException(status_code=404, detail="Deck not found.")
    logger.info(f"[{user_id[:8]}] Fetched deck {deck_id[:8]} ({deck['card_count']} cards)")
    return deck


@router.delete(
    "/{deck_id}",
    summary="Delete a deck and all its data",
    responses={
        200: {"description": "Deck deleted successfully."},
        401: {"description": "Missing or invalid token."},
        404: {"description": "Deck not found or not owned by you."},
    },
)
async def delete_deck(deck_id: str, user_id: str = Depends(get_current_user)):
    deleted = deck_db.delete_deck(get_service_client(), deck_id, user_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Deck not found or access denied.")

    # Clean up Pinecone embeddings — non-fatal if it fails
    delete_deck_embeddings(deck_id)

    logger.info(f"[{user_id[:8]}] Deleted deck {deck_id[:8]}")
    return {"message": "Deck deleted."}
