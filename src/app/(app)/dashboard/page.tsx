"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import Spinner from "@/components/Spinner";

// ── Animated Number Component ───────────────────────────────────────────────

function AnimatedNumber({ value, suffix = "" }: { value: number; suffix?: string }) {
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef<number | null>(null);
  
  useEffect(() => {
    // Always animate from 0 on first load or when value changes
    if (prevValueRef.current !== value) {
      const duration = 800;
      const steps = 30;
      const stepDuration = duration / steps;
      const startValue = prevValueRef.current === null ? 0 : displayValue;
      const diff = value - startValue;
      let step = 0;
      
      const timer = setInterval(() => {
        step++;
        const progress = step / steps;
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = startValue + diff * eased;
        
        if (step >= steps) {
          setDisplayValue(value);
          clearInterval(timer);
        } else {
          setDisplayValue(Math.round(current));
        }
      }, stepDuration);
      
      prevValueRef.current = value;
      return () => clearInterval(timer);
    }
  }, [value]);
  
  return <span>{displayValue}{suffix}</span>;
}

// ── Geometric Icons ──────────────────────────────────────────────────────────

function IconFlame({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5">
      <path d="M12 3C8 6 6 9 6 12C6 15 8 18 12 21C16 18 18 15 18 12C18 9 16 6 12 3Z" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 8C10 10 9 11.5 9 13C9 14.5 10 16 12 18C14 16 15 14.5 15 13C15 11.5 14 10 12 8Z" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function IconStar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function IconChart({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="3" width="18" height="18" rx="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8 17V12" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 17V8" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M16 17V14" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function IconStack({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="6" width="16" height="4" rx="1" strokeLinecap="round" strokeLinejoin="round"/>
      <rect x="4" y="12" width="16" height="4" rx="1" strokeLinecap="round" strokeLinejoin="round"/>
      <rect x="6" y="18" width="12" height="2" rx="1" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function IconHand({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5">
      <path d="M18 11V6C18 5 17 4 16 4C15 4 14 5 14 6V11" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M14 10V4C14 3 13 2 12 2C11 2 10 3 10 4V10" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M10 10.5V8C10 7 9 6 8 6C7 6 6 7 6 8V14" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M20 12C20 11 19 10 18 10H16L14 11H10L8 10H6C4 10 3 12 3 14C3 17 5 20 8 22H16C19 20 21 17 21 14C21 13 20.5 12.5 20 12Z" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function IconCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2">
      <polyline points="20 6 9 17 4 12" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function IconWave({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5">
      <path d="M2 12C4 10 6 10 8 12C10 14 12 14 14 12C16 10 18 10 20 12C22 14 22 14 22 14" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M2 16C4 14 6 14 8 16C10 18 12 18 14 16C16 14 18 14 20 16C22 18 22 18 22 18" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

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
  rawValue,
  bg,
  icon: Icon,
  iconColor,
  delay,
  suffix = "",
}: {
  label: string;
  value: string | number;
  rawValue: number;
  bg: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  delay: number;
  suffix?: string;
}) {
  return (
    <div className={`stat-card ${bg} animate-fade-in-up`} style={{ animationDelay: `${delay}ms` }}>
      <div className={`stat-icon ${iconColor}`}>
        <Icon className="w-5 h-5" />
      </div>
      <p className="stat-value">
        <AnimatedNumber value={rawValue} suffix={suffix} />
      </p>
      <p className="stat-label">{label}</p>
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
    <div className="flex items-end gap-3 h-32 w-full">
      {days.map(({ date, count }) => {
        const pct = Math.round((count / max) * 100);
        const label = new Date(date + "T00:00:00").toLocaleDateString("en", {
          weekday: "short",
        });
        const isToday = date === new Date().toISOString().slice(0, 10);
        return (
          <div key={date} className="flex flex-col items-center gap-2 flex-1">
            <span className={`text-[10px] font-mono ${count > 0 ? 'text-[var(--color-text-primary)] font-bold' : 'text-[var(--color-text-muted)]'}`}>
              {count > 0 ? count : ""}
            </span>
            <div className="w-full flex items-end" style={{ height: "80px" }}>
              <div
                className={`w-full rounded-t-md animate-bar-grow ${isToday ? 'bg-[var(--color-brand-black)]' : 'bg-[var(--color-brand-yellow)]'}`}
                style={{ 
                  height: `${Math.max(pct, count > 0 ? 6 : 0)}%`,
                  animationDelay: `${300 + (6 - days.indexOf({date, count} as DailyReview)) * 50}ms`
                }}
              />
            </div>
            <span className={`text-[10px] font-mono ${isToday ? 'text-[var(--color-brand-black)] font-bold' : 'text-[var(--color-text-muted)]'}`}>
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
      ? "topic-tag-weak"
      : "topic-tag-strong";

  return (
    <div className="flex flex-wrap gap-2">
      {topics.map((t) => (
        <span key={t} className={`topic-tag ${style}`}>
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
      <div className="dashboard-container">
        <div className="dashboard-header">
          <div className="skeleton-label" />
          <div className="skeleton-title" />
        </div>
        <div className="stats-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-card" />
          ))}
        </div>
        <div className="dashboard-grid">
          <div className="skeleton-large" />
          <div className="skeleton-large" />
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
    <div className="dashboard-container animate-fade-in">

      {/* Header */}
      <div className="dashboard-header animate-slide-in">
        <p className="section-label">Overview</p>
        <h1 className="greeting">
          {greeting}
          <IconHand className="greeting-icon" />
        </h1>
      </div>

      {/* Stat cards */}
      <div className="stats-grid">
        <StatCard
          icon={IconFlame}
          label="Day Streak"
          value={report?.current_streak ?? 0}
          rawValue={report?.current_streak ?? 0}
          bg="stat-peach"
          iconColor="icon-amber"
          delay={100}
        />
        <StatCard
          icon={IconStar}
          label="Total Points"
          value={report?.total_points ?? 0}
          rawValue={report?.total_points ?? 0}
          bg="stat-white"
          iconColor="icon-yellow"
          delay={200}
        />
        <StatCard
          icon={IconChart}
          label="Retention"
          value={report ? `${report.retention_pct}%` : "—"}
          rawValue={report?.retention_pct ?? 0}
          bg="stat-blue"
          iconColor="icon-blue"
          delay={300}
          suffix="%"
        />
        <StatCard
          icon={IconStack}
          label="Cards This Week"
          value={report?.cards_reviewed ?? 0}
          rawValue={report?.cards_reviewed ?? 0}
          bg="stat-pink"
          iconColor="icon-rose"
          delay={400}
        />
      </div>

      {/* Chart + Topics row */}
      <div className="dashboard-grid">

        {/* Bar chart */}
        <div className="dash-card animate-fade-in-up delay-300">
          <div className="card-header">
            <IconWave className="card-header-icon" />
            <p className="card-title">Daily Reviews — Last 7 Days</p>
          </div>
          <BarChart data={report?.daily_reviews ?? []} />
        </div>

        {/* Topics */}
        <div className="dash-card animate-fade-in-up delay-400">
          <div className="topics-section">
            <div className="topics-header">
              <svg viewBox="0 0 24 24" fill="none" className="topics-icon weak" stroke="currentColor" strokeWidth="1.5">
                <polygon points="12 2 15.5 8.5 22 9.5 17 14.5 18.5 21 12 17.5 5.5 21 7 14.5 2 9.5 8.5 8.5 12 2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <p className="card-title">Weakest Topics</p>
            </div>
            <TopicTags topics={report?.weakest_topics ?? []} variant="weak" />
          </div>
          <div className="topics-divider" />
          <div className="topics-section">
            <div className="topics-header">
              <svg viewBox="0 0 24 24" fill="none" className="topics-icon strong" stroke="currentColor" strokeWidth="1.5">
                <polygon points="12 2 15.5 8.5 22 9.5 17 14.5 18.5 21 12 17.5 5.5 21 7 14.5 2 9.5 8.5 8.5 12 2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M12 6V12" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M12 16V16.01" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <p className="card-title">Strongest Topics</p>
            </div>
            <TopicTags topics={report?.strongest_topics ?? []} variant="strong" />
          </div>
        </div>
      </div>

      {/* Zero-decks hero — shown when user has no decks yet */}
      {totalDecks === 0 && (
        <div className="empty-state animate-scale-in delay-500">
          {/* Geometric cards illustration */}
          <div className="empty-illustration">
            <svg width="80" height="80" viewBox="0 0 80 80" fill="none">
              <rect x="8" y="20" width="52" height="40" rx="6" fill="#F5D5B0" stroke="#111111" strokeWidth="2"/>
              <rect x="16" y="12" width="52" height="40" rx="6" fill="#BFE3F5" stroke="#111111" strokeWidth="2"/>
              <rect x="24" y="4" width="52" height="40" rx="6" fill="#FFFFFF" stroke="#111111" strokeWidth="2"/>
              <line x1="34" y1="18" x2="66" y2="18" stroke="#111111" strokeWidth="2" strokeLinecap="round"/>
              <line x1="34" y1="26" x2="60" y2="26" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round"/>
              <line x1="34" y1="32" x2="56" y2="32" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </div>
          <h2 className="empty-title">No decks yet</h2>
          <p className="empty-subtitle">
            Upload a math PDF to generate your first flashcard deck using spaced repetition.
          </p>
          <button
            onClick={() => router.push("/dashboard?upload=1")}
            className="btn-primary"
          >
            Upload your first PDF
          </button>
        </div>
      )}

      {/* Due today */}
      {totalDecks > 0 && (
        <div className="due-section animate-fade-in-up delay-500">
          <p className="section-label">Due Today</p>

          {dueDecks.length === 0 ? (
            <div className="caught-up-card animate-scale-in">
              <div className="caught-up-icon">
                <IconCheck className="w-6 h-6" />
              </div>
              <p className="caught-up-title">All caught up!</p>
              <p className="caught-up-subtitle">
                No cards due right now. Upload a new PDF or come back tomorrow.
              </p>
            </div>
          ) : (
            <div className="due-decks-grid">
              {dueDecks.map((deck, index) => (
                <div 
                  key={deck.id} 
                  className="due-deck-card animate-fade-in-up"
                  style={{ animationDelay: `${600 + index * 100}ms` }}
                >
                  <div className="due-deck-info">
                    <p className="due-deck-title">{deck.title}</p>
                    <p className="due-deck-count">
                      {deck.due_today} card{deck.due_today !== 1 ? "s" : ""} due
                    </p>
                  </div>
                  <button
                    onClick={() => router.push(`/decks/${deck.id}/session`)}
                    className="btn-primary btn-full"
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
