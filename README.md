<div align="center">

# 🌸 LilyFlashCard

### *Turn any PDF into a smart flashcard deck — powered by LLM, built for deep learning*

[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Groq](https://img.shields.io/badge/Groq-LLM-F55036?style=for-the-badge&logo=groq&logoColor=white)](https://groq.com)
[![Supabase](https://img.shields.io/badge/Supabase-Database-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org)

</div>

---

## 🤔 What Even Is This?

Most flashcard apps are boring. You make cards, you review cards, nothing changes, you forget stuff anyway.

LilyFlashCard works differently. You upload your notes as a PDF. The AI reads them and **makes the cards for you** — not just question and answer, but with a real example, an analogy that actually makes sense, a hint when you're stuck, and the most common mistake students make on that topic.

Then — and this is the part that actually matters — **it watches how you perform** and decides what to show you next. Cards you find easy? You won't see them for weeks. Cards you keep forgetting? They come back tomorrow. And when you mess up a card badly, it doesn't just reschedule it — it secretly brings it back as a "bonus card" in your next session, disguised in the queue, worth double points.

That's the whole idea. Less time reviewing stuff you already know. More time on the stuff that's actually slipping away.

---

## 🆚 Why Not Just Use Anki?

| Regular flashcard app | 🌸 LilyFlashCard |
|---|---|
| You make every card yourself | Upload PDF → cards appear automatically |
| Just question + answer | Question + Answer + Example + Analogy + Hint + Common Mistake |
| Same schedule for everyone | Schedule changes based on *your* actual performance |
| You study everything every day | You only study what your brain is about to forget |
| Forget a card? It's just... there again | Hard cards come back as bonus cards with 2× points |
| No feedback on how you're doing | Retention %, streak, weakest topics — all tracked |
| Same number of review cards always | More reinforcement when you're struggling, less when you're not |

---

## 🧠 How the Brain Science Part Works

> This is the part worth understanding. Everything else is just engineering on top of this.

### The FSRS Algorithm — What It Actually Does

The app uses a library called **FSRS** (Free Spaced Repetition Scheduler). Here's what it does, explained like a human:

Imagine your memory of a card as a leaky bucket. The water level is how well you remember it. Over time, the water leaks out — you forget. The rate of leaking depends on how well you knew it last time.

FSRS tracks two numbers per card:

- **Stability** — how long before the bucket empties (how long you'll remember it)
- **Difficulty** — how hard this card is for you specifically (not in general — for *you*)

Every time you rate a card, FSRS updates both numbers and calculates the next date to show it.

```
You rate "Easy"  →  stability goes UP a lot  →  see it in 3 weeks
You rate "Good"  →  stability goes UP a bit  →  see it in 4 days
You rate "Hard"  →  stability barely moves   →  see it tomorrow
You rate "Again" →  stability RESETS          →  see it in 1 day, difficulty increases
```

**That's all FSRS does.** One job: given your rating history, calculate the next due date.

Everything else — the bonus cards, the dynamic counts, the points — that's all custom logic built on top.

---

## 📅 The Full Journey — Session by Session

Let's walk through exactly what happens when a real student uses this app.

---

### 🆕 Student uploads their first PDF

```
Student uploads: "Chemical Reactions — Class 10 Notes.pdf"

The pipeline runs:
  1. Read the PDF text
  2. Split into chunks
  3. Send each chunk to the LLM
  4. LLM generates cards from each chunk
  5. Remove duplicate cards
  6. Save 8 cards to database

All 8 cards start with:
  reps = 0         (never reviewed)
  due_date = null  (not scheduled yet)
  stability = null
  difficulty = null
```

---

### 📚 Session 1 — First time ever studying

```
Queue builder checks:
  ✓ Due cards today   →  0  (none scheduled yet)
  ✓ New cards         →  8  (all of them, never seen)
  ✓ Hard bonus cards  →  0  (no history, nothing to pull from)

Queue = all 8 new cards
```

The student goes through each card and rates it. After the session:

```
Card A  →  "Easy"   →  FSRS sets due date: 15 days from now
Card B  →  "Good"   →  FSRS sets due date: 4 days from now
Card C  →  "Hard"   →  FSRS sets due date: 2 days from now
Card D  →  "Again"  →  FSRS sets due date: 1 day from now   ← struggled
Card E  →  "Good"   →  FSRS sets due date: 5 days from now
Card F  →  "Hard"   →  FSRS sets due date: 2 days from now   ← struggled
Card G  →  "Easy"   →  FSRS sets due date: 12 days from now
Card H  →  "Good"   →  FSRS sets due date: 4 days from now

Points earned:
  Again/Hard = 0 points   (struggling doesn't get rewarded)
  Good/Easy  = +10 points each
  Total this session: 50 points

Streak: Day 1 ✓
Current retention: not enough data yet → defaults to 75%
Hard card pool: [Card D, Card F]  (grade ≤ 2 = "hard")
```

---

### 📚 Session 2 — Next day

```
Queue builder checks:
  ✓ Due today:        Card D (1 day), Card C (overdue), Card F (overdue)
  ✓ New cards:        0  (all 8 already reviewed)
  ✓ Hard card pool:   [Card D, Card F]
  ✓ But D and F are already in the due queue
    → deduplication removes them from bonus pool
  ✓ Bonus cards:      0  (hard pool empty after removing already-due)

Queue = [Card D, Card C, Card F]   ← 3 cards, all due

Student rates again → FSRS recalculates due dates
If Card D gets "Good" this time → stability improves, due in 3 days
If Card F gets "Again" again → difficulty increases, due in 1 day again
```

---

### 📚 Session 3 — Three days later

```
Queue builder checks:
  ✓ Due today:        Card B (4d), Card H (4d), Card E (overdue)
  ✓ New cards:        0
  ✓ Hard card pool from Sessions 1+2:  [Card C, Card F]
    (Card D improved to "Good" in Session 2 → no longer hard)
  ✓ Retention so far: 62%
    → _bonus_count(62%) = 2 bonus cards

Queue = [Card B, Card H, Card E]      ← 3 due cards
      + [Card C, Card F]              ← 2 bonus cards (hard ones, injected at random positions)

Total = 5 cards

Card C and F show up with "BONUS CARD 🔥" badge
If student gets them right → +20 points each (2× because they struggled before)
```

---

### 📚 Session 4+ — As retention changes

```
Scenario A: Student is doing well
  Retention = 82%  →  bonus count = 1
  Only 1 hard card injected per session
  Student is acing it — no need to flood them with old mistakes

Scenario B: Student is struggling
  Retention = 35%  →  bonus count = 4
  4 hard cards injected per session
  Student needs more reinforcement — app gives more repetition automatically

The system self-adjusts. Student doesn't configure anything.
```

---

### 🗂️ What happens when a new PDF is uploaded later

```
Student uploads a second PDF → 10 more new cards

Session queue:
  ✓ Due cards from old deck: 2
  ✓ New cards from new PDF:  10  (capped at 10)
  ✓ Hard bonus cards:        2   (from recent sessions, retention=70%)

Total = 14 cards

Hard bonus cards are spliced in at random positions in the queue
so it doesn't feel like "okay now the review section starts"
```

---

## 🏗️ Who Does What — The Clean Separation

```
┌─────────────────────────────────────────────────────────────────┐
│  🔬 FSRS LIBRARY  (srs/scheduler.py)                           │
│                                                                 │
│  One job: calculate the next due date for a single card         │
│                                                                 │
│  Input:   card's history + today's rating (1=Again, 4=Easy)    │
│  Output:  new due date + updated stability + updated difficulty │
│                                                                 │
│  Does NOT know about: sessions, users, queues, points           │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  📋 QUEUE BUILDER  (srs/queue.py)                               │
│                                                                 │
│  One job: decide which cards go into today's session            │
│                                                                 │
│  Layer 1 — Due/overdue cards     (no cap, sorted oldest first)  │
│  Layer 2 — New cards             (max 10 per session)           │
│  Layer 3 — Hard bonus cards      (1–4, based on retention %)    │
│                                                                 │
│  Hard cards = grade ≤ 2 in any of the last 3 sessions          │
│  Deduplication = hard cards already in due queue are skipped   │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  🎯 DYNAMIC BONUS ENGINE  (srs/queue.py → _bonus_count)         │
│                                                                 │
│  Retention ≥ 80%  →  1 bonus card   (doing great, light touch) │
│  Retention 60–79% →  2 bonus cards  (solid, small reinforcement)│
│  Retention 40–59% →  3 bonus cards  (shaky, needs more review) │
│  Retention  < 40% →  4 bonus cards  (struggling, double down)  │
│                                                                 │
│  Student never sees this number. It just happens automatically. │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  💰 POINTS ENGINE  (api/routes/sessions.py)                     │
│                                                                 │
│  Again / Hard        →   0 points  (no reward for struggling)   │
│  Good  / Easy        →  10 points  (correct answer rewarded)    │
│  Bonus card correct  →  20 points  (2× for remembering old hard)│
│                                                                 │
│  Accumulated across sessions. Shown on dashboard.               │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  📊 RETENTION TRACKER  (db/sessions.py → get_deck_retention)    │
│                                                                 │
│  Formula: correct answers / total answers × 100                 │
│  Window:  last 30 days of reviews                               │
│  Default: 75% for brand-new users (neutral, not penalizing)     │
│                                                                 │
│  This number drives the bonus count above.                      │
│  It's also shown to the student on the dashboard.               │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔄 The Full Upload-to-Card Pipeline

```
PDF uploaded by student
        │
        ▼
┌───────────────────┐
│  classify_pdf()   │  ← Does this PDF have embedded text?
└───────────────────┘
        │
   ┌────┴────┐
   │         │
TEXT PDF   HANDWRITTEN PDF
   │         │
   ▼         ▼
PyMuPDF   Render pages → PNG
extract   Send to Groq Vision LLM (llama-4-scout)
text      LLM transcribes handwriting → text
   │         │   (max 5 pages, model limit)
   └────┬────┘
        │
        ▼
┌───────────────────┐
│   chunk_text()    │  ← Split into ~1000 char overlapping windows
└───────────────────┘
        │
        ▼
┌───────────────────┐
│  generate_deck()  │  ← Groq LLM reads each chunk
│                   │    generates 1-5 cards per chunk
│                   │    retries 3× on rate limit
└───────────────────┘
        │
        ▼
┌───────────────────┐
│  deduplicate()    │  ← Remove near-identical cards (≥85% similar)
└───────────────────┘
        │
        ▼
  Deck saved to Supabase
  Student redirected to deck page
```

---

## ⚙️ Setup

### Prerequisites

- Python 3.11+
- A [Groq API key](https://console.groq.com/) — free tier works fine

### Install

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

```bash
cp .env.example .env
# Add your GROQ_API_KEY to .env
```

You can also set `MODEL_NAME` in `.env` to override the default card generation model (`openai/gpt-oss-20b`).

## 🚀 Running the API

| URL | What it is |
|---|---|
| `http://localhost:8000` | API base |
| `http://localhost:8000/docs` | Interactive Swagger UI |
| `http://localhost:8000/health` | Health check + free pipeline slots |

```bash
# Kill the server
lsof -ti :8000 | xargs kill -9

# Upload a PDF
curl -X POST http://localhost:8000/upload \
  -F "file=@your_notes.pdf" \
  -F "title=My Deck"
```

---

## 🚂 Deploy on Railway

Railway auto-detects the `railway.toml` at the repo root — no extra configuration needed in the dashboard.

**Start command** (already set in `railway.toml`):
```
uvicorn api.main:app --host 0.0.0.0 --port $PORT
```
Railway injects `$PORT` automatically. Never hardcode a port.

**Required environment variables** — set these in Railway → *Variables*:

| Variable | Description |
|---|---|
| `GROQ_API_KEY` | Your Groq API key (card generation + OCR) |
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_SERVICE_KEY` | Supabase service role key (not the anon key) |
| `PINECONE_API_KEY` | Pinecone API key (RAG chat) |
| `PINECONE_INDEX` | Pinecone index name |
| `MODEL_NAME` | *(optional)* Override card generation model, default `openai/gpt-oss-20b` |

**Deploy steps:**
1. Push this repo to GitHub
2. In Railway: *New Project → Deploy from GitHub repo*
3. Select `flashcard-engine/` (or root if single repo)
4. Add all env vars above
5. Railway builds with Nixpacks and starts the API — done

Health check endpoint: `GET /health` — use this as the Railway health check URL.

---

## 🧪 Running Tests

```bash
# All unit + integration tests
python -m pytest tests/test_pipeline.py tests/test_api.py tests/test_srs.py tests/test_ocr.py -v

# Concurrency stress test
python tests/stress_test.py
```

No API calls or real PDFs needed — everything is mocked.

**Current test count: 50 tests, 0 failures.**

---

## 🌐 API Reference

### POST `/upload`

| Field | Required | Description |
|---|---|---|
| `file` | ✅ | PDF file — typed or handwritten (max 5 pages for handwritten) |
| `title` | ❌ | Deck title. If omitted, AI generates one from the content. |

| Code | Meaning |
|---|---|
| `200` | Deck generated successfully |
| `400` | Non-PDF file, corrupt bytes, or OCR returned empty |
| `422` | Valid PDF but LLM produced zero cards |
| `500` | Missing `GROQ_API_KEY` |
| `503` | Server busy (queue full) or pipeline timed out after 120s |

### GET `/sessions/start`

Builds the session queue for a deck. Returns ordered card list with `is_historical` flag on bonus cards.

### POST `/sessions/{id}/review`

Submit a rating (1–4) for a card. Returns `points_earned` and `next_due` date.

### POST `/sessions/{id}/end`

Close a session. Updates streak, total points, and retention stats.

---

## 🔒 Reliability & Concurrency

| Concern | What happens |
|---|---|
| Multiple uploads at once | Up to **10 pipelines** run in parallel, rest queue transparently |
| Queue overflow | **503** when more than 50 requests are in-flight |
| Queue wait too long | **503** after 30s waiting for a slot |
| Pipeline takes too long | **503** after 120s of LLM execution (separate from queue wait) |
| Groq rate limit (429) | **Auto-retried 3×** with exponential backoff |
| All retries exhausted | That chunk is skipped, rest of deck is returned |
| Server crash mid-pipeline | Semaphore always released in `finally` — no slot leak |

### What the logs look like

```
INFO  | [a1b2c3d4] Received upload: file='notes.pdf' pending=3/50
INFO  | [a1b2c3d4] OCR: rendered 4 page(s), total payload 1568.7 KB
INFO  | [a1b2c3d4] OCR complete — extracted 4320 characters
INFO  | [a1b2c3d4] LLM-generated title: 'Chemical Reactions'
INFO  | [a1b2c3d4] Chunked into 5 chunks
INFO  | [a1b2c3d4] Pipeline started (queued for 0.00s)
INFO  | [a1b2c3d4] Pipeline done: 12 cards in 8.3s
INFO  | [a1b2c3d4] 200 OK — 11 cards returned in 8.6s

INFO  | [b2c3d4e5] deck=abc123 retention=62.0% hard_pool=3
INFO  | [b2c3d4e5] Session xyz789 started — 7 cards (2 bonus)
```

---

## 📁 Project Structure

```
flashcard-engine/
│
├── api/
│   ├── main.py              # FastAPI app, lifespan, /health endpoint
│   ├── logger.py            # Structured logging
│   ├── models.py            # Pydantic response models
│   └── routes/
│       ├── upload.py        # POST /upload — back-pressure, dual timeout
│       ├── sessions.py      # Session start/review/end + bonus card logic
│       ├── stats.py         # Weekly report, retention, weakest topics
│       ├── decks.py         # Deck CRUD
│       ├── auth.py          # JWT auth
│       └── chat.py          # RAG chat with notes
│
├── pipeline/
│   ├── ingest.py            # PDF classifier → text or handwritten path
│   ├── ocr.py               # Groq vision OCR for handwritten PDFs
│   ├── chunk.py             # LangChain text splitting
│   ├── generate.py          # LLM card generation + retry
│   ├── dedupe.py            # Near-duplicate removal (difflib)
│   └── output.py            # JSON deck serialisation
│
├── srs/
│   ├── scheduler.py         # FSRS wrapper — apply_review(), due date calc
│   └── queue.py             # Session queue builder — due + new + bonus
│
├── db/
│   ├── sessions.py          # Session CRUD, retention calc, hard card query
│   ├── reviews.py           # Card FSRS state read/write
│   ├── stats.py             # Weekly report generation
│   ├── decks.py             # Deck persistence
│   └── client.py            # Supabase client singleton
│
└── tests/
    ├── test_pipeline.py     # 10 pipeline unit tests
    ├── test_api.py          # 12 API integration tests
    ├── test_srs.py          # 28 FSRS + queue + points tests
    ├── test_ocr.py          # 24 OCR classifier + vision tests
    └── stress_test.py       # 50-concurrent-request semaphore test
```

---

## 🗺️ Roadmap

| Phase | Feature | Status |
|---|---|---|
| Phase 1 | PDF → JSON pipeline | ✅ Complete |
| Phase 2 | FastAPI backend + concurrency | ✅ Complete |
| Phase 3 | Supabase auth + persistence | ✅ Complete |
| Phase 4 | FSRS spaced repetition | ✅ Complete |
| Phase 4b | Dynamic bonus cards by retention | ✅ Complete |
| Phase 4c | Handwritten PDF OCR via LLM vision | ✅ Complete |
| Phase 5 | Next.js frontend | ✅ Complete |
| Phase 6 | RAG chat with your own notes | ✅ Complete |
| Phase 7 | Personalization by grade/stream | 🔜 Next |

---

## 🧰 Tech Stack

| Layer | Technology | Why |
|---|---|---|
| PDF text extraction | PyMuPDF | Fast, no external binary dependencies |
| Handwritten OCR | Groq Vision (llama-4-scout) | Same API key, no Tesseract dependency |
| Text chunking | LangChain | Overlap-aware splitting, easy separator config |
| Card generation | Groq API (gpt-oss-20b) | Fast inference, generous free tier |
| Retry logic | tenacity | Declarative, handles rate limits cleanly |
| API server | FastAPI | Auto-docs, async, Pydantic validation |
| Concurrency | asyncio.Semaphore + ThreadPoolExecutor | Non-blocking queue, isolated threads |
| Spaced repetition | py-fsrs v6 | Science-backed, actively maintained |
| Database | Supabase (PostgreSQL) | Auth + storage in one, real-time ready |
| Frontend | Next.js 16 + React 19 | App Router, Turbopack dev server |
| Styling | Tailwind CSS v4 | Utility-first, no config file needed |

---

<div align="center">

**Built with 🌸 by Saksham**

*Not just a flashcard app. A memory engine.*

</div>
