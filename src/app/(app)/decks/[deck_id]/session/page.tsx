"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";
import Spinner from "@/components/Spinner";

// Geometric icons
function IconCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconFlame({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3C8 6 6 9 6 12C6 15 8 18 12 21C16 18 18 15 18 12C18 9 16 6 12 3Z" />
      <path d="M12 8C10 10 9 11.5 9 13C9 14.5 10 16 12 18C14 16 15 14.5 15 13C15 11.5 14 10 12 8Z" />
    </svg>
  );
}

function IconCards({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M6 8h.01M6 12h.01M6 16h.01" />
    </svg>
  );
}

function IconArrowLeft({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

function IconInfo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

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

interface ReviewHistoryItem {
  card: SessionCard;
  grade: number;
  pointsEarned: number;
}

interface StartResponse {
  session_id: string;
  queue: SessionCard[];
  streak: number;
  total_points: number;
  is_resumed: boolean;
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
  | "flipping"   // mid-flip animation: rotateY(-90deg)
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

const FEEDBACK: Record<number, string> = {
  1: "Keep at it!",
  2: "Getting there!",
  3: "Nice work!",
  4: "Perfect!",
};

// ── Points float ──────────────────────────────────────────────────────────────

function PointsFloat({ amount }: { amount: number }) {
  return (
    <span className="points-float absolute top-0 right-0 font-black text-[var(--color-accent-green)] text-lg pointer-events-none select-none">
      +{amount}
    </span>
  );
}

// ── Stat card (summary screen) ────────────────────────────────────────────────

function StatCard({ label, value, bg }: { label: string; value: number | string; bg: string }) {
  return (
    <div className={`rounded-xl px-3 py-4 text-center ${bg}`}>
      <p className="text-2xl font-black font-mono text-[var(--color-text-primary)]">{value}</p>
      <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-muted)] mt-0.5">{label}</p>
    </div>
  );
}

// ── Historical card tooltip ───────────────────────────────────────────────────

function HistoricalBadge() {
  return (
    <div className="tooltip-wrapper mb-4">
      <div className="flex items-center gap-2 bg-[var(--color-pastel-peach)] border-2 border-[var(--color-brand-black)] rounded-xl px-4 py-2 cursor-default shadow-[3px_3px_0_0_rgba(0,0,0,0.1)]">
        <span className="text-xs font-bold text-[var(--color-brand-black)] uppercase tracking-widest">
          Bonus Card!
        </span>
        <IconInfo className="w-4 h-4 text-[var(--color-brand-black)]" />
      </div>
      <div className="tooltip-box">
        This card was difficult in a previous session — it&apos;s back for extra practice!
      </div>
    </div>
  );
}

// ── Session page ─────────────────────────────────────────────────────────────

export default function SessionPage() {
  const { deck_id } = useParams<{ deck_id: string }>();
  const router = useRouter();

  const [sessionKey, setSessionKey] = useState(0);

  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState("");

  const sessionIdRef = useRef<string>("");
  const [queue, setQueue] = useState<SessionCard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionPoints, setSessionPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [summary, setSummary] = useState<EndResponse | null>(null);

  // Track review history for "Previous" button functionality
  const [reviewHistory, setReviewHistory] = useState<ReviewHistoryItem[]>([]);

  // Card content shown during flip — swapped at mid-flip so the transition hides the swap
  const [showAnswer, setShowAnswer] = useState(false);
  const [isResumed, setIsResumed] = useState(false);

  // Feedback message after grading
  const [feedback, setFeedback] = useState<string | null>(null);

  // Points animation
  const [floatKey, setFloatKey] = useState(0);
  const [floatAmount, setFloatAmount] = useState(0);
  const [showFloat, setShowFloat] = useState(false);

  // ── Start session ──
  useEffect(() => {
    setPhase("starting");
    setQueue([]);
    setCurrentIndex(0);
    setSessionPoints(0);
    setSummary(null);
    setError("");
    setShowAnswer(false);
    setFeedback(null);
    setIsResumed(false);

    api
      .post<StartResponse>("/sessions/start", { deck_id })
      .then(({ data }) => {
        sessionIdRef.current = data.session_id;
        setStreak(data.streak);
        setIsResumed(data.is_resumed ?? false);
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
  }, [deck_id, sessionKey]);

  // ── Flip card: 3D rotation ──
  const handleFlip = useCallback(() => {
    if (phase !== "question") return;

    // Phase 1: rotate to -90deg (face away)
    setPhase("flipping");

    setTimeout(() => {
      // Mid-flip: swap content while card faces away
      setShowAnswer(true);
      // Phase 2: rotate back to 0deg (face toward user, showing answer)
      setPhase("answer");
    }, 250);
  }, [phase]);

  // ── Submit grade ──
  const handleGrade = useCallback(
    async (grade: number) => {
      const card = queue[currentIndex];
      setPhase("reviewing");
      setFeedback(FEEDBACK[grade] ?? null);

      try {
        const { data } = await api.post<ReviewResponse>(
          `/sessions/${sessionIdRef.current}/review`,
          { card_id: card.id, grade, is_historical: card.is_historical }
        );

        // Save to history for "Previous" button
        setReviewHistory((prev) => [...prev, {
          card,
          grade,
          pointsEarned: data.points_earned
        }]);

        if (data.points_earned > 0) {
          setFloatAmount(data.points_earned);
          setFloatKey((k) => k + 1);
          setShowFloat(true);
          setSessionPoints((p) => p + data.points_earned);
          setTimeout(() => setShowFloat(false), 950);
        }

        const nextIndex = currentIndex + 1;

        // Brief pause so user sees the feedback message before advancing
        await new Promise((resolve) => setTimeout(resolve, 600));
        setFeedback(null);

        if (nextIndex >= queue.length) {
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
          setShowAnswer(false);
          setPhase("question");
        }
      } catch {
        setError("Failed to submit review. Please try again.");
        setPhase("error");
      }
    },
    [queue, currentIndex]
  );

  // ── Go to previous card ──
  const handlePrevious = useCallback(() => {
    if (reviewHistory.length === 0 || currentIndex === 0) return;

    const lastReview = reviewHistory[reviewHistory.length - 1];

    // Remove points earned from last review
    if (lastReview.pointsEarned > 0) {
      setSessionPoints((p) => Math.max(0, p - lastReview.pointsEarned));
    }

    // Remove last review from history
    setReviewHistory((prev) => prev.slice(0, -1));

    // Go back to previous card
    setCurrentIndex((idx) => idx - 1);
    setShowAnswer(false);
    setFeedback(null);
    setPhase("question");
  }, [reviewHistory, currentIndex]);

  const card = queue[currentIndex];
  const progress = queue.length > 0 ? Math.round((currentIndex / queue.length) * 100) : 0;

  // ── Render phases ──────────────────────────────────────────────────────────

  if (phase === "starting" || phase === "ending") {
    return (
      <div className="min-h-screen grid-bg flex items-center justify-center px-4">
        <div className="modal-card p-10 text-center max-w-sm w-full animate-scale-in">
          <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-[var(--color-pastel-peach)] flex items-center justify-center">
            <Spinner size="lg" />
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
        <div className="modal-card p-10 text-center max-w-sm w-full animate-scale-in">
          <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-[var(--color-brand-yellow)] flex items-center justify-center">
            <IconCheck className="w-8 h-8 text-[var(--color-brand-black)]" />
          </div>
          <h2 className="text-2xl font-bold text-[var(--color-text-primary)] mb-2">All caught up!</h2>
          <p className="text-sm text-[var(--color-text-muted)] mb-6">
            No cards are due right now. Come back tomorrow to keep your streak going.
          </p>
          <button onClick={() => router.push(`/decks/${deck_id}`)} className="btn-primary w-full">
            Back to Deck
          </button>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="min-h-screen grid-bg flex items-center justify-center px-4">
        <div className="modal-card p-10 text-center max-w-sm w-full animate-scale-in">
          <div className="error-alert mb-4">
            <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <p className="text-sm">{error}</p>
          </div>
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
        <div className="modal-card p-10 text-center max-w-sm w-full animate-scale-in">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)] mb-1">
            Session Complete
          </p>
          <h2 className="text-3xl font-bold text-[var(--color-text-primary)] mb-6">Great work!</h2>

          <div className="stats-grid grid-cols-3 mb-6">
            <StatCard label="Cards" value={summary.cards_reviewed} bg="bg-[var(--color-pastel-blue)]" />
            <StatCard label="Points" value={`+${summary.points_earned}`} bg="bg-[var(--color-pastel-peach)]" />
            <StatCard label="Streak" value={summary.streak} bg="bg-[var(--color-pastel-pink)]" />
          </div>

          <div className="flex flex-col gap-3">
            <button onClick={() => router.push(`/decks/${deck_id}`)} className="btn-primary w-full">
              View Deck Stats
            </button>
            <button onClick={() => setSessionKey((k) => k + 1)} className="btn-secondary w-full">
              Study Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Main session card ──────────────────────────────────────────────────────

  if (!card) return null;

  // flip-out: rotating away; flip-in (answer phase): rotating back to face user
  const flipClass =
    phase === "flipping" ? "flip-out"
    : phase === "answer" || phase === "reviewing" ? "flip-in"
    : "";

  return (
    <div className="min-h-screen grid-bg flex flex-col">

      {/* Top bar */}
      <div className="bg-white border-b-2 border-[var(--color-brand-black)] px-6 py-3 flex items-center gap-4">
        <button
          onClick={() => router.push(`/decks/${deck_id}`)}
          className="flex items-center gap-1 text-xs font-mono text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          <IconArrowLeft className="w-3.5 h-3.5" />
          Exit
        </button>

        <div className="flex-1 h-2 bg-[var(--color-border-subtle)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--color-brand-yellow)] rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        <p className="text-xs font-mono text-[var(--color-text-muted)] shrink-0">
          {currentIndex} / {queue.length}
        </p>

        <div className="relative shrink-0">
          <span className="text-xs font-mono font-bold text-[var(--color-text-primary)]">
            {sessionPoints} pts
          </span>
          {showFloat && <PointsFloat amount={floatAmount} key={floatKey} />}
        </div>

        {streak > 0 && (
          <span className="flex items-center gap-1 text-xs font-mono font-bold text-[var(--color-accent-orange)] shrink-0">
            <IconFlame className="w-3.5 h-3.5" />
            {streak}
          </span>
        )}
      </div>

      {/* Card area */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">

        {card.is_historical && <HistoricalBadge />}

        {/* 3D flip wrapper */}
        <div className="flip-perspective w-full max-w-xl">
          <div className={`flip-inner ${flipClass}`}>
            <div className={`deck-card p-8 ${card.is_historical ? "border-[var(--color-brand-yellow)] shadow-[6px_6px_0_0_var(--color-brand-yellow)]" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 mb-6">
                {card.tags?.map((tag) => (
                  <span
                    key={tag}
                    className="topic-tag"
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

              <p className="text-lg font-semibold text-[var(--color-text-primary)] leading-relaxed mb-6">
                {card.question}
              </p>

              {showAnswer && (
                <div className="border-t border-[var(--color-border-subtle)] pt-6">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-2">
                    Answer
                  </p>
                  <p className="text-base text-[var(--color-text-primary)] leading-relaxed mb-4">
                    {card.answer}
                  </p>

                  {card.hint && (
                    <div className="bg-[var(--color-canvas)] rounded-lg px-4 py-3 mb-2">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-0.5">Hint</p>
                      <p className="text-xs text-[var(--color-text-primary)]">{card.hint}</p>
                    </div>
                  )}

                  {card.example && (
                    <div className="bg-[var(--color-canvas)] rounded-lg px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-0.5">Example</p>
                      <p className="text-xs text-[var(--color-text-primary)]">{card.example}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Feedback message */}
        {feedback && (
          <p className="feedback-msg mt-4 text-sm font-bold text-[var(--color-text-primary)]">
            {feedback}
          </p>
        )}

        {/* Action buttons */}
        <div className="mt-6 w-full max-w-xl">
          {phase === "question" && (
            <div className="flex flex-col gap-3">
              <button onClick={handleFlip} className="btn-primary w-full text-base flex items-center justify-center gap-2">
                <IconCards className="w-5 h-5" />
                Flip Card
              </button>
              {reviewHistory.length > 0 && (
                <button
                  onClick={handlePrevious}
                  className="btn-secondary w-full text-sm flex items-center justify-center gap-2"
                >
                  <IconArrowLeft className="w-4 h-4" />
                  Previous Card
                </button>
              )}
            </div>
          )}

          {phase === "answer" && (
            <div className="flex flex-col gap-3">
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
              {reviewHistory.length > 0 && (
                <button
                  onClick={handlePrevious}
                  className="btn-secondary w-full text-sm flex items-center justify-center gap-2"
                >
                  <IconArrowLeft className="w-4 h-4" />
                  Previous Card
                </button>
              )}
            </div>
          )}

          {phase === "reviewing" && (
            <div className="flex justify-center">
              <div className="w-12 h-12 rounded-xl bg-[var(--color-pastel-peach)] flex items-center justify-center">
                <Spinner size="md" />
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
