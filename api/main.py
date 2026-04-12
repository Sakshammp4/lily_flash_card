"""FastAPI application — entry point and lifecycle management."""

import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.logger import setup_logging
from api.models import HealthOut
from api.routes.auth import router as auth_router
from api.routes.chat import router as chat_router
from api.routes.decks import router as decks_router
from api.routes.sessions import router as sessions_router
from api.routes.stats import router as stats_router
from api.routes.upload import router as upload_router

logger = logging.getLogger("lilyflashcard")

# ── Concurrency config ──────────────────────────────────────────────────────
# Max pipelines running simultaneously. Requests beyond this queue.
PIPELINE_CONCURRENCY = 10

# Max total requests in-flight (queued + running) before the server returns 503.
# Prevents unbounded memory growth at extreme traffic (e.g. 100 req/s burst).
MAX_PENDING = 50

# Seconds a request will wait to *acquire* a pipeline slot before giving up with 503.
# Only covers queue time — not pipeline execution time.
QUEUE_WAIT_TIMEOUT = 30.0

# Seconds the pipeline itself (LLM calls + retries) is allowed to run once started.
# OCR + card generation with rate-limit retries can easily take 60-90 s.
PIPELINE_EXEC_TIMEOUT = 120.0
# ───────────────────────────────────────────────────────────────────────────


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Initialise shared resources at startup; clean up on shutdown.

    app.state fields set here:
      semaphore          — asyncio.Semaphore capping concurrent pipelines
      executor           — ThreadPoolExecutor for blocking pipeline calls
      pending            — int counter of requests currently in-flight
      queue_wait_timeout — float seconds before a queued request times out
    """
    setup_logging()
    logger.info(
        f"Starting LilyFlashCard API "
        f"(concurrency={PIPELINE_CONCURRENCY}, max_pending={MAX_PENDING}, "
        f"queue_timeout={QUEUE_WAIT_TIMEOUT}s)"
    )
    app.state.semaphore = asyncio.Semaphore(PIPELINE_CONCURRENCY)
    app.state.executor = ThreadPoolExecutor(max_workers=PIPELINE_CONCURRENCY)
    app.state.pending = 0
    app.state.queue_wait_timeout = QUEUE_WAIT_TIMEOUT
    app.state.pipeline_exec_timeout = PIPELINE_EXEC_TIMEOUT
    yield
    app.state.executor.shutdown(wait=False)
    logger.info("LilyFlashCard API shut down.")


app = FastAPI(
    title="LilyFlashCard API",
    description="""
## Overview
Upload any typed/digital PDF and receive a structured flashcard deck — no sign-up required.

The pipeline runs entirely server-side:
1. **Ingest** — extracts embedded text via PyMuPDF (rejects scanned/handwritten PDFs)
2. **Chunk** — splits text into overlapping windows sized for 1–2 cards each
3. **Generate** — calls Groq LLM with an active-recall prompt, producing up to 5 cards per chunk
4. **Deduplicate** — removes near-identical questions generated from overlapping chunks
5. **Return** — sends the full deck as a JSON response (nothing is written to disk)

## Reliability
- Transient Groq API failures are **retried up to 3 times** with exponential backoff.
- Chunks that still fail after retries are **skipped** with a warning; the rest of the deck is returned.
- A broken pipeline never blocks others — each request runs in an isolated thread.

## Concurrency & back-pressure
| Limit | Value | Behaviour when exceeded |
|-------|-------|------------------------|
| Max parallel pipelines | 10 | Excess requests queue transparently |
| Max in-flight requests (queue + running) | 50 | Immediate **503** |
| Max queue wait time | 30 s | **503** after timeout |

## Error codes
| Code | Meaning |
|------|---------|
| 400  | Bad input — non-PDF file, scanned/handwritten PDF, or corrupt bytes |
| 422  | Valid PDF but the LLM produced zero flashcards |
| 500  | Server misconfiguration (e.g. missing `GROQ_API_KEY`) |
| 503  | Server at capacity or pipeline slot wait timed out — retry shortly |
""",
    version="3.0.0",
    lifespan=lifespan,
)

_ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "https://lily-flashcard.vercel.app",
    # Vercel preview deployments use *.vercel.app subdomains
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(upload_router, tags=["Flashcards"])
app.include_router(auth_router)
app.include_router(decks_router)
app.include_router(sessions_router)
app.include_router(stats_router)
app.include_router(chat_router, tags=["Chat"])


# ── Global unhandled-exception handler ────────────────────────────────────
# Catches any exception that escapes the endpoint without being converted to
# an HTTPException. Logs the full traceback server-side; returns a clean 500
# to the client (no raw tracebacks leaked over the wire).
@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.error(
        f"Unhandled exception on {request.method} {request.url.path}",
        exc_info=exc,
    )
    # CORS middleware doesn't wrap exception handler responses in all Starlette versions,
    # so we attach the origin header manually to avoid browser CORS blocks on 500s.
    import re
    origin = request.headers.get("origin", "")
    headers: dict[str, str] = {}
    if origin in _ALLOWED_ORIGINS or re.match(r"https://.*\.vercel\.app", origin):
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred. The issue has been logged."},
        headers=headers,
    )


# ── Health endpoint ────────────────────────────────────────────────────────
@app.get(
    "/health",
    response_model=HealthOut,
    tags=["Meta"],
    summary="Server health check",
    description=(
        "Returns `ok` and the number of free pipeline slots. "
        "Safe to poll from a load balancer or uptime monitor."
    ),
)
async def health_check() -> JSONResponse:
    semaphore: asyncio.Semaphore = app.state.semaphore
    return JSONResponse({
        "status": "ok",
        "pipeline_slots_free": semaphore._value,
    })
