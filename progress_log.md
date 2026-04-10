# LilyFlashCard
> PDF-to-flashcard pipeline that ingests a typed PDF, chunks its text, calls a Groq LLM, and writes a structured JSON deck with rich pedagogical fields — built for the Cuemath hiring challenge.

---

## Change Log

### [2026-04-10] — Phase 2 Session 2: Concurrency, Resilience, Structured Logging, and Documentation

**WHAT changed:** `api/main.py`, `api/routes/upload.py`, `pipeline/generate.py`, `requirements.txt`, new file `api/logger.py`, new file `tests/stress_test.py`

**WHY it changed:** The Phase 2 Session 1 API was functionally correct but had no concurrency control, no retry logic on Groq failures, no visibility into request flow, and would silently crash or deadlock under any real load.

**HOW it was done:**

1. **Bounded concurrency — `api/main.py`**
   - `PIPELINE_CONCURRENCY = 10`, `MAX_PENDING = 50`, `QUEUE_WAIT_TIMEOUT = 30.0` declared as module-level constants.
   - All three resource objects (`asyncio.Semaphore`, `ThreadPoolExecutor(max_workers=10)`, pending counter) created inside a FastAPI lifespan context manager so they are torn down cleanly on shutdown.
   - `app.state.semaphore`, `app.state.executor`, `app.state.pending`, and `app.state.queue_wait_timeout` set during startup; executor is explicitly shut down during shutdown.

2. **Non-blocking async execution — `api/routes/upload.py`**
   - `generate_deck` (blocking Groq calls) is dispatched via `loop.run_in_executor(app.state.executor, ...)` so the asyncio event loop stays free while LLM I/O is in flight.
   - `asyncio.timeout(queue_wait_timeout)` wraps the `async with semaphore` block — a queued request waiting more than 30 s returns 503 immediately rather than hanging forever.

3. **Back-pressure gate — `api/routes/upload.py`**
   - `app.state.pending` (an int, safe in the single-threaded event loop) is checked before reading the file body.
   - If `pending >= MAX_PENDING` (50): immediate 503 "Server at capacity" without touching the file.
   - Counter incremented on entry, decremented in a `finally` block so it is always released even on exception.

4. **Tenacity retry — `pipeline/generate.py`**
   - `@retry(retry=retry_if_exception_type(RuntimeError), stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))` applied only to `generate_cards_for_chunk`.
   - Retries transient Groq failures (rate limits, network blips) up to 3 times with exponential back-off.
   - `before_sleep_log` emits a WARNING before each retry attempt.
   - After 3 exhausted attempts: RuntimeError re-raised → `generate_deck` catches it, logs WARNING, skips the chunk, continues generating remaining chunks.
   - `EnvironmentError` (missing API key) is not a `RuntimeError` subclass and is therefore not retried — it propagates immediately as a config error.

5. **Thread-safe LLM singleton — `pipeline/generate.py`**
   - `_get_llm()` refactored from the Phase 2 Session 1 simple singleton to a double-checked locking pattern using `threading.Lock()`.
   - Pattern: `if _llm is None → acquire _llm_lock → if _llm is None → initialize`.
   - Prevents the race condition where 10 worker threads simultaneously find `_llm is None` and all attempt initialization.

6. **Structured logging — `api/logger.py` + `api/routes/upload.py`**
   - `api/logger.py` created — `setup_logging()` configures the root logger to stdout with format `timestamp | LEVEL | name | message`.
   - `setup_logging()` is called inside the lifespan (not at import time) to avoid polluting test output.
   - Every request is assigned a UUID prefix (first 8 chars): `[a1b2c3d4]`.
   - Logged events per request: file received, chunk count, semaphore wait start (slots free + timeout), pipeline start (queued-for duration), pipeline done (card count + elapsed), final response code with total elapsed.
   - Error paths logged: 503 at capacity, 503 timeout, 400 bad PDF (message included).

7. **Global exception handler — `api/main.py`**
   - `@app.exception_handler(Exception)` catches any unhandled exception that escapes an endpoint.
   - Logs full traceback server-side with `exc_info=exc`.
   - Returns `{"detail": "An unexpected server error occurred. The issue has been logged."}` — no raw traceback is ever sent to the client.

8. **GET /health endpoint — `api/main.py`**
   - Returns `{"status": "ok", "pipeline_slots_free": N}`.
   - Reads live semaphore value; safe to poll from a load balancer.

9. **Full OpenAPI documentation — `api/models.py` + `api/routes/upload.py`**
   - `FlashcardOut`, `DeckOut`, `HealthOut` Pydantic models annotated with `Field(description=..., examples=[...])`.
   - All endpoints include `responses={}` dicts with HTTP status codes, descriptions, and example payloads.
   - FastAPI `description=` block explains concurrency limits, error codes, and pipeline steps.
   - Auto-surfaced at `/docs`.

**Side effects / Warnings:**
- `app.state.pending` is an int manipulated in the async event loop. This is safe only because FastAPI's default event loop is single-threaded. Do not move this to a thread if ever switching to a multi-loop setup.
- `asyncio.timeout` requires Python 3.11+. If targeting 3.10, replace with `asyncio.wait_for`.
- Stress test uses `async with lifespan(app)` directly — this couples the test to the lifespan implementation detail. If lifespan is renamed or restructured, `tests/stress_test.py` will break silently.

---

**Bugs fixed during this session:**

| # | Bug | Root Cause | Fix |
|---|-----|------------|-----|
| 1 | `app.state.semaphore` AttributeError in tests | Module-level `TestClient(app)` does not trigger the lifespan context manager | Changed test fixture to `with TestClient(app) as c: yield c` — context manager form triggers lifespan |
| 2 | `httpx.AsyncClient(app=app)` TypeError in stress test | Newer httpx removed the `app=` shorthand constructor argument | Changed to `httpx.AsyncClient(transport=ASGITransport(app=app))` |
| 3 | Lifespan not triggered in async stress test | `ASGITransport` does not run lifespan | Imported `lifespan` from `api.main` and wrapped the test with `async with lifespan(app):` |

---

**Stress test results (`tests/stress_test.py`):**
- 50 concurrent requests fired simultaneously (mocked pipeline: 150 ms delay)
- 0 HTTP errors, 0 exceptions
- Peak concurrency: exactly 10 (semaphore held — never exceeded)
- Throughput: ~64 req/s
- All 4 assertions passed

**Documented behavior under load:**
- Requests 1–10: fill pipeline slots immediately
- Requests 11–50: queue transparently, served as slots free
- Request 51+: immediate 503 — "Server at capacity (50 requests in flight)"
- Any request waiting > 30 s: 503 — "Server is busy. Waited 30 s for a pipeline slot."
- Groq API blip: retried 3x with exponential back-off, WARNING logged before each retry
- All retries exhausted: chunk skipped, WARNING logged, rest of deck continues
- Completely unhandled exception: full traceback logged server-side, clean 500 returned to client

**Final test count: 21/21 passing**

---

### [2026-04-10] — Phase 2 Session 1: Core FastAPI API + Deduplication

**WHAT changed:** New package `api/` (`__init__.py`, `routes/__init__.py`, `main.py`, `routes/upload.py`, `models.py`), new `pipeline/dedupe.py`, new `tests/test_api.py`. Modified `pipeline/generate.py` and `requirements.txt`.

**WHY it changed:** Phase 1 produced a working CLI pipeline. Phase 2 wraps it in an HTTP API so any client can upload a PDF and receive a deduplicated flashcard deck as JSON — without writing anything to disk.

**HOW it was done:**

1. **`api/main.py`** — FastAPI app entry point. Mounts the upload router. Defines a lifespan context manager (placeholder for resource init, expanded in Session 2).

2. **`api/routes/upload.py` — POST /upload**
   - Step 1: rejects non-`.pdf` filenames → 400.
   - Step 2: reads uploaded bytes → calls `extract_text(bytes)` → 400 if handwritten/invalid PDF.
   - Step 3: chunks → `generate_deck` → 500 if `GROQ_API_KEY` missing, 422 if zero cards produced.
   - Step 4: deduplication pass via `pipeline/dedupe.py`.
   - Step 5: returns full deck JSON. Nothing written to disk — file bytes live in RAM only.

3. **`api/models.py`** — Pydantic response models: `FlashcardOut` (8 fields mirroring `Flashcard`), `DeckOut` (metadata envelope + card list), `HealthOut`.

4. **`pipeline/dedupe.py` — near-duplicate removal**
   - Compares every pair of card questions using `difflib.SequenceMatcher.ratio()`.
   - Threshold: 0.85 — any two questions scoring ≥ 0.85 similarity are considered duplicates.
   - Tie-breaking: keeps the card with more non-null optional fields (`example`, `analogy`, `hint`, `common_mistake`) — called "richness score."
   - First card wins on a richness tie.

5. **`pipeline/generate.py` — LLM singleton**
   - `_build_llm()` (called per-chunk) replaced with `_get_llm()` module-level singleton: `ChatGroq` is built once per process, not once per chunk.
   - This is the simple (non-thread-safe) form; upgraded to double-checked locking in Session 2.

6. **`tests/test_api.py`** — 8 integration tests, all mocked (no real Groq API key required):
   - Happy path: valid PDF bytes → full deck JSON with correct structure.
   - 400: non-PDF filename, handwritten PDF (empty text), bytes that trigger `extract_text` ValueError.
   - 422: pipeline produces zero cards.
   - 500: missing `GROQ_API_KEY` (EnvironmentError path).
   - Response model shape assertions (card count, field presence).

**Side effects / Warnings:**
- `TestClient(app)` at module level does not trigger the lifespan context manager — any test that relies on `app.state` will fail with `AttributeError`. Always use the context manager fixture form (fixed before end of session; see bug table below).

---

**Bug found and fixed during this session:**

| # | Bug | Root Cause | Fix |
|---|-----|------------|-----|
| 1 | `AttributeError: app.state has no attribute semaphore` | Module-level `TestClient(app)` never triggers lifespan | Changed all test fixtures to `with TestClient(app) as c: yield c` |

**Test count: 19/19 passing (10 Phase 1 + 9 new — note: 8 new API tests + 1 dedupe unit test)**

---

### [2026-04-10] — Phase 1 Hardening: Error Handling Audit + Phase 2 Prep

**WHAT changed:** `pipeline/ingest.py`, `pipeline/generate.py`, `run_pipeline.py`, `tests/test_pipeline.py`

**WHY it changed:** Full end-to-end audit before closing Phase 1 revealed 4 gaps: crash on missing file, silent acceptance of non-PDF inputs, silent swallowing of per-chunk LLM failures, and incompatibility with FastAPI's bytes-based file uploads.

**HOW it was done:**

1. **pipeline/ingest.py** — `extract_text` now accepts `str | bytes`. In path mode: validates `.pdf` extension (raises `ValueError` for anything else), explicitly checks `os.path.exists` before calling `fitz.open` (raises `FileNotFoundError` with a clean message). In bytes mode: calls `fitz.open(stream=pdf_bytes, filetype="pdf")` — used by the FastAPI endpoint so uploaded files don't need to be written to disk first.

2. **pipeline/generate.py** — `generate_cards_for_chunk` now raises specific exceptions instead of swallowing them: `RuntimeError` for LLM API failures (rate limit, network, bad key), `ValueError` for unparseable JSON or schema validation failures. `generate_deck` catches these per-chunk, prints a visible `WARNING: chunk N/M skipped — <reason>` line, and continues processing remaining chunks.

3. **run_pipeline.py** — `except ValueError` expanded to `except (ValueError, FileNotFoundError)` to surface the new file-not-found error cleanly.

4. **tests/test_pipeline.py** — 2 new error-path tests added: `test_ingest_rejects_non_pdf_extension` and `test_ingest_raises_on_missing_file`. Total: **10 tests, all passing**.

**Side effects / Warnings:** N/A

---

**Bugs fixed:**

| # | Bug | Location | Root Cause | Fix |
|---|-----|----------|------------|-----|
| 5 | Crash on missing file (unhandled `pymupdf.FileNotFoundError`) | `run_pipeline.py` | `fitz.open` raises `pymupdf.FileNotFoundError` (not stdlib), only `ValueError` was caught | Added explicit `os.path.exists` check in `ingest.py`; expanded `except` in `run_pipeline.py` |
| 6 | Non-PDF files accepted silently | `pipeline/ingest.py` | No extension validation — `fitz.open` handles `.txt` without error | Added `_ALLOWED_EXTENSIONS = {".pdf"}` check before opening |
| 7 | Silent chunk failures (LLM errors swallowed) | `pipeline/generate.py` | Broad `except (json.JSONDecodeError, Exception): return []` hid rate limit errors | Raised specific exceptions; `generate_deck` logs per-chunk warnings |
| 8 | Phase 2 incompatibility — path-only `extract_text` | `pipeline/ingest.py` | FastAPI uploads arrive as bytes, not file paths | Added `str \| bytes` overload; bytes path uses `fitz.open(stream=..., filetype="pdf")` |

**End-to-end test result:** `Virtual_Env.pdf` → 13 cards generated, all 10 unit tests passing, all 3 error scenarios (missing file, wrong extension, bytes input) verified manually.

---

### [2026-04-10] — Phase 1 Complete: Full Pipeline Scaffolded, Tested, and End-to-End Verified

**WHAT changed:** Entire project — created from scratch.
Files added: `pipeline/ingest.py`, `pipeline/chunk.py`, `pipeline/generate.py`, `pipeline/output.py`, `run_pipeline.py`, `tests/test_pipeline.py`, `requirements.txt`, `.env.example`, `.gitignore`, `README.md`, plus `pipeline/__init__.py` and directory scaffolding for `data/`, `output/`.

**WHY it changed:** Initial build. Goal was a working, tested, end-to-end pipeline for Phase 1 of the Cuemath hiring challenge.

**HOW it was done:**

1. **pipeline/ingest.py** — Uses PyMuPDF (`fitz`) to extract embedded text from a PDF. Computes average characters per page; if below 100, raises a `ValueError` with a user-facing message explaining that handwritten/scanned PDFs are not yet supported (OCR deferred to a later phase). `FileNotFoundError` propagates naturally from `fitz.open`.

2. **pipeline/chunk.py** — Wraps LangChain's `RecursiveCharacterTextSplitter` (chunk size 1000 chars, overlap 150, separators ordered from paragraph → newline → sentence → word → character). Returns only non-empty stripped chunks. Parameters tuned so each chunk maps to 1–2 flashcards without losing cross-sentence context.

3. **pipeline/generate.py** — Defines the `Flashcard` Pydantic v2 model (8 fields: `question`, `answer`, `difficulty`, `tags`, `example`, `analogy`, `hint`, `common_mistake`). Last four are `str | None` — optional and nullable. Builds a `ChatPromptTemplate` with a detailed system prompt (active-recall principles, coverage rules, difficulty calibration, per-field instructions). Calls `ChatGroq` at temperature 0.3. Parses the LLM JSON response with a markdown code-fence stripper before `json.loads`. Falls back to an empty list on any parse failure rather than crashing the pipeline.

4. **pipeline/output.py** — `build_deck_json` wraps a list of `Flashcard` objects in a metadata envelope (`deck_title`, `source`, `generated_at` in UTC ISO-8601, `card_count`, `cards`). `save_deck` creates the output directory if needed, auto-generates filename from `deck_title` (spaces → underscores, slashes → dashes), and writes indented UTF-8 JSON.

5. **run_pipeline.py** — `argparse` CLI. Accepts positional `pdf` path, optional `--title` and `--out` (defaults to `./output`). Prints 4-step progress (`[1/4]` through `[4/4]`) with counts. Exits with code 1 on `ValueError` from ingest or if the LLM produces zero cards.

6. **tests/test_pipeline.py** — 8 unit tests covering `chunk_text` (long text splits, empty input, short text stays one chunk) and `output.py` (deck envelope structure, default title from filename, JSON round-trip, rich-field serialization including nullable fields, auto-filename generation). No LLM calls or real PDFs required.

**Side effects / Warnings:**
- `MODEL_NAME` env var defaults to `"openai/gpt-oss-120b"` but the runtime uses `ChatGroq`, so this default will fail unless a valid Groq model name is set in `.env` (e.g., `llama3-70b-8192`).
- LLM is re-instantiated per chunk (`_build_llm()` called inside `generate_cards_for_chunk`). This is correct but slightly wasteful; safe to refactor to a module-level singleton later.
- A broad `except (json.JSONDecodeError, Exception)` silently swallows LLM errors per chunk — useful for resilience but makes debugging failures harder without verbose logging.

---

**Bugs fixed during this session:**

| # | Bug | Location | Root Cause | Fix |
|---|-----|----------|------------|-----|
| 1 | `NameError: name '_MODEL' is not defined` | `pipeline/generate.py`, `_build_llm()` | Variable renamed from `_MODEL` to `MODEL_NAME` but the reference in `_build_llm` was not updated | Updated reference to `MODEL_NAME` |
| 2 | LangChain `KeyError` on `{` in system prompt | `pipeline/generate.py`, `_SYSTEM_PROMPT` | JSON schema example in the prompt used single braces `{}` which LangChain's `ChatPromptTemplate` interprets as template variables | Escaped all literal braces in the schema example with double braces `{{}}` |
| 3 | `ModuleNotFoundError: No module named 'langchain.text_splitter'` | `pipeline/chunk.py` | LangChain v1+ moved text splitters to a standalone package | Changed import to `from langchain_text_splitters import RecursiveCharacterTextSplitter`; added `langchain-text-splitters` to requirements |
| 4 | `ModuleNotFoundError: No module named 'langchain.prompts'` | `pipeline/generate.py` | LangChain v1+ moved core prompt classes | Changed import to `from langchain_core.prompts import ChatPromptTemplate` |

---

**End-to-end test result:** `Virtual_Env.pdf` → 13 cards generated, all 8 rich fields populated where applicable, deck saved to `output/Virtual_Env.json`.

---

## Dependencies

| Library | Version | Added | Reason |
|---------|---------|-------|--------|
| `pymupdf` | 1.24.5 | 2026-04-10 | PDF text extraction (`fitz`) |
| `langchain` | >=1.0 | 2026-04-10 | LangChain core (prompt templates, chain composition) |
| `langchain-groq` | >=0.3 | 2026-04-10 | Groq LLM integration via `ChatGroq` |
| `langchain-text-splitters` | >=0.3 | 2026-04-10 | `RecursiveCharacterTextSplitter` (moved out of `langchain` core in v1+) |
| `python-dotenv` | 1.0.1 | 2026-04-10 | Load `GROQ_API_KEY` and `MODEL_NAME` from `.env` |
| `pydantic` | 2.8.2 | 2026-04-10 | `Flashcard` model with validation and `model_dump()` serialization |
| `fastapi` | >=0.110 | 2026-04-10 | HTTP API framework (Phase 2) |
| `python-multipart` | >=0.0.9 | 2026-04-10 | Required by FastAPI for `UploadFile` / `multipart/form-data` parsing |
| `uvicorn` | >=0.29 | 2026-04-10 | ASGI server to run the FastAPI app |
| `httpx` | >=0.27 | 2026-04-10 | Async HTTP client used in tests via `TestClient` and `ASGITransport` |
| `tenacity` | >=8.2 | 2026-04-10 | Retry logic with exponential back-off for transient Groq API failures |

---

## Security Issues

| Issue | Severity | Date Found | Resolution |
|-------|----------|------------|------------|
| `GROQ_API_KEY` must not be committed | Medium | 2026-04-10 | `.env` listed in `.gitignore`; `.env.example` provided as template with no real values |
| Raw exception tracebacks could leak internal paths/logic to API clients | Low | 2026-04-10 | Global `@app.exception_handler(Exception)` catches all unhandled exceptions; logs full traceback server-side only; returns generic `{"detail": "An unexpected server error occurred."}` to client |

---

## Reversed Decisions

| Decision | Date Made | Date Reversed | Why Reversed |
|----------|-----------|---------------|--------------|
| `_build_llm()` called per-chunk (Phase 1) | 2026-04-10 | 2026-04-10 (Phase 2 Session 1) | Wasteful under concurrent load — `ChatGroq` rebuilt on every chunk. Replaced with module-level singleton `_get_llm()`. |
| Simple singleton `_get_llm()` without locking (Phase 2 Session 1) | 2026-04-10 | 2026-04-10 (Phase 2 Session 2) | Race condition: 10 worker threads could simultaneously see `_llm is None` and each attempt initialization. Replaced with double-checked locking pattern using `threading.Lock()`. |

---

## Current Status

**Last updated:** 2026-04-10

**State:** Phase 2 is complete and production-hardened.
- PDF ingestion with handwritten-PDF guard: working
- Text chunking: working
- LLM flashcard generation (Groq, via LangChain): working
- JSON deck output with metadata envelope: working
- CLI entry point (`run_pipeline.py`): working
- Near-duplicate deduplication (`pipeline/dedupe.py`, 0.85 SequenceMatcher threshold): working
- FastAPI POST /upload (bytes in, deck JSON out, nothing written to disk): working
- FastAPI GET /health (live semaphore slot count): working
- Bounded concurrency: 10 simultaneous LLM pipelines, 50 max in-flight, 30 s queue timeout: working
- Back-pressure gate: immediate 503 when pending >= 50: working
- Tenacity retry on transient Groq failures (3x, exponential back-off): working
- Thread-safe LLM singleton (double-checked locking): working
- Structured per-request logging with UUID prefix: working
- Global unhandled exception handler (traceback logged server-side, clean 500 to client): working
- Full OpenAPI docs at /docs: working
- Unit + integration tests: 21/21 passing (no real API key or PDF required)
- Stress test: 50 concurrent requests, 0 errors, peak concurrency exactly 10: passing

**Next steps (Phase 3 — not yet started):**
- `StreamingResponse` for large PDFs so cards appear as they are generated
- Persistent deck storage (database or object store) with a GET /deck/{id} endpoint
- OCR fallback for handwritten/scanned PDFs (vision LLM or Tesseract)
- Authentication / rate limiting per-user rather than global semaphore
- `grade`, `stream`, `weak_areas` personalization endpoints (Phase 6 per original plan)

**Deferred (not Phase 2):**
- OCR for handwritten/scanned PDFs → Phase 6 (vision LLM fallback)
- `grade`, `stream`, `weak_areas` personalization → Phase 6 (user profiling + personalized prompts)
