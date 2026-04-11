"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";

// ── Types ────────────────────────────────────────────────────────────────────

interface SessionCard {
  id: string;
  question: string;
  answer: string;
  difficulty: string;
  tags: string[];
  example?: string;
  hint?: string;
  is_historical: boolean;
}

interface StartResponse {
  session_id: string;
  queue: SessionCard[];
  streak: number;
  total_points: number;
}

interface ReviewResponse {
  next_due: string;
  stability: number;
  points_earned: number;
}

interface EndResponse {
  session_id: string;
  cards_reviewed: number;
  points_earned: number;
  streak: number;
  total_points: number;
}

type Phase =
  | "starting"
  | "question"
  | "answer"
  | "reviewing"
  | "ending"
  | "summary"
  | "empty"
  | "error";

const GRADES = [
  { grade: 1, label: "Again", color: "bg-red-100 text-red-700 border border-red-200 hover:bg-red-200" },
  { grade: 2, label: "Hard",  color: "bg-orange-100 text-orange-700 border border-orange-200 hover:bg-orange-200" },
  { grade: 3, label: "Good",  color: "bg-green-100 text-green-700 border border-green-200 hover:bg-green-200" },
  { grade: 4, label: "Easy",  color: "bg-blue-100 text-blue-700 border border-blue-200 hover:bg-blue-200" },
];

// ── Points float component ───────────────────────────────────────────────────

function PointsFloat({ amount, key: _ }: { amount: number; key: number }) {
  return (
    <span className="points-float absolute top-0 right-0 font-black text-[var(--color-accent-green)] text-lg pointer-events-none select-none">
      +{amount}
    </span>
  );
}

// ── Session page ─────────────────────────────────────────────────────────────

export default function SessionPage() {
  const { deck_id } = useParams<{ deck_id: string }>();
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState("");

  const sessionIdRef = useRef<string>("");
  const [queue, setQueue] = useState<SessionCard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [sessionPoints, setSessionPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [summary, setSummary] = useState<EndResponse | null>(null);

  // Points animation
  const [floatKey, setFloatKey] = useState(0);
  const [floatAmount, setFloatAmount] = useState(0);
  const [showFloat, setShowFloat] = useState(false);

  // ── Start session ──
  useEffect(() => {
    api
      .post<StartResponse>("/sessions/start", { deck_id })
      .then(({ data }) => {
        sessionIdRef.current = data.session_id;
        setStreak(data.streak);
        setSessionPoints(0);
        if (data.queue.length === 0) {
          setPhase("empty");
        } else {
          setQueue(data.queue);
          setPhase("question");
        }
      })
      .catch(() => {
        setError("Could not start session. Please try again.");
        setPhase("error");
      });
  }, [deck_id]);

  // ── Flip card ──
  const handleFlip = useCallback(() => setPhase("answer"), []);

  // ── Submit grade ──
  const handleGrade = useCallback(
    async (grade: number) => {
      const card = queue[currentIndex];
      setPhase("reviewing");

      try {
        const { data } = await api.post<ReviewResponse>(
          `/sessions/${sessionIdRef.current}/review`,
          { card_id: card.id, grade, is_historical: card.is_historical }
        );

        if (data.points_earned > 0) {
          setFloatAmount(data.points_earned);
          setFloatKey((k) => k + 1);
          setShowFloat(true);
          setSessionPoints((p) => p + data.points_earned);
          setTimeout(() => setShowFloat(false), 950);
        }

        const nextIndex = currentIndex + 1;

        if (nextIndex >= queue.length) {
          // End session
          setPhase("ending");
          const { data: endData } = await api.post<EndResponse>(
            `/sessions/${sessionIdRef.current}/end`,
            {}
          );
          setStreak(endData.streak);
          setSummary(endData);
          setPhase("summary");
        } else {
          setCurrentIndex(nextIndex);
          setPhase("question");
        }
      } catch {
        setError("Failed to submit review. Please try again.");
        setPhase("error");
      }
    },
    [queue, currentIndex]
  );

  const card = queue[currentIndex];
  const progress = queue.length > 0 ? Math.round((currentIndex / queue.length) * 100) : 0;

  // ── Render phases ──────────────────────────────────────────────────────────

  if (phase === "starting" || phase === "ending") {
    return (
      <div className="min-h-screen grid-bg flex items-center justify-center">
        <div className="card p-10 text-center max-w-sm w-full mx-4">
          <div className="flex justify-center mb-4">
            <div className="w-8 h-8 border-2 border-[var(--color-brand-black)] border-t-transparent rounded-full animate-spin" />
          </div>
          <p className="text-sm text-[var(--color-text-muted)]">
            {phase === "starting" ? "Preparing your session..." : "Saving results..."}
          </p>
        </div>
      </div>
    );
  }

  if (phase === "empty") {
    return (
      <div className="min-h-screen grid-bg flex items-center justify-center px-4">
        <div className="card p-10 text-center max-w-sm w-full">
          <p className="text-5xl mb-4 select-none">✓</p>
          <h2 className="text-2xl font-bold text-[var(--color-text-primary)] mb-2">
            All caught up!
          </h2>
          <p className="text-sm text-[var(--color-text-muted)] mb-6">
            No cards are due right now. Come back tomorrow to keep your streak going.
          </p>
          <button
            onClick={() => router.push(`/decks/${deck_id}`)}
            className="btn-primary w-full"
          >
            Back to Deck
          </button>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="min-h-screen grid-bg flex items-center justify-center px-4">
        <div className="card p-10 text-center max-w-sm w-full">
          <p className="text-sm text-[var(--color-accent-red)] mb-4">{error}</p>
          <button onClick={() => router.push(`/decks/${deck_id}`)} className="btn-primary w-full">
            Back to Deck
          </button>
        </div>
      </div>
    );
  }

  if (phase === "summary" && summary) {
    return (
      <div className="min-h-screen grid-bg flex items-center justify-center px-4">
        <div className="card p-10 text-center max-w-sm w-full">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)] mb-1">
            Session Complete
          </p>
          <h2 className="text-3xl font-bold text-[var(--color-text-primary)] mb-6">
            Great work!
          </h2>

          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="bg-[var(--color-pastel-blue)] rounded-xl px-3 py-4">
              <p className="text-2xl font-black font-mono text-[var(--color-text-primary)]">
                {summary.cards_reviewed}
              </p>
              <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)] mt-0.5">
                Cards
              </p>
            </div>
            <div className="bg-[var(--color-pastel-peach)] rounded-xl px-3 py-4">
              <p className="text-2xl font-black font-mono text-[var(--color-text-primary)]">
                +{summary.points_earned}
              </p>
              <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)] mt-0.5">
                Points
              </p>
            </div>
            <div className="bg-[var(--color-pastel-pink)] rounded-xl px-3 py-4">
              <p className="text-2xl font-black font-mono text-[var(--color-text-primary)]">
                {summary.streak}
              </p>
              <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)] mt-0.5">
                Streak
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <button
              onClick={() => router.push(`/decks/${deck_id}`)}
              className="btn-primary w-full"
            >
              View Deck Stats
            </button>
            <button
              onClick={() => {
                setPhase("starting");
                setCurrentIndex(0);
                setSessionPoints(0);
                setQueue([]);
                setSummary(null);
                // re-trigger useEffect by navigating to same page
                router.refresh();
              }}
              className="btn-secondary w-full"
            >
              Study Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Main session card ──────────────────────────────────────────────────────

  if (!card) return null;

  const isAnswerPhase = phase === "answer" || phase === "reviewing";

  return (
    <div className="min-h-screen grid-bg flex flex-col">

      {/* Top bar */}
      <div className="bg-white border-b border-[var(--color-border-subtle)] px-6 py-3 flex items-center gap-4">
        <button
          onClick={() => router.push(`/decks/${deck_id}`)}
          className="text-xs font-mono text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          ← Exit
        </button>

        {/* Progress bar */}
        <div className="flex-1 h-2 bg-[var(--color-border-subtle)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--color-brand-yellow)] rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        <p className="text-xs font-mono text-[var(--color-text-muted)] shrink-0">
          {currentIndex} / {queue.length}
        </p>

        {/* Points ticker */}
        <div className="relative shrink-0">
          <span className="text-xs font-mono font-bold text-[var(--color-text-primary)]">
            {sessionPoints} pts
          </span>
          {showFloat && <PointsFloat amount={floatAmount} key={floatKey} />}
        </div>

        {streak > 0 && (
          <span className="text-xs font-mono font-bold text-[var(--color-accent-orange)] shrink-0">
            🔥 {streak}
          </span>
        )}
      </div>

      {/* Card area */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">

        {/* Historical badge */}
        {card.is_historical && (
          <div className="mb-4 flex items-center gap-2 bg-[var(--color-pastel-peach)] border border-orange-200 rounded-full px-4 py-1.5">
            <span className="text-xs font-bold text-orange-700 uppercase tracking-widest">
              Bonus Card!
            </span>
          </div>
        )}

        {/* Flash card */}
        <div
          className={`card w-full max-w-xl p-8 ${
            card.is_historical ? "border-[var(--color-accent-orange)] border-2" : ""
          }`}
        >
          {/* Tags + difficulty */}
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {card.tags?.map((tag) => (
              <span
                key={tag}
                className="text-[10px] font-mono uppercase tracking-widest bg-[var(--color-canvas)] border border-[var(--color-border-subtle)] px-2 py-0.5 rounded-full text-[var(--color-text-muted)]"
              >
                {tag}
              </span>
            ))}
            {card.difficulty && (
              <span className="ml-auto text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)]">
                {card.difficulty}
              </span>
            )}
          </div>

          {/* Question */}
          <p className="text-lg font-semibold text-[var(--color-text-primary)] leading-relaxed mb-6">
            {card.question}
          </p>

          {/* Answer section */}
          {isAnswerPhase && (
            <div className="border-t border-[var(--color-border-subtle)] pt-6">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-2">
                Answer
              </p>
              <p className="text-base text-[var(--color-text-primary)] leading-relaxed mb-4">
                {card.answer}
              </p>

              {card.hint && (
                <div className="bg-[var(--color-canvas)] rounded-lg px-4 py-3 mb-2">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-0.5">
                    Hint
                  </p>
                  <p className="text-xs text-[var(--color-text-primary)]">{card.hint}</p>
                </div>
              )}

              {card.example && (
                <div className="bg-[var(--color-canvas)] rounded-lg px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-0.5">
                    Example
                  </p>
                  <p className="text-xs text-[var(--color-text-primary)]">{card.example}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="mt-6 w-full max-w-xl">
          {phase === "question" && (
            <button onClick={handleFlip} className="btn-primary w-full text-base">
              Flip Card
            </button>
          )}

          {phase === "answer" && (
            <div className="grid grid-cols-4 gap-3">
              {GRADES.map(({ grade, label, color }) => (
                <button
                  key={grade}
                  onClick={() => handleGrade(grade)}
                  className={`font-bold text-sm py-3 rounded-full transition-colors ${color}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {phase === "reviewing" && (
            <div className="flex justify-center">
              <div className="w-6 h-6 border-2 border-[var(--color-brand-black)] border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
