-- Phase 4: Smart Scheduling — run this in the Supabase SQL editor
--
-- card_reviews was stubbed in Phase 3. This migration ensures the full FSRS
-- schema is in place. If columns already exist, the ALTER TABLE lines will
-- error — comment out any that are already present.

-- ── card_reviews ──────────────────────────────────────────────────────────────
-- One row per (user, card) pair. Stores live FSRS scheduling state.
CREATE TABLE IF NOT EXISTS card_reviews (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_id      UUID NOT NULL REFERENCES cards(id)      ON DELETE CASCADE,
  deck_id      UUID NOT NULL REFERENCES decks(id)      ON DELETE CASCADE,
  -- FSRS algorithm fields (fsrs v6 — no "New" state; cards start as Learning=1)
  -- stability and difficulty are NULL until the first review is processed
  stability    FLOAT,
  difficulty   FLOAT,
  reps         INTEGER DEFAULT 0,   -- tracked by the app, not by fsrs v6
  lapses       INTEGER DEFAULT 0,   -- tracked by the app, not by fsrs v6
  -- 1=Learning  2=Review  3=Relearning  (fsrs v6 State enum values)
  fsrs_state   INTEGER DEFAULT 1,
  -- step tracks position within the learning/relearning phase (NULL for Review state)
  step         INTEGER,
  due_date     TIMESTAMPTZ,
  last_review  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT now(),
  updated_at   TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, card_id)
);

-- ── sessions ──────────────────────────────────────────────────────────────────
-- One row per study session. Totals are written at session end (not incrementally)
-- so intermediate state lives only in session_reviews.
CREATE TABLE IF NOT EXISTS sessions (
  id             UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID    NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deck_id        UUID    NOT NULL REFERENCES decks(id)      ON DELETE CASCADE,
  started_at     TIMESTAMPTZ DEFAULT now(),
  ended_at       TIMESTAMPTZ,
  cards_reviewed INTEGER DEFAULT 0,
  points_earned  INTEGER DEFAULT 0,
  is_complete    BOOLEAN DEFAULT FALSE
);

-- ── session_reviews ──────────────────────────────────────────────────────────
-- One row per card reviewed in a session. Used for:
--   (a) aggregating session totals at end_session time
--   (b) identifying cards from past sessions to inject as historical cards
CREATE TABLE IF NOT EXISTS session_reviews (
  id            UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id    UUID    NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  -- user_id and deck_id are denormalised here so weekly-report queries
  -- don't need an extra join through sessions
  user_id       UUID    NOT NULL,
  card_id       UUID    NOT NULL REFERENCES cards(id)   ON DELETE CASCADE,
  deck_id       UUID    NOT NULL,
  grade         INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 4),
  is_historical BOOLEAN DEFAULT FALSE,
  points_earned INTEGER DEFAULT 0,
  reviewed_at   TIMESTAMPTZ DEFAULT now()
);

-- Fast path for "give me all reviews for user X in deck Y in the last N days"
CREATE INDEX IF NOT EXISTS idx_session_reviews_user_deck_time
  ON session_reviews (user_id, deck_id, reviewed_at DESC);

-- ── user_streaks ──────────────────────────────────────────────────────────────
-- One row per user. Upserted (not updated) so it auto-creates on first session end.
CREATE TABLE IF NOT EXISTS user_streaks (
  user_id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  current_streak  INTEGER DEFAULT 0,
  longest_streak  INTEGER DEFAULT 0,
  -- DATE (not TIMESTAMPTZ) so timezone doesn't affect streak day comparison
  last_study_date DATE,
  total_points    INTEGER DEFAULT 0,
  updated_at      TIMESTAMPTZ DEFAULT now()
);
