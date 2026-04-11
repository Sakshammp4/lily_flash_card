-- Phase 6B: Fix orphaned session_reviews on deck delete
-- Run in the Supabase SQL editor (already applied via MCP).
--
-- session_reviews.deck_id was intentionally denormalised (no FK) so
-- weekly-report queries avoid an extra join. The side-effect is that
-- deleting a deck left orphaned rows that continued to skew dashboard
-- stats (Weakest/Strongest Topics, Retention %).
--
-- Adding ON DELETE CASCADE fixes the leak without changing query patterns:
-- the denormalised deck_id is still there for fast filtering; it just
-- gets cleaned up automatically when the parent deck is removed.

ALTER TABLE session_reviews
  ADD CONSTRAINT fk_session_reviews_deck
  FOREIGN KEY (deck_id) REFERENCES decks(id) ON DELETE CASCADE;
