# LilyFlashCard

> Turn any PDF into a smart flashcard deck — powered by LLM, built for deep learning.

LilyFlashCard is not your average flashcard app. Instead of just showing you a question and answer, every card is enriched with a concrete **example**, a relatable **analogy**, a self-rescue **hint**, and the most common **mistake** students make — so you understand concepts, not just memorize them.

---

## What makes this different

| Standard flashcard app | LilyFlashCard |
|---|---|
| Question + Answer | Question + Answer + Example + Analogy + Hint + Common Mistake |
| Manual card creation | Upload a PDF → cards generated automatically |
| Same cards for everyone | Personalized by grade, stream, and weak areas *(Phase 6)* |
| Static review order | FSRS spaced repetition — reviews scheduled by science *(Phase 4)* |

---

## How it works

```
PDF upload → extract text → chunk → LLM (with retry) → deduplicate → JSON response
```

1. **Ingest** — PyMuPDF extracts embedded text. Handwritten/scanned PDFs are detected and rejected early with a clear message.
2. **Chunk** — LangChain splits text into ~1000-character overlapping windows, preserving context at boundaries.
3. **Generate** — A Groq-hosted LLM reads each chunk and outputs 1–5 rich flashcards. Transient API failures are retried up to 3× with exponential backoff.
4. **Deduplicate** — Near-identical questions (≥85% similarity) are collapsed; the richer card is kept.
5. **Return** — The full deck is returned as a JSON response. Nothing is written to disk.

---

## Sample output

```json
{
  "deck_title": "Python Virtual Environments",
  "source": "venv_notes.pdf",
  "generated_at": "2026-04-11T10:23:01.456789+00:00",
  "card_count": 13,
  "cards": [
    {
      "question": "What problem does a Python virtual environment solve?",
      "answer": "It isolates project dependencies so different projects can use different package versions without conflicting.",
      "difficulty": "easy",
      "tags": ["virtual-environment", "python", "dependency-management"],
      "example": "Project A needs requests==2.28, Project B needs requests==2.31 — both can coexist with separate venvs.",
      "analogy": "Like having separate toolboxes for each job — you only bring the tools that job needs.",
      "hint": "Think about what happens when two projects need different versions of the same package.",
      "common_mistake": "Installing packages globally and wondering why they disappear after activating a venv."
    }
  ]
}
```

---

## Setup

### Prerequisites
- Python 3.11+
- A [Groq API key](https://console.groq.com/) (free tier is sufficient)

### Install

```bash
git clone https://github.com/Sakshammp4/lily_flash_card.git
cd lily_flash_card
pip install -r requirements.txt
```

### Configure

```bash
cp .env.example .env
# Open .env and add your GROQ_API_KEY
```

You can also set `MODEL_NAME` in `.env` to use a different Groq model.

---

## Running the API server

```bash
uvicorn api.main:app --reload
```

- API base: `http://localhost:8000`
- Interactive docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`

Kill the server:
```bash
lsof -ti :8000 | xargs kill -9
```

### Upload a PDF

```bash
curl -X POST http://localhost:8000/upload \
  -F "file=@your_notes.pdf" \
  -F "title=My Deck"
```

---

## CLI (Phase 1 pipeline only)

```bash
python run_pipeline.py path/to/your.pdf --title "My Deck"
```

Output is saved to `./output/<title>.json`.

---

## API reference

| Endpoint | Method | Description |
|---|---|---|
| `/upload` | POST | Upload a PDF, returns generated flashcard deck as JSON |
| `/health` | GET | Server health + available pipeline slots |
| `/docs` | GET | Interactive Swagger UI (auto-generated) |

### POST /upload

**Form fields:**
- `file` *(required)* — PDF file (typed/digital only; scanned/handwritten rejected)
- `title` *(optional)* — Deck title. Defaults to filename without extension.

**Response codes:**
| Code | Meaning |
|---|---|
| 200 | Deck generated successfully |
| 400 | Non-PDF file, scanned/handwritten PDF, or corrupt bytes |
| 422 | Valid PDF but LLM produced zero cards |
| 500 | Server misconfiguration (e.g. missing `GROQ_API_KEY`) |
| 503 | Server at capacity (50 in-flight) or queue wait timed out (30s) |

---

## Reliability & concurrency

| Concern | Behaviour |
|---|---|
| Simultaneous uploads | Up to **10 pipelines** run in parallel; excess requests queue transparently |
| Queue overflow (burst traffic) | **503** when more than 50 requests are in-flight |
| Long queue wait | **503** after 30 s waiting for a pipeline slot |
| Transient Groq API error | **Retried 3×** with exponential backoff (2 s → 4 s → 10 s max) |
| All retries exhausted | Chunk skipped with WARNING log; rest of deck continues |
| Broken pipeline | Isolated to its thread; semaphore always released; pending counter always decremented |
| Unhandled server error | Full traceback logged server-side; clean `{"detail": "..."}` returned to client |

### What the backend logs look like

Every request gets a short UUID prefix so you can trace one request's full lifecycle:

```
2026-04-11 10:23:00 | INFO  | lilyflashcard.upload | [a1b2c3d4] Received upload: file='notes.pdf' pending=3/50
2026-04-11 10:23:00 | INFO  | lilyflashcard.upload | [a1b2c3d4] Chunked into 8 chunks
2026-04-11 10:23:00 | INFO  | lilyflashcard.upload | [a1b2c3d4] Waiting for pipeline slot (slots_free=7, timeout=30.0s)
2026-04-11 10:23:00 | INFO  | lilyflashcard.upload | [a1b2c3d4] Pipeline started (queued for 0.01s)
2026-04-11 10:23:05 | INFO  | lilyflashcard.upload | [a1b2c3d4] Pipeline done: 12 cards in 4.87s
2026-04-11 10:23:05 | INFO  | lilyflashcard.upload | [a1b2c3d4] 200 OK — 11 cards returned in 4.92s

# At capacity:
2026-04-11 10:23:06 | WARNING | lilyflashcard.upload | [e5f6g7h8] 503 Rejected — server at capacity (pending=50/50)

# Groq retry:
2026-04-11 10:23:07 | WARNING | lilyflashcard.generate | Retrying generate_cards_for_chunk in 2.0s (attempt 2/3) — RuntimeError: rate limited
```

---

## Project structure

```
lily_flash_card/
├── api/
│   ├── main.py         # FastAPI app, lifespan (semaphore, executor), /health
│   ├── logger.py       # Structured logging setup
│   ├── models.py       # Pydantic response models (FlashcardOut, DeckOut, HealthOut)
│   └── routes/
│       └── upload.py   # POST /upload — back-pressure, timeout, run_in_executor
├── pipeline/
│   ├── ingest.py       # PDF text extraction + handwritten detection
│   ├── chunk.py        # LangChain text splitting
│   ├── generate.py     # LLM prompt + Flashcard model + tenacity retry
│   ├── dedupe.py       # Near-duplicate card removal (difflib SequenceMatcher)
│   └── output.py       # JSON deck serialization
├── tests/
│   ├── test_pipeline.py  # 10 unit tests (no LLM or PDF needed)
│   ├── test_api.py       # 11 integration tests (all mocked)
│   └── stress_test.py    # Async concurrency stress test (50 req, semaphore verified)
├── run_pipeline.py     # CLI entry point (Phase 1)
├── requirements.txt
└── .env.example
```

---

## Running tests

```bash
# Unit + integration tests
python -m pytest tests/test_pipeline.py tests/test_api.py -v

# Concurrency stress test
python tests/stress_test.py
```

All tests run locally with no API calls or real PDFs needed.

---

## Roadmap

| Phase | Status |
|---|---|
| Phase 1 — PDF → JSON pipeline | ✅ Complete |
| Phase 2 — FastAPI backend | ✅ Complete |
| Phase 3 — Supabase auth + persistence | 🔜 Next |
| Phase 4 — FSRS spaced repetition | Planned |
| Phase 5 — Next.js frontend | Planned |
| Phase 6 — Personalization + Chat with PDF | Planned |

---

## Tech stack

| Component | Technology |
|---|---|
| PDF Ingestion | PyMuPDF |
| Chunking | LangChain |
| LLM | Groq API |
| Retry | tenacity |
| API | FastAPI |
| Concurrency | asyncio.Semaphore + ThreadPoolExecutor |
| Spaced Repetition | py-fsrs *(Phase 4)* |
| Database | Supabase *(Phase 3)* |
| Frontend | Next.js *(Phase 5)* |
