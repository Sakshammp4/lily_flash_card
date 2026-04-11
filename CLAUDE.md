# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Run all tests (no API key or real PDF needed)
python -m pytest tests/test_pipeline.py tests/test_api.py -v

# Run a single test
python -m pytest tests/test_api.py::test_upload_returns_deck_structure -v

# Concurrency stress test (50 concurrent requests, verifies semaphore ceiling)
python tests/stress_test.py

# Start API server
uvicorn api.main:app --reload --port 8000

# Kill server
lsof -ti :8000 | xargs kill -9

# Run CLI pipeline (Phase 1 only, writes JSON to ./output/)
python run_pipeline.py path/to/file.pdf --title "Deck Title"
```

All commands must be run from `flashcard-engine/` as the working directory.

## Environment

Copy `.env.example` to `.env` and set:
- `GROQ_API_KEY` — required for live LLM calls
- `MODEL_NAME` — optional, defaults to `openai/gpt-oss-120b` (set a valid Groq model, e.g. `llama3-70b-8192`)

## Architecture

Two separate entry points share the same `pipeline/` package:

**`run_pipeline.py`** — CLI. Calls `ingest → chunk → generate → output.save_deck` (writes JSON to disk).

**`api/`** — FastAPI server. Calls `ingest → chunk → generate → dedupe → output.build_deck_json` (returns JSON in response, never writes to disk). The API is the primary interface going forward.

### Request lifecycle (POST /upload)

```
HTTP request
  → back-pressure gate (app.state.pending >= MAX_PENDING → 503)
  → extract_text(bytes)          # ingest.py — PyMuPDF, raises ValueError for scanned PDFs
  → chunk_text(text)             # chunk.py — LangChain RecursiveCharacterTextSplitter
  → asyncio.timeout(30s)
      → async with Semaphore(10) # blocks here if 10 pipelines already running
          → run_in_executor(executor, generate_deck, chunks)  # runs in ThreadPoolExecutor
              → generate_cards_for_chunk(chunk)  # retried 3× on RuntimeError via tenacity
  → deduplicate(cards)           # dedupe.py — difflib.SequenceMatcher, threshold=0.85
  → build_deck_json(cards)       # output.py — wraps in metadata envelope
  → JSONResponse
```

### Concurrency model

The blocking LangChain/Groq calls run in a `ThreadPoolExecutor` (not in the async event loop). Three constants in `api/main.py` control back-pressure:
- `PIPELINE_CONCURRENCY = 10` — semaphore ceiling
- `MAX_PENDING = 50` — total in-flight cap (returns 503 immediately beyond this)
- `QUEUE_WAIT_TIMEOUT = 30.0` — seconds before a queued request gets 503

All three are stored on `app.state` in the lifespan context manager and read by the route handler via `request.app.state`.

### Key data model

`Flashcard` (Pydantic, defined in `pipeline/generate.py`) is the internal model. `FlashcardOut` / `DeckOut` (in `api/models.py`) are the external API response models. `build_deck_json` in `output.py` wraps a list of `Flashcard` objects into the envelope dict.

### LLM singleton

`pipeline/generate.py` holds a module-level `_llm: ChatGroq | None` protected by `_llm_lock = threading.Lock()` with double-checked locking. Never call `ChatGroq(...)` directly — always go through `_get_llm()`.

### Testing

`TestClient` must be used as a context manager (`with TestClient(app) as c`) so the FastAPI lifespan runs and `app.state.semaphore` / `app.state.executor` are initialised. Tests that need to simulate capacity or timeout override `app.state.pending`, `app.state.semaphore`, or `app.state.queue_wait_timeout` directly and restore them in `finally`.

The stress test (`tests/stress_test.py`) imports `lifespan` from `api.main` and uses `async with lifespan(app):` because `httpx.ASGITransport` does not trigger the lifespan automatically.

## Large file navigation

`code_map.py` (project root) prints the AST structure of any `.py` file — class names, function names, and exact line ranges — without loading the full content. Use it before reading any file over 200 lines so you can target only the function you need with `offset`/`limit`.

```bash
# Show full structure of a file
python code_map.py pipeline/generate.py

# Locate one specific function
python code_map.py pipeline/generate.py --function generate_deck
```

Example output:
```
pipeline/generate.py (245 lines, 12 comments)

  class Flashcard                          L:26 -  47  (22 lines)
  def _get_llm                             L:72 -  84  (13 lines)
  def generate_cards_for_chunk             L:87 - 130  (44 lines)
  def generate_deck                        L:133- 150  (18 lines)
```

Workflow: run `code_map.py` → identify the line range → `Read` with `offset`/`limit` to load only that function. Never `Read` an entire file over 300 lines unless you genuinely need every line.

`remove doc string script.py` (project root) — strips docstrings from `.py` files. Currently a stub (not yet implemented).

## Code Review Standards
After completing any implementation, review the code for:
- Functions longer than 30 lines (likely doing too much)
- Logic duplicated more than twice (extract to utility)
- Any `any` type usage in TypeScript (replace with real types)
- Components with more than 3 props that could be grouped into an object
- Missing error handling on async operations

Run /simplify before presenting code to the user.

// Before code review
const getUser = async (id: string) => {
const res = await fetch(`/api/users/${id}`);
const data = await res.json();
return data;
};

const getPost = async (id: string) => {
const res = await fetch(`/api/posts/${id}`);
const data = await res.json();
return data;
};

const fetchResource = async (path: string) => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
};

const getUser = (id: string) => fetchResource(`/api/users/${id}`);

const getPost = (id: string) => fetchResource(`/api/posts/${id}`);
