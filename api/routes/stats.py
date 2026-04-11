import logging

from fastapi import APIRouter, Depends

from api.dependencies import get_current_user
from db import stats as stats_db
from db.client import get_service_client

router = APIRouter(tags=["Stats"])
logger = logging.getLogger("lilyflashcard.stats")


@router.get(
    "/decks/{deck_id}/stats",
    summary="Learning-state snapshot: mastered / shaky / due / new card counts + retention rate",
)
async def deck_stats(deck_id: str, user_id: str = Depends(get_current_user)):
    result = stats_db.get_deck_stats(get_service_client(), user_id, deck_id)
    logger.info(f"[{user_id[:8]}] Stats for deck {deck_id[:8]}")
    return result


@router.get(
    "/users/me/report",
    summary="7-day learning report: retention %, weakest topics, streak, daily activity",
)
async def weekly_report(user_id: str = Depends(get_current_user)):
    result = stats_db.get_weekly_report(get_service_client(), user_id)
    logger.info(f"[{user_id[:8]}] Weekly report requested")
    return result
