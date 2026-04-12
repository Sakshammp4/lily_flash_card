"""POST /upload — accepts a PDF file and returns a generated flashcard deck."""

import asyncio
import functools
import logging
import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from api.dependencies import get_optional_user
from api.models import DeckOut
from db import decks as deck_db
from db.client import get_service_client
from pipeline.chunk import chunk_text
from pipeline.dedupe import deduplicate
from pipeline.generate import generate_deck, generate_deck_title
from pipeline.ingest import extract_text
from pipeline.output import build_deck_json

router = APIRouter()
logger = logging.getLogger("lilyflashcard.upload")

# ── Back-pressure constants ────────────────────────────────────────────────
# Total requests allowed in-flight (queued + actively running) before 503.
MAX_PENDING = 50


@router.post(
    "/upload",
    response_model=DeckOut,
    summary="Upload a PDF and generate flashcards",
    responses={
        200: {"description": "Deck generated successfully.", "model": DeckOut},
        400: {
            "description": "Bad input — non-PDF file, scanned/handwritten PDF, or corrupt bytes.",
            "content": {"application/json": {"example": {"detail": "Only PDF files are accepted."}}},
        },
        422: {
            "description": "Valid PDF but the LLM produced zero flashcards.",
            "content": {
                "application/json": {
                    "example": {
                        "detail": "No flashcards could be generated from this PDF. "
                        "Check that the document contains readable study content."
                    }
                }
            },
        },
        500: {
            "description": "Server misconfiguration — GROQ_API_KEY not set.",
            "content": {
                "application/json": {
                    "example": {"detail": "GROQ_API_KEY is not set. Add it to your .env file."}
                }
            },
        },
        503: {
            "description": "Server at capacity or pipeline slot wait timed out.",
            "content": {
                "application/json": {
                    "example": {
                        "detail": "Server is busy. Your request waited 30s for a pipeline slot. Try again shortly."
                    }
                }
            },
        },
    },
)
async def upload_pdf(
    request: Request,
    file: Annotated[
        UploadFile,
        File(description="A PDF file — typed or handwritten. Handwritten PDFs are processed via LLM vision OCR (max 5 pages)."),
    ],
    title: Annotated[
        str | None,
        Form(
            description="Optional deck title. Defaults to the PDF filename (without extension) if omitted.",
            examples=["Biology Chapter 5 — Cell Division"],
        ),
    ] = None,
    user_id: str | None = Depends(get_optional_user),
) -> JSONResponse:
    """
    Upload a PDF and receive a complete flashcard deck as JSON.

    **Pipeline steps** (run server-side):
    1. Validate the file is a `.pdf`
    2. Classify PDF — text or handwritten (avg chars/page heuristic)
       - Text PDF      → PyMuPDF direct extraction (fast, free)
       - Handwritten   → Groq LLM vision OCR, max 5 pages
    3. Split text into overlapping chunks
    4. Call Groq LLM to generate up to 5 cards per chunk
       *(transient API errors are retried up to 3 times with exponential backoff)*
    5. Remove near-duplicate cards (question similarity ≥ 85 %)
    6. Return the deck

    **Concurrency**: up to 10 pipelines run in parallel. Further requests queue
    and are served as slots free up. If the queue is full (50 in-flight) or a
    request waits more than 30 s, a **503** is returned immediately.

    **Nothing is written to disk** — the PDF bytes and generated deck live only
    in server RAM for the duration of the request.
    """
    req_id = uuid.uuid4().hex[:8]
    t_received = time.perf_counter()

    # ── 1. Fast validation (before touching app state) ─────────────────────
    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted.")

    # ── 2. Back-pressure gate ──────────────────────────────────────────────
    # Single-threaded event loop: incrementing pending is safe with no lock.
    pending: int = request.app.state.pending
    if pending >= MAX_PENDING:
        logger.warning(
            f"[{req_id}] 503 Rejected — server at capacity "
            f"(pending={pending}/{MAX_PENDING})"
        )
        raise HTTPException(
            status_code=503,
            detail=f"Server at capacity ({pending} requests in flight). Try again shortly.",
        )

    request.app.state.pending += 1
    logger.info(
        f"[{req_id}] Received upload: file={file.filename!r} "
        f"pending={request.app.state.pending}/{MAX_PENDING}"
    )

    try:
        # ── 3. Read + ingest (fast, non-blocking) ──────────────────────────
        pdf_bytes = await file.read()

        try:
            text = extract_text(pdf_bytes)
        except ValueError as e:
            logger.warning(f"[{req_id}] 400 Bad PDF — {e}")
            raise HTTPException(status_code=400, detail=str(e))

        # Auto-generate a smart title from PDF content if the user didn't provide one
        if not title:
            title = generate_deck_title(text)
            if title:
                logger.info(f"[{req_id}] LLM-generated title: {title!r}")

        # Safety cap — never send more than 20 chunks to the LLM regardless of PDF size.
        # Beyond this, Groq rate limits kick in and results degrade with repeated retries.
        _MAX_CHUNKS = 20
        chunks = chunk_text(text)[:_MAX_CHUNKS]
        logger.info(f"[{req_id}] Chunked into {len(chunks)} chunks (cap={_MAX_CHUNKS})")

        # ── 3b. Build user context from profile (if authenticated) ─────────
        user_context: dict | None = None
        if user_id:
            try:
                profile_result = (
                    get_service_client()
                    .table("profiles")
                    .select("class, stream, subjects, weak_areas")
                    .eq("id", user_id)
                    .maybe_single()
                    .execute()
                )
                if profile_result and profile_result.data:
                    p = profile_result.data
                    # Only pass context if at least one field is populated
                    if any([p.get("class"), p.get("stream"), p.get("subjects"), p.get("weak_areas")]):
                        user_context = {
                            "class": p.get("class"),
                            "stream": p.get("stream"),
                            "subjects": p.get("subjects") or [],
                            "weak_areas": p.get("weak_areas") or [],
                        }
                        logger.info(f"[{req_id}] User context loaded for personalized generation")
            except Exception as e:
                logger.warning(f"[{req_id}] Could not fetch profile for personalization: {e}")

        # ── 4. Blocking pipeline (LLM calls) ──────────────────────────────
        # Runs in a thread pool so the event loop stays free for other requests.
        # The semaphore caps concurrent executions; asyncio.timeout() prevents
        # a request from waiting in the queue longer than queue_wait_timeout.
        semaphore: asyncio.Semaphore = request.app.state.semaphore
        executor = request.app.state.executor
        queue_timeout: float    = request.app.state.queue_wait_timeout
        pipeline_timeout: float = request.app.state.pipeline_exec_timeout

        t_queued = time.perf_counter()
        logger.info(
            f"[{req_id}] Waiting for pipeline slot "
            f"(slots_free={semaphore._value}, queue_timeout={queue_timeout}s)"
        )

        # ── Phase A: acquire a pipeline slot (queue wait only) ────────────
        try:
            async with asyncio.timeout(queue_timeout):
                await semaphore.acquire()
        except asyncio.TimeoutError:
            waited = time.perf_counter() - t_queued
            logger.warning(
                f"[{req_id}] 503 Queue timeout — waited {waited:.1f}s for a pipeline slot "
                f"(slots_free={semaphore._value})"
            )
            raise HTTPException(
                status_code=503,
                detail=(
                    f"Server is busy. Your request waited {waited:.0f}s for a free pipeline slot. "
                    "Try again shortly."
                ),
            )

        # ── Phase B: run the pipeline (LLM calls, retries) ───────────────
        wait_s = time.perf_counter() - t_queued
        logger.info(f"[{req_id}] Pipeline started (queued for {wait_s:.2f}s)")
        t_start = time.perf_counter()

        try:
            loop = asyncio.get_event_loop()
            try:
                async with asyncio.timeout(pipeline_timeout):
                    _generate = functools.partial(generate_deck, chunks, user_context=user_context)
                    cards = await loop.run_in_executor(executor, _generate)
            except asyncio.TimeoutError:
                elapsed = time.perf_counter() - t_start
                logger.warning(
                    f"[{req_id}] 503 Pipeline timeout after {elapsed:.1f}s "
                    f"(limit={pipeline_timeout}s) — LLM calls too slow"
                )
                raise HTTPException(
                    status_code=503,
                    detail=(
                        f"Card generation timed out after {elapsed:.0f}s. "
                        "The LLM is taking too long — please try again."
                    ),
                )
            except EnvironmentError as e:
                logger.error(f"[{req_id}] 500 Server misconfiguration — {e}")
                raise HTTPException(status_code=500, detail=str(e))

            pipeline_s = time.perf_counter() - t_start
            logger.info(
                f"[{req_id}] Pipeline done: {len(cards)} cards in {pipeline_s:.2f}s"
            )
        finally:
            # Always release — even if an exception was raised above
            semaphore.release()

        # ── 5. Post-processing + response ──────────────────────────────────
        if not cards:
            logger.warning(f"[{req_id}] 422 — LLM produced zero cards")
            raise HTTPException(
                status_code=422,
                detail=(
                    "No flashcards could be generated from this PDF. "
                    "Check that the document contains readable study content."
                ),
            )

        cards = deduplicate(cards)
        deck = build_deck_json(
            cards,
            source_filename=file.filename or "upload.pdf",
            deck_title=title,
        )

        # ── 6. Persist to Supabase if authenticated ────────────────────────
        if user_id:
            try:
                saved = deck_db.save_deck(
                    get_service_client(),
                    user_id=user_id,
                    title=deck["deck_title"],
                    source=file.filename or "upload.pdf",
                    cards=cards,
                )
                deck["deck_id"] = saved["id"]
                logger.info(f"[{req_id}] Deck saved to Supabase: {saved['id']}")
            except Exception as e:
                logger.warning(f"[{req_id}] Supabase save failed (deck still returned): {e}")

        total_s = time.perf_counter() - t_received
        logger.info(
            f"[{req_id}] 200 OK — {deck['card_count']} cards returned in {total_s:.2f}s"
        )
        return JSONResponse(content=deck)

    finally:
        # Always decrement — even if an HTTPException was raised above.
        request.app.state.pending -= 1
