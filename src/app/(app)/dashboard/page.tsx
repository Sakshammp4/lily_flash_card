"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import Spinner from "@/components/Spinner";

// ── Types ────────────────────────────────────────────────────────────────────

interface DailyReview {
  date: string;
  count: number;
}

interface Report {
  week_start: string;
  cards_reviewed: number;
  retention_pct: number;
  current_streak: number;
  total_points: number;
  weakest_topics: string[];
  strongest_topics: string[];
  daily_reviews: DailyReview[];
}

interface Deck {
  id: string;
  title: string;
  card_count: number;
}

interface DeckStats {
  due_today: number;
}

interface DueDeck {
  id: string;
  title: string;
  due_today: number;
}

// ── Sub-components ───────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  bg,
  icon,
}: {
  label: string;
  value: string | number;
  bg: string;
  icon: string;
}) {
  return (
    <div className={`rounded-xl px-5 py-5 border border-[var(--color-border-subtle)] ${bg}`}>
      <p className="text-2xl mb-1 select-none">{icon}</p>
      <p className="text-3xl font-black font-mono text-[var(--color-text-primary)]">{value}</p>
      <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-muted)] mt-1">
        {label}
      </p>
    </div>
  );
}

function BarChart({ data }: { data: DailyReview[] }) {
  if (data.length === 0) {
    return (
      <p className="text-xs text-[var(--color-text-muted)] py-4">
        No review activity this week.
      </p>
    );
  }

  const max = Math.max(...data.map((d) => d.count), 1);

  // Fill missing days with 0 so we always show 7 bars
  const days: DailyReview[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const found = data.find((r) => r.date === key);
    days.push({ date: key, count: found?.count ?? 0 });
  }

  return (
    <div className="flex items-end gap-2 h-28 w-full">
      {days.map(({ date, count }) => {
        const pct = Math.round((count / max) * 100);
        const label = new Date(date + "T00:00:00").toLocaleDateString("en", {
          weekday: "short",
        });
        return (
          <div key={date} className="flex flex-col items-center gap-1 flex-1">
            <span className="text-[10px] font-mono text-[var(--color-text-muted)]">
              {count > 0 ? count : ""}
            </span>
            <div className="w-full flex items-end" style={{ height: "72px" }}>
              <div
                className="w-full rounded-t-sm bg-[var(--color-brand-yellow)] transition-all"
                style={{ height: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
              />
            </div>
            <span className="text-[10px] font-mono text-[var(--color-text-muted)]">
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TopicTags({
  topics,
  variant,
}: {
  topics: string[];
  variant: "weak" | "strong";
}) {
  if (topics.length === 0) {
    return (
      <p className="text-xs text-[var(--color-text-muted)]">Not enough data yet.</p>
    );
  }
  const style =
    variant === "weak"
      ? "bg-red-50 text-red-700 border border-red-200"
      : "bg-green-50 text-green-700 border border-green-200";

  return (
    <div className="flex flex-wrap gap-2">
      {topics.map((t) => (
        <span
          key={t}
          className={`text-xs font-bold px-3 py-1 rounded-full ${style}`}
        >
          {t}
        </span>
      ))}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const router = useRouter();

  const [report, setReport] = useState<Report | null>(null);
  const [dueDecks, setDueDecks] = useState<DueDeck[]>([]);
  const [totalDecks, setTotalDecks] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        // Fetch report + deck list in parallel
        const [reportRes, decksRes] = await Promise.all([
          api.get<Report>("/users/me/report", { signal: controller.signal }),
          api.get<Deck[]>("/decks", { signal: controller.signal }),
        ]);

        if (controller.signal.aborted) return;
        setReport(reportRes.data);

        // Check due_today for each deck in parallel
        const decks = decksRes.data;
        setTotalDecks(decks.length);
        if (decks.length > 0) {
          const statsResults = await Promise.allSettled(
            decks.map((d) =>
              api.get<DeckStats>(`/decks/${d.id}/stats`, {
                signal: controller.signal,
              })
            )
          );

          if (controller.signal.aborted) return;

          const due: DueDeck[] = [];
          statsResults.forEach((result, i) => {
            if (
              result.status === "fulfilled" &&
              result.value.data.due_today > 0
            ) {
              due.push({
                id: decks[i].id,
                title: decks[i].title,
                due_today: result.value.data.due_today,
              });
            }
          });
          setDueDecks(due);
        }
      } catch {
        // silently ignore — dashboard degrades gracefully
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, []);

  // ── Loading ──
  if (loading) {
    return (
      <div className="p-8">
        <div className="h-8 w-40 bg-white/60 rounded-lg animate-pulse mb-8" />
        <div className="grid grid-cols-4 gap-4 mb-8">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white/60 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-6">
          <div className="h-48 rounded-xl bg-white/60 animate-pulse" />
          <div className="h-48 rounded-xl bg-white/60 animate-pulse" />
        </div>
      </div>
    );
  }

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="p-8 max-w-5xl">

      {/* Header */}
      <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)] mb-1">
        Overview
      </p>
      <h1 className="text-3xl font-bold text-[var(--color-text-primary)] mb-8">
        {greeting} 👋
      </h1>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <StatCard
          icon="🔥"
          label="Day Streak"
          value={report?.current_streak ?? 0}
          bg="bg-[var(--color-pastel-peach)]"
        />
        <StatCard
          icon="⭐"
          label="Total Points"
          value={report?.total_points ?? 0}
          bg="bg-white"
        />
        <StatCard
          icon="📊"
          label="Retention"
          value={report ? `${report.retention_pct}%` : "—"}
          bg="bg-[var(--color-pastel-blue)]"
        />
        <StatCard
          icon="📚"
          label="Cards This Week"
          value={report?.cards_reviewed ?? 0}
          bg="bg-[var(--color-pastel-pink)]"
        />
      </div>

      {/* Chart + Topics row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">

        {/* Bar chart */}
        <div className="card p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-4">
            Daily Reviews — Last 7 Days
          </p>
          <BarChart data={report?.daily_reviews ?? []} />
        </div>

        {/* Topics */}
        <div className="card p-6 flex flex-col gap-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-2">
              Weakest Topics
            </p>
            <TopicTags topics={report?.weakest_topics ?? []} variant="weak" />
          </div>
          <div className="border-t border-[var(--color-border-subtle)]" />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-2">
              Strongest Topics
            </p>
            <TopicTags topics={report?.strongest_topics ?? []} variant="strong" />
          </div>
        </div>
      </div>

      {/* Zero-decks hero — shown when user has no decks yet */}
      {totalDecks === 0 && (
        <div className="card p-10 text-center mb-8">
          {/* Simple SVG illustration */}
          <div className="flex justify-center mb-6">
            <svg width="80" height="80" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="8" y="20" width="52" height="40" rx="6" fill="#F5F0E8" stroke="#111111" strokeWidth="2"/>
              <rect x="16" y="12" width="52" height="40" rx="6" fill="#BFE3F5" stroke="#111111" strokeWidth="2"/>
              <rect x="24" y="4" width="52" height="40" rx="6" fill="white" stroke="#111111" strokeWidth="2"/>
              <line x1="34" y1="18" x2="66" y2="18" stroke="#D4A017" strokeWidth="2.5" strokeLinecap="round"/>
              <line x1="34" y1="26" x2="60" y2="26" stroke="#D6D0C4" strokeWidth="2" strokeLinecap="round"/>
              <line x1="34" y1="32" x2="56" y2="32" stroke="#D6D0C4" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </div>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)] mb-2">
            No decks yet
          </h2>
          <p className="text-sm text-[var(--color-text-muted)] mb-6 max-w-xs mx-auto">
            Upload a math PDF to generate your first flashcard deck using spaced repetition.
          </p>
          <button
            onClick={() => router.push("/dashboard?upload=1")}
            className="btn-primary px-8"
          >
            Upload your first PDF
          </button>
        </div>
      )}

      {/* Due today */}
      {totalDecks > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-3">
            Due Today
          </p>

          {dueDecks.length === 0 ? (
            <div className="card p-8 text-center">
              <p className="text-3xl mb-2 select-none">✓</p>
              <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-1">
                All caught up!
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">
                No cards due right now. Upload a new PDF or come back tomorrow.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dueDecks.map((deck) => (
                <div key={deck.id} className="card card-hover p-5 flex flex-col gap-3">
                  <div>
                    <p className="text-sm font-bold text-[var(--color-text-primary)] truncate">
                      {deck.title}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)] mt-0.5 font-mono">
                      {deck.due_today} card{deck.due_today !== 1 ? "s" : ""} due
                    </p>
                  </div>
                  <button
                    onClick={() => router.push(`/decks/${deck.id}/session`)}
                    className="btn-primary text-xs w-full"
                  >
                    Study Now
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );
}
