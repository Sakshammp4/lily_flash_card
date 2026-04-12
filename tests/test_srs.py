"""Tests for FSRS scheduler, session queue builder, and points logic."""

from datetime import datetime, timedelta, timezone

import pytest

from srs.scheduler import apply_review, _MIN_INTERVAL_DAYS
from srs.queue import build_session_queue, _NEW_CARD_CAP, _MAX_BONUS, _bonus_count


# ── Scheduler tests ─────────────────────────────────────────────────────────


class TestApplyReview:
    def test_first_review_returns_valid_state(self):
        result = apply_review(None, grade=3)
        assert "state" in result
        assert "stability" in result
        assert "difficulty" in result
        assert "due_date" in result
        assert "last_review" in result
        assert result["reps"] == 1
        assert result["lapses"] == 0

    def test_first_review_all_grades(self):
        for grade in (1, 2, 3, 4):
            result = apply_review(None, grade=grade)
            assert result["reps"] == 1
            assert isinstance(result["stability"], (int, float))
            assert isinstance(result["difficulty"], (int, float))

    def test_minimum_interval_enforced(self):
        result = apply_review(None, grade=1)
        due = datetime.fromisoformat(result["due_date"])
        now = datetime.now(timezone.utc)
        diff = (due - now).total_seconds()
        assert diff >= _MIN_INTERVAL_DAYS * 86400 - 5  # 5s tolerance

    def test_reps_increment_on_subsequent_reviews(self):
        state = apply_review(None, grade=3)
        state2 = apply_review(state, grade=3)
        assert state2["reps"] == 2
        state3 = apply_review(state2, grade=4)
        assert state3["reps"] == 3

    def test_lapse_incremented_on_again_for_review_state(self):
        state = apply_review(None, grade=3)
        for _ in range(5):
            state = apply_review(state, grade=3)
        state["state"] = 2  # force to Review state
        prev_lapses = state["lapses"]
        lapsed = apply_review(state, grade=1)
        assert lapsed["lapses"] == prev_lapses + 1

    def test_lapse_not_incremented_on_again_for_learning_state(self):
        state = apply_review(None, grade=1)
        state["state"] = 1  # Learning state
        prev_lapses = state["lapses"]
        result = apply_review(state, grade=1)
        assert result["lapses"] == prev_lapses

    def test_stability_increases_with_good_reviews(self):
        state = apply_review(None, grade=3)
        s1 = state["stability"]
        state = apply_review(state, grade=4)
        s2 = state["stability"]
        assert s2 >= s1

    def test_difficulty_adjusts_with_ratings(self):
        easy_state = apply_review(None, grade=4)
        hard_state = apply_review(None, grade=1)
        assert easy_state["difficulty"] <= hard_state["difficulty"]


# ── _bonus_count tests ────────────────────────────────────────────────────────


class TestBonusCount:
    def test_high_retention_gives_minimum_bonus(self):
        assert _bonus_count(80) == 1
        assert _bonus_count(95) == 1
        assert _bonus_count(100) == 1

    def test_medium_retention_gives_two(self):
        assert _bonus_count(60) == 2
        assert _bonus_count(70) == 2
        assert _bonus_count(79) == 2

    def test_low_retention_gives_three(self):
        assert _bonus_count(40) == 3
        assert _bonus_count(50) == 3
        assert _bonus_count(59) == 3

    def test_very_low_retention_gives_max(self):
        assert _bonus_count(0)  == _MAX_BONUS
        assert _bonus_count(20) == _MAX_BONUS
        assert _bonus_count(39) == _MAX_BONUS

    def test_boundary_exactly_at_80(self):
        assert _bonus_count(80) == 1

    def test_boundary_just_below_80(self):
        assert _bonus_count(79) == 2


# ── Queue builder tests ──────────────────────────────────────────────────────


def _make_card(card_id: str) -> dict:
    return {"id": card_id, "front": f"Q{card_id}", "back": f"A{card_id}"}


def _make_state(card_id: str, reps: int, due_offset_hours: float = -1) -> dict:
    due = datetime.now(timezone.utc) + timedelta(hours=due_offset_hours)
    return {
        "card_id":    card_id,
        "reps":       reps,
        "due_date":   due.isoformat(),
        "state":      2,
        "stability":  5.0,
        "difficulty": 5.0,
    }


class TestBuildSessionQueue:
    def test_due_cards_come_first(self):
        cards = [_make_card("1"), _make_card("2")]
        states = [
            _make_state("1", reps=3, due_offset_hours=-24),  # overdue 24h
            _make_state("2", reps=2, due_offset_hours=-1),   # overdue 1h
        ]
        queue = build_session_queue(cards, states, hard_card_ids=[])
        assert queue[0]["id"] == "1"
        assert queue[1]["id"] == "2"

    def test_new_cards_capped(self):
        cards = [_make_card(str(i)) for i in range(20)]
        queue = build_session_queue(cards, [], hard_card_ids=[])
        assert len(queue) <= _NEW_CARD_CAP

    def test_new_cards_fill_remaining_after_due(self):
        cards = [_make_card(str(i)) for i in range(15)]
        states = [_make_state(str(i), reps=2, due_offset_hours=-1) for i in range(3)]
        queue = build_session_queue(cards, states, hard_card_ids=[])
        non_historical = [c for c in queue if not c["is_historical"]]
        assert len(non_historical) <= _NEW_CARD_CAP

    def test_only_hard_cards_become_bonus(self):
        cards = [_make_card(str(i)) for i in range(5)]
        states = [
            _make_state("0", reps=2, due_offset_hours=-1),
            _make_state("1", reps=2, due_offset_hours=-1),
            _make_state("2", reps=2, due_offset_hours=-1),
            _make_state("3", reps=5, due_offset_hours=48),  # not due
            _make_state("4", reps=5, due_offset_hours=48),  # not due
        ]
        # Only cards 3 and 4 are hard cards — "0" is not, even though it was seen
        hard_ids = ["3", "4"]
        queue = build_session_queue(cards, states, hard_card_ids=hard_ids, retention_pct=75.0)
        historical = [c for c in queue if c["is_historical"]]
        # All bonus cards must come from hard_ids only
        assert all(c["id"] in {"3", "4"} for c in historical)

    def test_no_bonus_when_no_hard_cards(self):
        cards  = [_make_card("1")]
        states = [_make_state("1", reps=2, due_offset_hours=-1)]
        queue  = build_session_queue(cards, states, hard_card_ids=[])
        assert not any(c["is_historical"] for c in queue)

    def test_bonus_count_respects_retention(self):
        # 10 cards: 0-2 are due, 3-9 are hard-not-due (7 candidates)
        cards  = [_make_card(str(i)) for i in range(10)]
        states = [_make_state(str(i), reps=2, due_offset_hours=-1) for i in range(3)] + \
                 [_make_state(str(i), reps=5, due_offset_hours=48) for i in range(3, 10)]
        hard_ids = [str(i) for i in range(3, 10)]  # 7 hard candidates

        # retention 20% → 4 bonus cards
        q_low = build_session_queue(cards, states, hard_ids, retention_pct=20.0)
        assert sum(1 for c in q_low if c["is_historical"]) == 4

        # retention 90% → 1 bonus card
        q_high = build_session_queue(cards, states, hard_ids, retention_pct=90.0)
        assert sum(1 for c in q_high if c["is_historical"]) == 1

    def test_bonus_card_not_duplicated_with_due(self):
        # Card "1" is both due AND in hard_card_ids — must appear only once
        cards  = [_make_card("1"), _make_card("2")]
        states = [
            _make_state("1", reps=3, due_offset_hours=-1),   # due
            _make_state("2", reps=3, due_offset_hours=48),   # not due
        ]
        queue = build_session_queue(cards, states, hard_card_ids=["1", "2"])
        ids = [c["id"] for c in queue]
        assert ids.count("1") == 1  # card 1 must appear exactly once

    def test_bonus_cards_marked_is_historical_true(self):
        cards  = [_make_card("1"), _make_card("2")]
        states = [
            _make_state("1", reps=2, due_offset_hours=-1),
            _make_state("2", reps=3, due_offset_hours=48),
        ]
        queue = build_session_queue(cards, states, hard_card_ids=["2"])
        for c in queue:
            if c["id"] == "2":
                assert c["is_historical"] is True
            elif c["id"] == "1":
                assert c["is_historical"] is False

    def test_empty_deck_returns_empty_queue(self):
        assert build_session_queue([], [], hard_card_ids=[]) == []

    def test_bonus_capped_at_max_even_with_many_hard_cards(self):
        # 20 hard candidates but bonus must never exceed _MAX_BONUS (4)
        cards  = [_make_card(str(i)) for i in range(25)]
        states = [_make_state(str(i), reps=5, due_offset_hours=48) for i in range(25)]
        hard_ids = [str(i) for i in range(20)]
        queue = build_session_queue(cards, states, hard_ids, retention_pct=0.0)
        assert sum(1 for c in queue if c["is_historical"]) <= _MAX_BONUS

    def test_default_retention_used_when_not_passed(self):
        # Default retention_pct=75.0 → _bonus_count(75) == 2
        cards  = [_make_card(str(i)) for i in range(5)]
        states = [_make_state(str(i), reps=5, due_offset_hours=48) for i in range(5)]
        hard_ids = [str(i) for i in range(5)]
        queue = build_session_queue(cards, states, hard_ids)  # no retention_pct
        assert sum(1 for c in queue if c["is_historical"]) == 2


# ── Points calculation tests ──────────────────────────────────────────────────


class TestCalcPoints:
    def test_wrong_answers_earn_nothing(self):
        from api.routes.sessions import _calc_points
        assert _calc_points(1, False) == 0
        assert _calc_points(2, False) == 0
        assert _calc_points(1, True)  == 0
        assert _calc_points(2, True)  == 0

    def test_correct_answers_earn_10(self):
        from api.routes.sessions import _calc_points
        assert _calc_points(3, False) == 10
        assert _calc_points(4, False) == 10

    def test_historical_correct_earns_double(self):
        from api.routes.sessions import _calc_points
        assert _calc_points(3, True) == 20
        assert _calc_points(4, True) == 20
