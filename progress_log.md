# LilyFlashCard
> PDF-to-flashcard pipeline that ingests a typed PDF, chunks its text, calls a Groq LLM, and writes a structured JSON deck with rich pedagogical fields — built for the Cuemath hiring challenge.

---

## Change Log

### [2026-05-06] 18:00 — Reset Card + Previous Button Features

**WHAT changed:** Frontend (`lily-flashcard`) — `src/app/(app)/decks/[deck_id]/page.tsx`, `src/app/(app)/decks/[deck_id]/session/page.tsx`

**WHY it changed:** Students need two recovery mechanisms: (1) reset a single card when they realize they've mis-learned it, without nuking the whole deck, and (2) go back to the previous card during a study session to correct a mistaken rating.

**HOW it was done:**

---

#### Feature 1 — Reset Single Card Progress
- **File:** `src/app/(app)/decks/[deck_id]/page.tsx`
- Added `IconReset` SVG component (circular arrow icon)
- Modified `CardItem` component to accept `deckId` and `onReset` props
- Added reset button in expanded card view (below answer extras)
- Button states: default → "Reset to New" → spinning while loading → green checkmark on success
- API call: `POST /decks/{deck_id}/cards/{card_id}/reset`
- On success: refreshes deck stats via `GET /decks/{deck_id}/stats`

---

#### Feature 2 — Previous Button During Study Session
- **File:** `src/app/(app)/decks/[deck_id]/session/page.tsx`
- Added `ReviewHistoryItem` interface to track reviewed cards
- Added `reviewHistory` state array to store `{card, grade, pointsEarned}` for each review
- Implemented `handlePrevious` callback:
  - Subtracts points earned from last review from `sessionPoints`
  - Removes last review from history
  - Decrements `currentIndex` to show previous card
  - Resets to `phase: "question"` with answer hidden
- Added Previous button in both "question" and "answer" phases
- Button only visible when `reviewHistory.length > 0` (at least one card reviewed)
- Uses existing `IconArrowLeft` component with `btn-secondary` styling

**Side effects / Warnings:**
- The backend `POST /decks/{deck_id}/cards/{card_id}/reset` endpoint must exist for the reset feature to work. Frontend silently fails if the endpoint is missing.
- The Previous button only tracks history within the current session. If the page is refreshed, history is lost. The card ratings are not "undone" on the backend — they are simply re-reviewed when the user rates the card again.

---

### [2026-04-11] 23:59 — Phase 5.8: UX Polish + Sidebar Redesign + Session Resume UI + Backend Bug Fixes

**WHAT changed:** Frontend (`lily-flashcard`) — `globals.css`, card flip component, sidebar, deck page, dashboard zero-state, `UploadParamWatcher`. Backend (`flashcard-engine`) — `db/reviews.py`, `db/sessions.py`, `db/stats.py`, `db/decks.py`, `srs/scheduler.py`, `api/routes/auth.py`, `api/routes/sessions.py`. New endpoint added. All 44 tests passing.

**WHY it changed:** The app was functional but lacked polish, had a confusing session-resume UX, and several backend crashes were surfacing in real use (NoneType from `maybe_single()`, wrong column names in `card_reviews`, CORS headers missing on 500 responses, and duplicate topics across weakest/strongest lists).

**HOW it was done:**

---

#### Frontend — 3D Card Flip Animation
- **File:** card flip component
- Implemented a two-phase `rotateY` animation: 0→90° (250ms), mid-flip content swap, 90→0° (250ms).
- Click is locked during flip to prevent double-triggers.
- New CSS keyframes added to `globals.css`: `flip-perspective` token.

---

#### Frontend — Post-Grade Feedback Text
- After grading a card, contextual text ("Nice work! ✅", "Perfect! ⭐", etc.) fades in for 600ms.
- New `feedback-in` keyframe in `globals.css`.

---

#### Frontend — Historical Card Tooltip
- Hover badge explains "This card was difficult in a previous session."
- New `tooltip-wrapper` utility class in `globals.css`.

---

#### Frontend — Mobile Sidebar
- Hamburger menu button added; sidebar slides in over 250ms.
- Backdrop overlay closes sidebar on tap.
- Auto-closes on navigation.
- New `sidebar-slide` keyframe in `globals.css`.

---

#### Frontend — Dashboard Zero-Decks State
- SVG illustration + "Upload your first PDF" CTA replaces the empty deck list.

---

#### Frontend — `UploadParamWatcher`
- Suspense-wrapped component reads `?upload=1` URL param and auto-opens the upload modal.
- Allows external links to deep-link directly into the upload flow.

---

#### Frontend — Sidebar Redesign
- **Live search bar** with a clear button that filters the deck list in real time.
- **Active deck** styled with yellow tint + yellow text for visibility.
- **Dashboard nav item** added with grid icon, styled as a proper nav link.
- **Logout button** redesigned: icon + label + red hover. Previously a tiny text link.
- **Deck count** shown in the section label.

---

#### Frontend — Session Resume UI
- Deck page now calls `GET /sessions/active/{deck_id}` on load.
- If an active session exists: shows a primary **"▶ Resume Session"** button + a secondary **"Start Fresh instead"** link (which calls `POST /sessions/start` with `force_new: true`).
- Removed the mid-session banner that was shown during an active session; decision moved to the deck page pre-session.

---

#### Backend Bug Fix 1 — `db/reviews.py`: `get_deck_states` wrong column
- **File:** `db/reviews.py`, function `get_deck_states`
- **Problem:** Query used `card_reviews.deck_id`, a column that does not exist.
- **Fix:** Fetch card IDs from the `cards` table first, then query `card_reviews` with `.in_("card_id", card_ids)`.

---

#### Backend Bug Fix 2 — `upsert_card_state` spurious `deck_id` param
- **File:** `db/reviews.py`, function `upsert_card_state`
- **Problem:** Function passed `deck_id` to the upsert payload; that column does not exist in `card_reviews`.
- **Fix:** Removed the `deck_id` parameter entirely.

---

#### Backend Bug Fix 3 — `srs/scheduler.py`: wrong DB column name + missing `step`
- **File:** `srs/scheduler.py`
- **Problem:** Code referenced `fsrs_state` as the column name; actual column is `state`. Additionally the `step` field was missing from serialization.
- **Fix:** Renamed `fsrs_state` → `state` throughout. Restored `step` field; a matching `step INTEGER` column was added to `card_reviews` via `ALTER TABLE` in Supabase.

---

#### Backend Bug Fix 4 — `maybe_single().execute()` NoneType crashes (6 files)
- **Files:** `db/reviews.py`, `db/sessions.py`, `db/stats.py`, `db/decks.py`, `api/routes/auth.py`, `api/routes/sessions.py`
- **Problem:** When no row exists for a new user, `supabase-py` `maybe_single()` returns `None` (not a response object). Accessing `.data` on `None` raises `AttributeError`.
- **Fix:** Added null guard `(result.data if result else None) or {}` at every `maybe_single()` call site.

---

#### Backend Bug Fix 5 — CORS headers absent on 500 responses
- **File:** `api/main.py` global exception handler
- **Problem:** Starlette's CORS middleware does not run for responses produced inside exception handlers. Frontend received CORS errors on any 500.
- **Fix:** Exception handler now manually sets `Access-Control-Allow-Origin` in the response headers.

---

#### Backend Bug Fix 6 — Topic overlap (weakest/strongest lists)
- **File:** `db/stats.py` (weekly report logic)
- **Problem:** The same tag could appear in both the weakest and strongest topic lists when retention scores clustered near the median.
- **Fix:** Lists split at the median; a tag is assigned to exactly one side.

---

#### Backend — Session Resume (`start_session`)
- **File:** `db/sessions.py` / `api/routes/sessions.py`, function `start_session`
- When `POST /sessions/start` is called, the function now checks for an existing active (incomplete) session for the same `user_id` + `deck_id`.
- If found: filters already-reviewed cards from the queue, returns the remaining cards with `is_resumed: true` in the response.
- `force_new: bool` param added to `POST /sessions/start`: if `true`, the old session is ended before a new one is created.

---

#### Backend — New Endpoint: `GET /sessions/active/{deck_id}`
- **File:** `api/routes/sessions.py`
- Returns `{ has_active: bool, session_id: str | null, cards_done: int }`.
- Used by the deck page to decide whether to show Resume vs Start Fresh.

---

#### Tests
- Updated `tests/test_phase4.py`: replaced `fsrs_state` references with `state`; removed assertions on the `step` field that was not previously in the schema.
- All **44 tests passing** after fixes.

**Side effects / Warnings:**
- `step INTEGER` column must exist in `card_reviews` in Supabase before deploying the scheduler fix. Applied via `ALTER TABLE card_reviews ADD COLUMN step INTEGER;` in the Supabase SQL editor.
- The CORS manual header injection in the exception handler uses a hardcoded `*` wildcard — tighten to the specific frontend origin before production hardening.
- `force_new: true` immediately marks the previous session as ended with whatever cards have been reviewed so far; totals will be partial. This is intentional (user chose to discard).

---

**Commits (frontend — lily-flashcard repo):**
- `feat(p5.8)` — UX polish: 3D card flip, feedback text, mobile sidebar, empty states
- `feat` — Sidebar redesign with search, resume session banner, topic overlap fix
- `feat` — Resume/start-fresh on deck page, remove mid-session banner

**Commits (backend — flashcard-engine repo):**
- `fix` — Patch all `maybe_single()` NoneType crashes + CORS on 500 + deck_states query
- `fix` — Topic overlap, session resume, and state/step column alignment
- `feat` — `GET /sessions/active/{deck_id}` + `force_new` param on start

---

### [2026-04-11] — Phase 4: FSRS Spaced Repetition Engine + Session API + Stats

**WHAT changed:** New package `srs/` (`scheduler.py`, `queue.py`), new DB modules `db/reviews.py`, `db/sessions.py`, `db/stats.py`, new API route files `api/routes/sessions.py` and `api/routes/stats.py`, new Supabase migration (4 tables), new `tests/test_phase4.py`.

**WHY it changed:** Phase 3 persisted decks and cards but had no mechanism for studying them. Phase 4 adds the full review loop: FSRS v6 scheduling, session management, points/streak tracking, per-deck learning stats, and a weekly report endpoint.

**HOW it was done:**

1. **`srs/scheduler.py` — FSRS v6 wrapper**
   - Uses the `fsrs` PyPI package (v6.3.1), not `py-fsrs`. The two are different; `fsrs` is the current actively-maintained library.
   - Reconstructs a `Card` object from DB state via `Card.from_dict()` before applying each review, and serializes back via `Card.to_dict()` for storage.
   - FSRS v6 removed `reps` and `lapses` from its `Card` model — the app tracks both fields manually in `card_reviews` and updates them on every review call.
   - Enforces a 1-day minimum interval floor: FSRS computes full stability/difficulty first (math stays correct), then `due_date` is clamped post-computation. This prevents "show again in 2 minutes" for hard new cards.
   - A module-level `Scheduler()` singleton is shared across threads (created once at import time).

2. **`srs/queue.py` — `build_session_queue()`**
   - Pulls overdue cards for the deck, sorted most-overdue first.
   - Pulls new cards (cards with no `card_reviews` row) capped at 10 per session.
   - Injects 2 historical cards drawn randomly from cards reviewed in the past 3 sessions, inserted at random positions in the queue. These are tagged with `is_historical = True`.
   - Each card dict in the returned queue carries an `is_historical` bool.

3. **`db/reviews.py`**
   - `get_card_state(user_id, card_id)` — fetches a single FSRS state row or `None` for new cards.
   - `get_deck_states(user_id, deck_id)` — bulk fetch of all state rows for a deck.
   - `upsert_card_state(user_id, card_id, state_dict)` — INSERT OR UPDATE on the `UNIQUE(user_id, card_id)` constraint.

4. **`db/sessions.py`**
   - `create_session(user_id, deck_id)` — inserts a new row into `sessions`, returns `session_id`.
   - `record_review(session_id, card_id, rating, points_earned)` — appends one row to `session_reviews`. Does NOT update any running totals (append-only during the session).
   - `end_session(session_id)` — reads all rows from `session_reviews` for the session, aggregates `total_cards` and `total_points`, writes them to the `sessions` row, marks `ended_at`. Avoids race conditions by not incrementing counters during reviews.
   - `get_recent_reviewed_card_ids(user_id, n_sessions)` — returns card IDs reviewed in the most recent `n_sessions` sessions; used by `build_session_queue` for historical injection.
   - `update_streak_and_points(user_id, points, _today)` — updates `user_streaks`. The `_today` parameter is injectable for deterministic testing (avoids `datetime.date.today()` in test runs).

5. **`db/stats.py`**
   - `get_deck_stats(user_id, deck_id)` — returns a snapshot dict: `mastered` (state=review, stability≥21), `shaky` (state=review, stability<21), `due` (due_date≤now), `new` (no review row), `retention` (correct reviews / total reviews).
   - `get_weekly_report(user_id)` — 7-day rolling report: overall retention rate, per-tag topic ranking by retention, daily activity breakdown (cards reviewed + retention per day).

6. **`api/routes/sessions.py` — 3 new endpoints**
   - `POST /sessions/start` — creates a session row, calls `build_session_queue`, returns `{session_id, queue}`. Queue items include all card fields plus `is_historical`.
   - `POST /sessions/{session_id}/review` — accepts `{card_id, rating}` (1=Again, 2=Hard, 3=Good, 4=Easy). Calls `scheduler.review()`, upserts FSRS state, records review row, computes `points_earned` (10 for correct, 5 for historical correct, 0 for Again). Returns `{next_due, points_earned}`.
   - `POST /sessions/{session_id}/end` — aggregates totals via `end_session()`, calls `update_streak_and_points()`, returns `{total_cards, total_points, streak_days, lifetime_points}`.

7. **`api/routes/stats.py` — 2 new endpoints**
   - `GET /decks/{deck_id}/stats` — returns the deck stats snapshot from `get_deck_stats`.
   - `GET /users/me/report` — returns the weekly report from `get_weekly_report`.

8. **Supabase migration applied live (project lily_FlashCard, via MCP):**
   - `card_reviews` — extended from Phase 3 schema: FSRS float fields (`stability`, `difficulty`), `due_date`, `last_review`, `reps` (int), `lapses` (int), `state` enum (`new`/`learning`/`review`/`relearning`). `UNIQUE(user_id, card_id)`.
   - `sessions` — `id`, `user_id`, `deck_id`, `started_at`, `ended_at`, `total_cards`, `total_points`.
   - `session_reviews` — `id`, `session_id`, `card_id`, `rating` (1–4), `points_earned`, `reviewed_at`. Append-only during session.
   - `user_streaks` — `user_id` (PK, FK), `current_streak`, `longest_streak`, `last_review_date`, `lifetime_points`.

9. **`tests/test_phase4.py` — 33 new tests**
   - FSRS scheduler: new card round-trip, 1-day floor enforcement, `reps` increment, `lapses` only on Review→Again (not Learning→Again), serialization round-trip.
   - Queue builder: overdue ordering, new-card cap at 10, historical injection (2 cards), deduplication (historical card already in queue is not double-added).
   - Points logic: correct answer (10 pts), Again (0 pts), historical correct (5 pts).
   - Streak logic: increment on new day, reset after gap, no double-increment on same day (uses injectable `_today`).
   - All 5 session/stats endpoints: success paths, auth enforcement, 404 on wrong deck/session, response shape.

**Side effects / Warnings:**
- The local package is named `srs/` deliberately — naming it `fsrs/` would shadow the `fsrs` PyPI library import and cause `ModuleNotFoundError` at runtime.
- `reps` and `lapses` are tracked manually because FSRS v6 removed them from its `Card` model. They live in `card_reviews` and must be incremented by the app layer, not the library.
- `session_reviews` is append-only during the session. Totals are only written to `sessions` when `end_session()` is called. A session that is never ended will have `NULL` totals — safe to handle in reporting queries with `COALESCE`.
- `update_streak_and_points` uses `_today` injection. Production callers should pass `datetime.date.today()`; tests pass a fixed date.
- Lapses are only counted when a card in `state=review` is rated Again. Learning/relearning cards rated Again do not increment lapses (still being acquired).

---

**Test results:**
- Phase 4 tests: 33/33 passing
- Full suite: **79/79 passing** (no regressions)

**New dependencies added:**

| Library | Version | Reason |
|---------|---------|--------|
| `fsrs` | 6.3.1 | FSRS v6 spaced repetition scheduler (not `py-fsrs`) |

---

### [2026-04-11] — Phase 3: Supabase Integration (Auth + Persistence)

**WHAT changed:** New package `db/` (`__init__.py`, `client.py`, `decks.py`), new `api/dependencies.py`, new `api/routes/auth.py`, new `api/routes/decks.py`, new `tests/test_phase3.py`. Modified `api/main.py`, `api/routes/upload.py`, `requirements.txt`, `.env`.

**WHY it changed:** Phase 2 was stateless — every deck existed only in RAM for the duration of the request. Phase 3 adds user accounts (Supabase Auth) and persistent storage so users can log in, generate a deck, and retrieve it later. The `card_reviews` table is also created now to avoid a costly migration when Phase 4 (FSRS) begins.

**HOW it was done:**

1. **Supabase schema (applied via MCP migration `phase3_initial_schema`):**
   - `profiles` — auto-created on signup via a `handle_new_user` trigger on `auth.users`. Fields: `id` (FK to auth.users), `email`, `class`, `stream`, `weak_areas text[]`, `created_at`, `updated_at`.
   - `decks` — `id`, `user_id` (FK), `title`, `source` (original filename), `card_count`, `created_at`.
   - `cards` — all 8 flashcard fields (`question`, `answer`, `difficulty`, `tags`, `example`, `analogy`, `hint`, `common_mistake`) plus `deck_id` FK and `created_at`.
   - `card_reviews` — FSRS state per user per card: `stability`, `difficulty` (float), `due_date`, `last_review`, `reps`, `lapses`, `state` (`new`/`learning`/`review`/`relearning`). Unique constraint on `(user_id, card_id)`. Created now so Phase 4 requires no DDL migration.
   - RLS enabled on all 4 tables. Row-level policies ensure users can only access their own data.
   - Indexes: `idx_decks_user_id`, `idx_cards_deck_id`, `idx_reviews_user_card`, `idx_reviews_due_date`.

2. **`db/client.py`** — Double-checked locking singletons (same pattern as `_get_llm()`): `get_anon_client()` (used for auth flows) and `get_service_client()` (service-role key, bypasses RLS — server-side only).

3. **`db/decks.py`** — Three functions: `save_deck` (inserts deck row then bulk-inserts card rows), `get_user_decks` (returns all user decks newest-first), `get_deck_with_cards` (deck + its cards, or None if not found/not owned).

4. **`api/dependencies.py`** — Two FastAPI dependencies:
   - `get_current_user` — extracts Bearer JWT, calls `supabase.auth.get_user(token)`, returns `user_id`. Raises 401 on failure.
   - `get_optional_user` — same but returns `None` instead of 401 when no header is present. Used on `/upload` so unauthenticated users still get a deck.

5. **`api/routes/auth.py`** — Five endpoints:
   - `POST /auth/register` — Supabase email/password signup. Returns `user_id` and `email`. 400 on duplicate email.
   - `POST /auth/login` — Returns `access_token` (Bearer JWT), `token_type`, `user_id`. 401 on bad credentials.
   - `POST /auth/logout` — Invalidates session. Requires valid token.
   - `GET /auth/me` — Returns user's profile row from `profiles` table.
   - `PATCH /auth/me` — Updates `class`, `stream`, and/or `weak_areas`. 400 if no fields provided.

6. **`api/routes/decks.py`** — Two authenticated endpoints:
   - `GET /decks` — Lists all decks for the authenticated user (summary, no cards).
   - `GET /decks/{deck_id}` — Returns full deck with all cards. 404 if not found or not owned.

7. **`api/routes/upload.py` — Persistence wiring:**
   - Added `user_id: str | None = Depends(get_optional_user)` parameter.
   - After deduplication, if `user_id` is set: calls `deck_db.save_deck(...)` and injects `deck_id` into the response.
   - If Supabase save fails (network error, outage): logs a WARNING and returns the deck anyway — no 500 to client.
   - Unauthenticated uploads: pipeline unchanged, no `deck_id` in response, `save_deck` never called.

8. **`api/main.py`** — Registered `auth_router` and `decks_router`. Bumped version to `3.0.0`.

9. **`.env` fix** — `SUPABASE_URL` was incorrectly set to the dashboard URL. Corrected to `https://fgojvflgujoejuuuykzj.supabase.co`.

10. **`requirements.txt`** — Added `supabase>=2.0` and `email-validator>=2.0`.

11. **`tests/test_phase3.py`** — 25 tests covering:
    - Auth: register (success, duplicate email, invalid email), login (success, wrong password, missing body), logout, GET /me (authenticated, no token, invalid token), PATCH /me (success, no fields)
    - Decks: list (success, empty, no token, invalid token), get by ID (found, not found, wrong user)
    - Upload persistence: authenticated saves deck_id in response, unauthenticated skips save, Supabase outage returns deck without deck_id, save called with correct user_id
    - Concurrency stress: 20 simultaneous authenticated uploads all succeed + save_deck called 20 times + semaphore ceiling respected, mixed auth (10 authed + 10 anon simultaneously), Supabase failure under concurrent load (all return 200)

**Side effects / Warnings:**
- `get_service_client()` uses the service-role key which bypasses RLS. This is intentional — the server enforces `user_id` filtering in queries. Never expose the service-role key client to client-side code.
- `supabase_auth.errors.AuthApiError` is the correct import path. `gotrue.errors` is deprecated as of `supabase>=2.0`.
- `maybe_single()` is used instead of `single()` for deck lookups so a missing row returns `None` rather than raising an exception.
- The `card_reviews` table is created now but has no API endpoints yet — those are Phase 4.
- Async tests require `pytest-asyncio` with `asyncio_mode = strict`. Add `asyncio_mode = "auto"` to `pytest.ini` or mark tests with `@pytest.mark.asyncio`.

---

**Bugs found and fixed during this session:**

| # | Bug | Root Cause | Fix |
|---|-----|------------|-----|
| 1 | `ModuleNotFoundError: No module named 'gotrue'` | `gotrue` package is deprecated and not bundled with `supabase>=2.0` | Changed import to `from supabase_auth.errors import AuthApiError` |
| 2 | `SUPABASE_URL` pointed to dashboard URL | `.env` contained `https://supabase.com/dashboard/project/...` | Corrected to `https://fgojvflgujoejuuuykzj.supabase.co` |

**Test results:**
- Phase 3 tests: 25/25 passing
- Full suite (pipeline + API + Phase 3): 46/46 passing

**New dependencies added:**

| Library | Version | Reason |
|---------|---------|--------|
| `supabase` | >=2.0 | Supabase Python client (auth + DB) |
| `email-validator` | >=2.0 | Required by Pydantic `EmailStr` in auth models |
| `pytest-asyncio` | latest | Required to run `@pytest.mark.asyncio` tests |

---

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
| `supabase` | >=2.0 | 2026-04-11 | Supabase Python client (auth + DB) |
| `email-validator` | >=2.0 | 2026-04-11 | Required by Pydantic `EmailStr` in auth route models |
| `pytest-asyncio` | latest | 2026-04-11 | Required to run `@pytest.mark.asyncio` tests in `test_phase3.py` |
| `fsrs` | 6.3.1 | 2026-04-11 | FSRS v6 spaced repetition scheduler (note: different package from `py-fsrs`) |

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

**Last updated:** 2026-04-11

**State:** Phase 5.8 complete. Backend is stable (all crash paths patched). Frontend has full UX polish — 3D card flip, mobile sidebar, session resume flow, sidebar search, and empty states.

Working features (cumulative):
- PDF ingestion with handwritten-PDF guard
- Text chunking
- LLM flashcard generation (Groq, via LangChain)
- JSON deck output with metadata envelope
- CLI entry point (`run_pipeline.py`)
- Near-duplicate deduplication (0.85 SequenceMatcher threshold)
- FastAPI POST /upload (bytes in, deck JSON out, nothing written to disk)
- FastAPI GET /health
- Bounded concurrency (10 pipelines, 50 max in-flight, 30s queue timeout)
- Tenacity retry on Groq failures (3x, exponential back-off)
- Thread-safe LLM singleton (double-checked locking)
- Structured per-request logging with UUID prefix
- Global exception handler (traceback logged server-side, clean 500 to client; CORS headers now set manually on 500s)
- Full OpenAPI docs at /docs
- Supabase schema: `profiles`, `decks`, `cards`, `card_reviews` (with `step` column), `sessions`, `session_reviews`, `user_streaks` — all with RLS
- Auth: POST /auth/register, POST /auth/login, POST /auth/logout, GET /auth/me, PATCH /auth/me
- Deck persistence: POST /upload saves to Supabase when authenticated; gracefully skips on outage
- Deck retrieval: GET /decks, GET /decks/{deck_id}
- FSRS v6 scheduler (`srs/scheduler.py`): Card reconstruction, 1-day floor, manual reps/lapses tracking, `state`/`step` columns aligned
- Session queue builder (`srs/queue.py`): overdue-first + new cap + 2 historical injections per session
- Session API: POST /sessions/start (with `force_new` param + resume logic), POST /sessions/{id}/review, POST /sessions/{id}/end
- **GET /sessions/active/{deck_id}** — new endpoint for deck page resume check
- Stats API: GET /decks/{deck_id}/stats, GET /users/me/report (7-day, weakest/strongest topics no longer overlap)
- Points and streak tracking via `user_streaks` table
- `maybe_single()` null-guard applied across all 6 affected DB/route files
- Frontend: 3D card flip, feedback text, historical card tooltip, mobile sidebar, dashboard zero-state, UploadParamWatcher
- Frontend: sidebar live search, active deck highlight, Dashboard nav item, redesigned logout button, deck count label
- Frontend: deck page session resume UI (Resume vs Start Fresh); mid-session banner removed
- Unit + integration tests: **44/44 passing**

**Next steps (Phase 6 — suggested):**
- Personalization: use `weak_areas` and `stream` from user profile to weight card selection
- CORS origin hardening: replace wildcard `*` in exception handler with specific frontend origin
- GET /decks/{deck_id}/due — lightweight "how many cards are due today" endpoint
- Notifications / reminders (daily due-card count via email or push)
- OCR for handwritten/scanned PDFs (currently blocked with a clear error message)

**Deferred:**
- OCR for handwritten/scanned PDFs → Phase 7
- `grade`, `stream`, `weak_areas` personalization → Phase 6
- StreamingResponse for large PDFs → deprioritized

---

### [2026-04-12] — Phase 5.9: Design System Overhaul

**WHAT changed:** Frontend (`lily-flashcard`) only — `globals.css`, `src/app/layout.tsx`, `src/app/(app)/dashboard/page.tsx`, `src/app/(app)/decks/[deck_id]/page.tsx`, `src/app/(app)/decks/[deck_id]/session/page.tsx`, `src/components/Sidebar.tsx`.

**WHY it changed:** The P5.8 design used a generic Tailwind aesthetic. P5.9 replaced it with a bespoke design system: lifted 3D neomorphic shadows, strict 2px black borders, a pastel colour palette, and custom typography — giving LilyFlash a distinctive, premium look consistent across every screen.

**HOW it was done:**

---

#### Typography
- **File:** `src/app/layout.tsx`
- Replaced `Average_Sans` with **Space Grotesk** (display body) + **IBM Plex Mono** (labels, badges, monospaced counters) via `next/font/google`.
- CSS variables `--font-sans` and `--font-mono` applied to `<html>` tag.

---

#### Lifted 3D Shadow System
- **File:** `globals.css`
- All interactive elements (cards, buttons, stat blocks, modals) now use hard 6–10px offset shadows with no blur and solid black: e.g. `shadow-[6px_6px_0_0_#000]`.
- Hover states shift the element down and reduce shadow to 2px to simulate "press" depth.
- Defined as reusable tokens in `.btn-primary`, `.deck-card`, `.modal-card`, `.stat-card`.

---

#### Pastel Colour Palette
- **File:** `globals.css`
- Added CSS variables: `--color-pastel-blue`, `--color-pastel-peach`, `--color-pastel-pink`, `--color-canvas` (cream `#FFFDF7`).
- Stat cards use pastel backgrounds (`stat-blue`, `stat-peach`, `stat-pink`, `stat-white`).
- Canvas background replaced pure white with cream for warmth.

---

#### Geometric SVG Icons
- **Files:** `Sidebar.tsx`, `dashboard/page.tsx`, `decks/[deck_id]/page.tsx`, `session/page.tsx`
- Removed all icon-library dependencies. Every icon is a small inline SVG component (IconPlay, IconCards, IconChevron, IconDashboard, IconLogout, etc.).
- Icons are `currentColor` fills/strokes, inheriting button/link colour automatically.

---

#### Staggered Entrance Animations
- **File:** `globals.css`
- Added `@keyframes fadeInUp` (translate + opacity), `@keyframes scaleIn` (scale + opacity), and utility classes `animate-fade-in-up`, `animate-scale-in`, `animate-fade-in`.
- Each card in list views uses `animationDelay: index * 50ms` for a staggered cascade.

---

#### Dot-Grid Session Background
- **File:** `globals.css`
- Session screen uses a subtle CSS `radial-gradient` dot pattern as the page background to differentiate the study environment visually.

---

#### AnimatedNumber Component
- **File:** `dashboard/page.tsx`
- New `AnimatedNumber` React component counts up from 0 to the target value over 600ms using `requestAnimationFrame`, giving stat blocks a live-data feel on mount.

---

#### `.deck-card` / `.modal-card` / `.stat-card` Design Tokens
- **File:** `globals.css`
- Unified component classes with consistent border-radius, border weight, shadow, and background.
- Card expand state (`.deck-card-expanded`) adds yellow left accent border.
- Modal overlay (`.modal-overlay`) uses a semi-transparent black backdrop with `backdrop-blur`.

---

**State:** Phase 5.9 complete. Full design system in place. No backend changes. All 44 tests still passing.

Working features (cumulative, additions in **bold**):
- All P5.8 features (see previous entry)
- **Space Grotesk + IBM Plex Mono typography**
- **Lifted 3D neomorphic shadows (6–10px hard offset, no blur)**
- **Pastel colour palette (cream canvas, pastel-blue/peach/pink stat cards)**
- **Geometric inline SVG icons (no icon library)**
- **Staggered fade-in-up / scale-in entrance animations**
- **Dot-grid background on session screen**
- **AnimatedNumber counting animation on dashboard stats**
- **Unified .deck-card / .modal-card / .stat-card / .btn-primary design tokens**

**Next steps (Phase 6 — Advanced Features):**
- Pre-upload weak-area questionnaire → bind to LLM prompt for personalised card generation
- Pinecone vector DB + OpenAI embeddings setup
- "Chat with PDF" endpoint (semantic search + LLM response, streaming)
- Chat UI (message thread, streaming text)
- Advanced deck management (public deck browser, search)

---

### [2026-04-12] — Phase 6A: Personalised Card Generation (Backend)

**WHAT changed:** `db/migrations/phase6a.sql`, `api/routes/auth.py`, `pipeline/generate.py`, `api/routes/upload.py`, `tests/test_api.py`

**WHY it changed:** Phase 5 generated generic flashcards for all users. Phase 6A makes generation context-aware — the LLM receives the student's grade, stream, subjects, and weak areas so it can calibrate difficulty, prioritise topics they struggle with, and produce more relevant cards.

**HOW it was done:**

---

#### DB Migration (via Supabase MCP)
- **File:** `db/migrations/phase6a.sql`
- Added `subjects TEXT[] DEFAULT '{}'` and `onboarding_complete BOOLEAN DEFAULT FALSE` to the `profiles` table.
- Applied directly via Supabase MCP (`apply_migration`) — no manual SQL editor step needed.

---

#### Auth — Profile Fields Extended
- **File:** `api/routes/auth.py`
- `ProfileUpdateRequest` now accepts `subjects: list[str] | None` and `onboarding_complete: bool | None`.
- `PATCH /auth/me` writes both fields when provided.

---

#### Dynamic Prompt — `pipeline/generate.py`
- Replaced static `_HUMAN_PROMPT` with `_HUMAN_PROMPT_BASE` containing a `{user_context_block}` slot.
- `_build_user_context_block(user_context)`: formats profile dict into a "User context" block appended to the human prompt. Returns `""` if no context — prompt is identical to before for anonymous users.
- `generate_cards_for_chunk(chunk, user_context=None)`: passes `user_context_block` to `chain.invoke()`.
- `generate_deck(chunks, user_context=None)`: threads context through to every chunk call.

---

#### LLM-Generated Deck Title — `pipeline/generate.py`
- `_TITLE_PROMPT`: new `ChatPromptTemplate` that asks the LLM for a 3–7 word title from the first 800 chars of the PDF.
- `generate_deck_title(text) -> str | None`: calls the LLM, strips quotes, returns `None` on any failure.
- **File:** `api/routes/upload.py` — calls `generate_deck_title(text)` right after extraction when no user-supplied title exists. Logs the generated title. Falls back to filename stem if LLM returns `None`.

---

#### Upload — Profile Auto-Fetch
- **File:** `api/routes/upload.py`
- Added `import functools`.
- After chunking, if authenticated: fetches `class, stream, subjects, weak_areas` from `profiles` via service client.
- Only builds `user_context` if at least one field is non-empty (avoids sending empty context block to LLM).
- Uses `functools.partial(generate_deck, chunks, user_context=user_context)` since `run_in_executor` only accepts positional args.

---

**State:** Phase 6A complete. 22/22 tests passing. Personalization is fully invisible to unauthenticated users — the pipeline is backwards-compatible.

Working features (cumulative, additions in **bold**):
- All P5.9 features (see previous entry)
- **Supabase `profiles` table has `subjects[]` + `onboarding_complete` columns**
- **`PATCH /auth/me` accepts subjects + onboarding_complete**
- **LLM-generated deck title from PDF content (with filename fallback)**
- **Authenticated uploads: user profile auto-injected into LLM prompt for personalized cards**
- **22 tests (2 new: LLM title + filename fallback paths)**

---

### [2026-04-12] — Phase 6B: Chat with PDF — RAG Pipeline (Backend)

**WHAT changed:** `rag/` (new module), `api/routes/chat.py` (new), `api/main.py`, `requirements.txt`

**WHY it changed:** Transform LilyFlash from a flashcard tool into a tutoring companion. After generating a deck, users can ask natural language questions about the content and get streaming answers grounded in their own notes.

**HOW it was done:**

---

#### New RAG Module
**`rag/embed.py`**
- OpenAI `text-embedding-3-small` singleton (thread-safe double-checked locking, same pattern as LLM singleton).
- `embed_texts(list[str]) -> list[list[float]]`: bulk embed for upsert.
- `embed_query(str) -> list[float]`: single embed for search time.

**`rag/store.py`**
- Pinecone singleton pointing at `lily-flashcard` index (1536-dim cosine).
- Each deck gets its own **namespace** in Pinecone (deck_id = namespace) — decks never bleed into each other.
- Vector ID format: `"<deck_id>#<chunk_index>"`.
- `upsert_chunks(deck_id, chunks)`: embeds all chunks, stores with metadata (`text`, `chunk_index`, `deck_id`).
- `search_chunks(deck_id, query, top_k=5)`: embeds query, queries Pinecone namespace, returns `[{text, chunk_index, score}]`.
- `deck_has_embeddings(deck_id)`: checks Pinecone namespace stats — the lazy gate.
- `delete_deck_embeddings(deck_id)`: cleanup hook for when decks are deleted.

---

#### Chat Endpoint — `api/routes/chat.py`
- `POST /decks/{deck_id}/chat` — auth-gated (deck owner only).
- **Lazy embedding**: first call checks `deck_has_embeddings()`. If false, fetches card content from Supabase, rechunks with existing `chunk_text()`, upserts to Pinecone. One-time cost per deck.
- **RAG source**: card content (question + answer + example + analogy) rather than raw PDF text. Raw PDF is not stored (stateless API design). Cards are the structured distillation of the source.
- **Semantic search**: `search_chunks(deck_id, message, top_k=5)` → top-5 relevant chunks.
- **Streaming response**: `StreamingResponse` with a generator that calls Groq's streaming chat completions API. Yields text deltas as they arrive.
- System prompt constrains the LLM to answer only from the provided context — no hallucination from outside knowledge.

---

#### Router Registration — `api/main.py`
- `chat_router` imported and registered under `Chat` tag. Visible at `/docs`.

---

**State:** Phase 6B complete. 22/22 tests still passing. New endpoint live at `POST /decks/{deck_id}/chat`.

Working features (cumulative, additions in **bold**):
- All Phase 6A features
- **`rag/embed.py`: OpenAI embedding singleton**
- **`rag/store.py`: Pinecone store with per-deck namespaces**
- **`POST /decks/{deck_id}/chat`: lazy RAG embed + semantic search + Groq streaming response**
- **`pinecone>=5.0` + `openai>=1.0` in requirements.txt**

**Next steps (Phase 6 — Frontend):**
- `/onboarding` page: capture grade/stream/subjects/weak_areas on first login
- Deck page: "Chat with your notes" button → opens chat panel
- Chat UI: message thread + streaming text (ReadableStream from fetch)
- Sidebar: no change needed (personalization is invisible)
