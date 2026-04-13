<div align="center">

<br/>

# 🌸 LilyFlash

### *Drop your notes. Get a full deck. Actually remember what you study.*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-lily--flash--card.vercel.app-D4A017?style=for-the-badge&logo=vercel&logoColor=white)](https://lily-flash-card.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Groq](https://img.shields.io/badge/Groq-LLM-F55036?style=for-the-badge&logo=groq&logoColor=white)](https://groq.com)
[![Supabase](https://img.shields.io/badge/Supabase-Database-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)

<br/>

<img src="screenshots/landing.png" alt="LilyFlash Landing Page" width="100%" style="border-radius:12px; border: 2px solid #111;"/>

> **The landing page.** Clean brutalist design — no fluff, just a clear promise: upload a PDF, get a smart flashcard deck in seconds.

<br/>

</div>

---

## Which Problem & Why I Picked It

This is my submission for **Cuemath's hiring challenge — Problem 1: The Flashcard Engine.**

I picked this one for a few reasons. I've been building [ReelBrain](https://github.com/Sakshammp4) — a project that parses content (Instagram Reels) and extracts useful structured knowledge from it. When I read Problem 1, it was the same core problem: take raw content, extract what matters, make it actionable. I knew where the edges were.

Problem 1 is also backend-heavy — pipeline design, concurrency, LLM calls, scheduling logic. That's where I'm strongest. The other two problems were more frontend-heavy, and I knew I'd ship something more solid going backend-first.

There's a softer angle too: I genuinely like teaching. Building for students, thinking about how memory actually works, designing something that helps someone learn instead of just get through — that felt like the right kind of problem to spend a week on.

---

## What Is This?

Most students study the wrong way. They re-read notes, highlight text, and then sit down for an exam and blank out. That's not a motivation problem — it's a memory problem.

**LilyFlash fixes that.**

You upload any PDF — class notes, a textbook chapter, a study guide. The AI reads it, pulls out the key concepts, and builds a full flashcard deck automatically. Every card comes with an answer, a hint for when you're stuck, a real-world example, and the most common mistake students make on that topic.

Then, the app tracks how well you're doing. Cards you find easy? You won't see them for two weeks. Cards you keep forgetting? They come back tomorrow. And when you badly mess up a card, it secretly sneaks back into your next session as a bonus round worth double points.

That's it. Upload notes → study smart → actually remember things.

---

## User Journey

![User Journey Flow](./screenshots/USER%20JOURNEY%20FLOW.png)

---

## Product Screenshots

<br/>

### The Dashboard

<div align="center">
<img src="screenshots/dashboard.png" alt="LilyFlash Dashboard" width="90%" style="border-radius:12px; border: 2px solid #111; box-shadow: 6px 6px 0 #111;"/>
</div>

<br/>

Your command centre. At a glance you can see your **day streak** (how many consecutive days you've studied), **total points** earned, your **retention rate** (how well you're actually remembering things), and **cards reviewed this week**. Below that, weakest and strongest topics are surfaced automatically — no manual tracking needed.

---

### The Deck View

<div align="center">
<img src="screenshots/deck.png" alt="LilyFlash Deck View" width="90%" style="border-radius:12px; border: 2px solid #111; box-shadow: 6px 6px 0 #111;"/>
</div>

<br/>

Each deck shows all its flashcards listed by topic tags and difficulty level (**Easy / Medium / Hard**). Cards are colour-coded so you can immediately see what's overdue, what's new, and what you're strongest on. The **Chat With Your Notes** panel lives right here — ask anything about your deck content and the AI answers from your actual PDF.

---

### Studying Cards

<div align="center">
<img src="screenshots/cards.png" alt="LilyFlash Card Study View" width="90%" style="border-radius:12px; border: 2px solid #111; box-shadow: 6px 6px 0 #111;"/>
</div>

<br/>

This is where memory gets built. The card shows a question — you think about it, then reveal the answer. Below the answer you'll see a **Hint** (nudges you without giving it away) and an **Example** (makes it concrete). Then you rate yourself honestly:

| Button | What it means | What happens next |
|--------|--------------|-------------------|
| **Again** | I had no idea | Comes back in this session |
| **Hard** | I kind of knew it | Back in 1–2 days |
| **Good** | I knew it | Back in ~4 days |
| **Easy** | Too easy for me | Back in 1–2 weeks |

The FSRS algorithm uses your rating to compute exactly when this card should reappear. You earn **10 points** for a correct answer, **20 points** for nailing a bonus card.

---

### Chat With Your Notes

<div align="center">
<img src="screenshots/chat.png" alt="LilyFlash Chat With Notes" width="90%" style="border-radius:12px; border: 2px solid #111; box-shadow: 6px 6px 0 #111;"/>
</div>

<br/>

Every deck gets its own AI tutor — trained exclusively on the PDF you uploaded. Ask it to explain a concept in simpler terms, connect two ideas, or give you more examples. It only answers from your actual notes, so you stay grounded in the material. It's not a general chatbot; it's a tutor that has literally read your notes.

---

## How It Actually Works (Simple Version)

```
You upload a PDF
        ↓
AI extracts the text (handles handwritten notes via OCR too)
        ↓
Text is split into chunks — one topic per chunk
        ↓
For each chunk, the LLM generates flashcards with:
  • Question   • Answer   • Hint   • Example   • Common Mistake
        ↓
Cards are deduplicated (no near-identical questions)
        ↓
Cards are stored in your deck in Supabase
        ↓
── Study session ──
        ↓
You rate each card: Again / Hard / Good / Easy
        ↓
FSRS algorithm computes the next review date for each card
        ↓
Hard cards from last 3 sessions are secretly added as bonus rounds
        ↓
Your retention % adjusts how many bonus cards appear
        ↓
Streak + points updated when session ends
```

---

## Key Decisions & Tradeoffs

### 1. Five-field cards instead of simple Q&A

The common assumption is that flashcards are about memory — see a question, recall the answer, move on. That loop tests whether you *remember* something. It does not test whether you *understand* it.

I added Example, Analogy, and Common Mistake to every card. The example shows the concept in action. The analogy maps it to something already familiar. The common mistake shows exactly what not to do. The card stops asking "do you remember this?" and starts asking "do you understand this well enough to use it?"

This single change is what makes the app feel like a tutor, not just a quiz.

**Tradeoff:** Each card requires a more complex LLM prompt and more tokens. Worth it.

### 2. FSRS instead of SM-2

SM-2 (used by Anki) uses a fixed ease multiplier — a student who barely passed a card five times in a row gets the same next interval as one who aced it five times. SM-2 does not know the difference.

FSRS tracks Difficulty, Stability, and Retrievability per card per user. It schedules reviews right at the edge of forgetting — fewer reviews, better retention. For a product where the core promise is long-term retention, this is not a detail. It is the product.

One edge case: FSRS correctly schedules brand-new "Again" cards for 2 minutes later (stability near zero). Terrible UX. Fix: apply a 1-day minimum floor *after* FSRS computes the interval. All memory model math stays intact. Only the due date is clamped.

### 3. Bounded async concurrency

Each PDF upload triggers multiple Groq API calls. At scale, unconstrained concurrent calls would crash the server. Solution: `asyncio.Semaphore(10)` — exactly 10 pipelines run at any time. Requests queue inside the semaphore. A `MAX_PENDING = 50` guard rejects early when at capacity. Requests waiting more than 30 seconds get a 503 instead of hanging indefinitely. The blocking LangChain/Groq calls run in a `ThreadPoolExecutor` via `run_in_executor` so they never block the async event loop.

### 4. Lazy RAG embedding for chat

Most users upload a PDF, generate cards, and never open the chat. Embedding at upload time would mean paying for OpenAI API calls and Pinecone storage for every user — including the majority who never use chat. Instead: embeddings are built on the first chat request and cached in Pinecone permanently. Cold start is 2–3 seconds. Users who never chat pay nothing.

### 5. No mode toggle — personalization as silent infrastructure

I originally designed a Simple vs Advanced mode toggle. Midway through I dropped it. Personalization (injecting the user's profile into card generation) should be invisible infrastructure, not something you opt into. Better cards by default. Chat is a discrete extra feature. Simpler product, better experience.

### 6. Model choice: quality over rate limit headroom

The app uses `openai/gpt-oss-120b` via Groq — the highest-quality model available on the free tier. A large PDF (15+ pages) can produce 10–12 API calls in quick succession, which may hit Groq's free-tier TPM (tokens per minute) limit and cause a partial failure mid-generation.

I deliberately kept this model instead of switching to a smaller, higher-TPM alternative. The 5-field card format (Question + Answer + Example + Analogy + Common Mistake) requires the model to reason well about pedagogy — smaller models produce noticeably shallower cards. Card quality is the product; a rate limit is an infrastructure constraint.

**The real fix is a paid Groq tier** (or hosting the model), which removes the TPM ceiling entirely. For evaluation purposes: if a large PDF partially fails, it is an API quota issue, not a pipeline bug. The retry logic (Tenacity, 3 attempts, exponential backoff) handles transient errors, and the pipeline continues generating from the remaining chunks.

---

## Interesting Challenges

### Tests passed. Real database crashed.

I had 44 passing unit tests covering FSRS math, queue ordering, auth flows, and session logic — all green. When I ran against real Supabase, the app crashed immediately. Wrong column names, missing columns, type mismatches. The mocks returned whatever I configured, regardless of what column names the code actually used. Tests verified business logic but never validated the real schema.

Fix: null guards on all `maybe_single().execute()` calls — in supabase-py this returns `None` (not an empty response object) when no row exists, so `.data` throws an `AttributeError`. Applied the pattern `(result.data if result else None) or {}` across 6 files. Lesson: need at least one integration test that hits the real database.

### CORS middleware does not wrap exception handlers

My global exception handler returned a 500 `JSONResponse`, but the browser blocked it with a CORS error despite `CORSMiddleware` being configured. Starlette's `@app.exception_handler` bypasses the middleware stack entirely — responses go straight to the client.

Fix: manually attach `Access-Control-Allow-Origin` headers inside the exception handler, conditioned on the request origin.

### Retry logic that doesn't break the whole deck

If the Groq API returns a transient error on one chunk mid-pipeline, the old code silently returned an empty list. Hard-failing the whole deck for one bad chunk is equally wrong.

Fix: Tenacity retry decorator on each chunk call (3 attempts, exponential backoff 2s → 4s → 10s). After all retries exhausted, that chunk is skipped with a warning log and the pipeline continues. `RuntimeError` (transient) is retried. `ValueError` (bad LLM output) skips immediately — retry won't help. `EnvironmentError` (missing API key) fails fast with a 500.

---

## What I'd Add With More Time

- **Teacher deck sharing** — A teacher uploads a PDF after class, generates a deck, and shares a link with students. Students import and study. The dashboard becomes a view of class-wide performance. This is one step away from what's already built
- **Real integration tests** — A contract test that asserts every DB column the code writes exists in the actual Supabase schema
- **Mobile app** — Study sessions are inherently mobile. The web app is responsive but a native app would feel right
- **Streak notifications** — Push notification when a daily streak is at risk of breaking

---

## Security

- All API keys stored as environment variables, never committed to the repository
- Supabase Row Level Security (RLS) ensures users can only access their own data
- JWT-based authentication
- No PDF bytes are ever written to disk — processed in-memory and discarded after the response

---

## Setup

### Prerequisites

- Node.js 20+
- Python 3.11+
- [Groq API key](https://console.groq.com/) — free tier works
- [Supabase](https://supabase.com/) project — free tier works
- [Pinecone](https://www.pinecone.io/) index — for the RAG chat feature

---

### Backend (FastAPI)

```bash
# 1. Clone the repo
git clone https://github.com/Sakshammp4/lily_flash_card.git
cd lily_flash_card

# 2. Create a virtual environment and install deps
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 3. Set your environment variables
cp .env.example .env
# Fill in: GROQ_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY,
#          PINECONE_API_KEY, PINECONE_INDEX

# 4. Start the API
uvicorn api.main:app --reload --port 8000
```

API docs available at `http://localhost:8000/docs`

---

### Frontend (Next.js)

```bash
# From the same repo root
npm install

# Set the backend URL
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local

# Start the dev server
npm run dev
```

Open `http://localhost:3000`

---

### Deploy

| Service | What it hosts | Config file |
|---------|--------------|-------------|
| **Railway** | Python FastAPI backend | `railway.toml` |
| **Vercel** | Next.js frontend | `vercel.json` |

Set `NEXT_PUBLIC_API_URL` in Vercel to your Railway backend URL.

---

## Tech Stack

| Layer | Tech | Why |
|-------|------|-----|
| Frontend | Next.js 16 + Tailwind v4 | App Router, fast builds, great DX |
| Backend | FastAPI + Python 3.11 | Async, fast, great for AI pipelines |
| LLM | Groq (llama / openai models) | Fast inference, generous free tier |
| OCR | Groq Vision (llama-4-scout) | Handles handwritten PDF notes |
| Memory algorithm | FSRS v6 | State-of-the-art spaced repetition |
| Database | Supabase (Postgres) | Auth + storage in one place |
| Vector DB | Pinecone | RAG chat — answers from your PDF |
| Hosting | Vercel + Railway | Frontend + backend separately, both free tiers |

---

## Features

- **PDF → Flashcards in seconds** — upload any typed or handwritten PDF
- **FSRS scheduling** — scientifically proven spaced repetition, not just random review
- **Bonus rounds** — hard cards from last 3 sessions secretly reappear, worth 2× points
- **Dynamic retention tracking** — the worse your retention, the more reinforcement you get
- **Chat with your notes** — RAG-powered AI tutor trained only on your uploaded PDF
- **Streak + points system** — daily motivation without being annoying
- **Onboarding profile** — grade, stream, subjects, and weak areas for personalised generation
- **Handwritten OCR** — scanned or handwritten notes work too

---

## Built By

<div align="center">

**Saksham Gupta**

*Building AI products that actually help students learn*

<br/>

[![GitHub](https://img.shields.io/badge/GitHub-Sakshammp4-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Sakshammp4)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-sakshamgupta036-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/sakshamgupta036/)
[![YouTube](https://img.shields.io/badge/YouTube-SakshaM700X-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/@SakshaM700X/videos)

<br/>

---

*Not just a flashcard app. A memory engine.*

</div>
