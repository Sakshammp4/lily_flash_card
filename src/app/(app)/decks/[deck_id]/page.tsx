"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";

// ── Types ────────────────────────────────────────────────────────────────────

interface Card {
  id: string;
  question: string;
  answer: string;
  difficulty: string;
  tags: string[];
  example?: string;
  analogy?: string;
  hint?: string;
  common_mistake?: string;
}

interface DeckDetail {
  id: string;
  title: string;
  card_count: number;
  cards: Card[];
}

interface DeckStats {
  total_cards: number;
  new_cards: number;
  mastered: number;
  shaky: number;
  due_today: number;
  not_due: number;
  retention_rate: number;
}

interface ActiveSession {
  has_active: boolean;
  session_id: string | null;
  cards_done: number;
}

// ── Stat card ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  bg,
}: {
  label: string;
  value: number | string;
  bg: string;
}) {
  return (
    <div className={`rounded-xl px-5 py-4 border border-[var(--color-border-subtle)] ${bg}`}>
      <p className="text-2xl font-black text-[var(--color-text-primary)] font-mono">
        {value}
      </p>
      <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-muted)] mt-0.5">
        {label}
      </p>
    </div>
  );
}

// ── Difficulty badge ─────────────────────────────────────────────────────────

const DIFFICULTY_STYLES: Record<string, string> = {
  easy:   "bg-green-100 text-green-700",
  medium: "bg-orange-100 text-orange-700",
  hard:   "bg-red-100 text-red-700",
};

function DifficultyBadge({ level }: { level: string }) {
  const style = DIFFICULTY_STYLES[level?.toLowerCase()] ?? "bg-gray-100 text-gray-600";
  return (
    <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${style}`}>
      {level}
    </span>
  );
}

// ── Expandable card item ─────────────────────────────────────────────────────

function CardItem({ card }: { card: Card }) {
  const [expanded, setExpanded] = useState(false);

  const extras = [
    { label: "Example", value: card.example },
    { label: "Hint", value: card.hint },
    { label: "Analogy", value: card.analogy },
    { label: "Common Mistake", value: card.common_mistake },
  ].filter((e) => e.value);

  return (
    <div className={`card card-hover transition-all ${expanded ? "border-l-[3px] border-l-[var(--color-brand-yellow)]" : ""}`}>
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-left p-5"
      >
        {/* Top row: tags + difficulty */}
        <div className="flex items-center gap-2 flex-wrap mb-3">
          {card.tags?.map((tag) => (
            <span
              key={tag}
              className="text-[10px] font-mono uppercase tracking-widest bg-[var(--color-canvas)] border border-[var(--color-border-subtle)] px-2 py-0.5 rounded-full text-[var(--color-text-muted)]"
            >
              {tag}
            </span>
          ))}
          <div className="ml-auto">
            <DifficultyBadge level={card.difficulty} />
          </div>
        </div>

        {/* Question */}
        <p className="text-sm font-semibold text-[var(--color-text-primary)] leading-relaxed">
          {card.question}
        </p>

        {/* Expand toggle */}
        <p className="text-xs text-[var(--color-brand-yellow)] font-bold mt-3 flex items-center gap-1">
          <span className={`inline-block transition-transform ${expanded ? "rotate-90" : ""}`}>▶</span>
          {expanded ? "Hide Answer" : "Show Answer"}
        </p>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="px-5 pb-5 border-t border-[var(--color-border-subtle)]">
          {/* Answer */}
          <div className="mt-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1">
              Answer
            </p>
            <p className="text-sm text-[var(--color-text-primary)] leading-relaxed">
              {card.answer}
            </p>
          </div>

          {/* Extras */}
          {extras.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-3">
              {extras.map(({ label, value }) => (
                <div key={label} className="bg-[var(--color-canvas)] rounded-lg px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-0.5">
                    {label}
                  </p>
                  <p className="text-xs text-[var(--color-text-primary)] leading-relaxed">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function DeckPage() {
  const { deck_id } = useParams<{ deck_id: string }>();
  const router = useRouter();

  const [deck, setDeck] = useState<DeckDetail | null>(null);
  const [stats, setStats] = useState<DeckStats | null>(null);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    Promise.allSettled([
      api.get<DeckDetail>(`/decks/${deck_id}`, { signal: controller.signal }),
      api.get<DeckStats>(`/decks/${deck_id}/stats`, { signal: controller.signal }),
      api.get<ActiveSession>(`/sessions/active/${deck_id}`, { signal: controller.signal }),
    ]).then(([deckResult, statsResult, activeResult]) => {
      if (controller.signal.aborted) return;
      if (deckResult.status === "rejected") {
        setError("Could not load deck. It may have been deleted.");
      } else {
        setDeck(deckResult.value.data);
      }
      if (statsResult.status === "fulfilled") setStats(statsResult.value.data);
      if (activeResult.status === "fulfilled") setActiveSession(activeResult.value.data);
      setLoading(false);
    });

    return () => controller.abort();
  }, [deck_id]);

  // ── Loading ──
  if (loading) {
    return (
      <div className="p-8">
        <div className="h-8 w-48 bg-white/60 rounded-lg animate-pulse mb-3" />
        <div className="h-5 w-32 bg-white/40 rounded animate-pulse mb-8" />
        <div className="grid grid-cols-4 gap-4 mb-8">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-white/60 animate-pulse" />
          ))}
        </div>
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white/60 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  // ── Error ──
  if (error || !deck) {
    return (
      <div className="p-8">
        <p className="text-sm text-[var(--color-accent-red)]">{error || "Deck not found."}</p>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-4xl">

      {/* Header */}
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)] mb-1">
            Deck · {deck.card_count} cards
          </p>
          <h1 className="text-3xl font-bold text-[var(--color-text-primary)]">
            {deck.title}
          </h1>
        </div>
        {activeSession?.has_active ? (
          <div className="flex flex-col items-end gap-2 shrink-0">
            <button
              onClick={() => router.push(`/decks/${deck_id}/session`)}
              className="btn-primary text-sm flex items-center gap-2"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              Resume Session
            </button>
            <button
              onClick={async () => {
                await api.post("/sessions/start", { deck_id, force_new: true });
                router.push(`/decks/${deck_id}/session`);
              }}
              className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors"
            >
              Start Fresh instead
            </button>
          </div>
        ) : (
          <button
            onClick={() => router.push(`/decks/${deck_id}/session`)}
            className="btn-primary shrink-0 text-sm"
          >
            Start Session
          </button>
        )}
      </div>

      {/* Stats bar */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          <StatCard label="Mastered"  value={stats.mastered}   bg="bg-[var(--color-pastel-blue)]" />
          <StatCard label="Shaky"     value={stats.shaky}      bg="bg-[var(--color-pastel-peach)]" />
          <StatCard label="Due Today" value={stats.due_today}  bg="bg-[var(--color-pastel-pink)]" />
          <StatCard label="New"       value={stats.new_cards}  bg="bg-white" />
        </div>
      )}

      {/* Retention rate */}
      {stats && stats.retention_rate > 0 && (
        <div className="mb-6 flex items-center gap-3">
          <div className="flex-1 h-2 bg-[var(--color-border-subtle)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--color-brand-yellow)] rounded-full transition-all"
              style={{ width: `${stats.retention_rate}%` }}
            />
          </div>
          <p className="text-xs font-mono font-bold text-[var(--color-text-muted)] shrink-0">
            {stats.retention_rate}% retention
          </p>
        </div>
      )}

      {/* Card list */}
      <div className="flex flex-col gap-3">
        {deck.cards.length === 0 ? (
          <div className="card p-10 text-center">
            <p className="text-4xl mb-3">∑</p>
            <p className="text-sm text-[var(--color-text-muted)]">
              No cards in this deck yet.
            </p>
          </div>
        ) : (
          deck.cards.map((card) => <CardItem key={card.id} card={card} />)
        )}
      </div>

    </div>
  );
}
