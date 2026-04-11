"use client";

import { useEffect, useState, useRef, FormEvent } from "react";
import { useRouter } from "next/navigation";
import api, { getApiError } from "@/lib/api";
import Spinner from "@/components/Spinner";
import { useAuth } from "@/contexts/AuthContext";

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

function IconUser({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function IconClose({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconEdit({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function IconLogout({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

// ── Profile constants ────────────────────────────────────────────────────────

const STREAMS = ["Science", "Commerce", "Arts", "Engineering", "Other"];

const SUBJECT_SUGGESTIONS = [
  "Mathematics", "Physics", "Chemistry", "Biology",
  "History", "Geography", "Economics", "Accountancy",
  "Computer Science", "English", "Political Science",
];

const WEAK_AREA_SUGGESTIONS = [
  "Algebra", "Calculus", "Trigonometry", "Organic Chemistry",
  "Electromagnetism", "Thermodynamics", "Genetics", "Cell Biology",
  "Macroeconomics", "Statistics", "Integration", "Probability",
];

// ── Profile sub-components ───────────────────────────────────────────────────

function PillToggle({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 rounded-lg border-2 text-xs font-bold transition-all duration-150 ${
        selected
          ? "bg-[var(--color-brand-yellow)] border-[var(--color-brand-black)] text-[var(--color-brand-black)] shadow-[2px_2px_0_0_#111]"
          : "bg-white border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:border-[var(--color-brand-black)] hover:text-[var(--color-text-primary)]"
      }`}
    >
      {label}
    </button>
  );
}

function TagInput({ tags, suggestions, placeholder, onChange }: {
  tags: string[];
  suggestions: string[];
  placeholder: string;
  onChange: (tags: string[]) => void;
}) {
  const [input, setInput] = useState("");

  function toggle(tag: string) {
    onChange(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]);
  }

  function addCustom() {
    const val = input.trim().slice(0, 50);
    if (val && !tags.includes(val) && tags.length < 20) onChange([...tags, val]);
    setInput("");
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <PillToggle key={s} label={s} selected={tags.includes(s)} onClick={() => toggle(s)} />
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
          placeholder={placeholder}
          className="flex-1 border border-[var(--color-border-dark)] rounded-lg px-3 py-2 text-sm bg-white text-[var(--color-text-primary)] placeholder:text-[var(--color-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-yellow)]"
        />
        <button type="button" onClick={addCustom} className="btn-secondary text-xs px-4">Add</button>
      </div>
      {tags.filter((t) => !suggestions.includes(t)).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.filter((t) => !suggestions.includes(t)).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onChange(tags.filter((x) => x !== t))}
              className="px-3 py-1.5 rounded-lg border-2 border-[var(--color-brand-black)] bg-[var(--color-brand-yellow)] text-[var(--color-brand-black)] text-xs font-bold shadow-[2px_2px_0_0_#111] flex items-center gap-1.5"
            >
              {t} <span className="text-[10px] opacity-60">×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Profile types ────────────────────────────────────────────────────────────

interface Profile {
  class_?: string;
  stream?: string;
  subjects?: string[];
  weak_areas?: string[];
  onboarding_complete?: boolean;
  email?: string;
}

// ── ProfileModal ─────────────────────────────────────────────────────────────

function ProfileModal({ onClose }: { onClose: () => void }) {
  const { logout } = useAuth();
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // Edit form state
  const [grade, setGrade] = useState("");
  const [stream, setStream] = useState("");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [weakAreas, setWeakAreas] = useState<string[]>([]);

  useEffect(() => {
    api.get<Profile>("/auth/me")
      .then(({ data }) => {
        setProfile(data);
        setGrade(data.class_ ?? "");
        setStream(data.stream ?? "");
        setSubjects(data.subjects ?? []);
        setWeakAreas(data.weak_areas ?? []);
      })
      .catch(() => setError("Could not load profile."));
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.patch("/auth/me", {
        class_: grade.trim().slice(0, 50),
        stream,
        subjects: subjects.slice(0, 20),
        weak_areas: weakAreas.slice(0, 20),
      });
      setProfile((p) => p ? { ...p, class_: grade.trim(), stream, subjects, weak_areas: weakAreas } : p);
      setEditing(false);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
    } catch (err) {
      setError(getApiError(err, "Could not save profile. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-start justify-end z-50 p-4 sm:p-6 animate-fade-in"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-sm bg-[var(--color-canvas)] border-2 border-[var(--color-brand-black)] rounded-2xl shadow-[6px_6px_0_0_#111] animate-slide-in flex flex-col max-h-[calc(100vh-3rem)] overflow-hidden mt-2">

        {/* Modal header */}
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[var(--color-brand-black)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[var(--color-brand-black)] flex items-center justify-center shrink-0">
              <IconUser className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-[var(--color-text-primary)]">Your Profile</p>
              {profile?.email && (
                <p className="text-[10px] text-[var(--color-text-muted)] font-mono truncate max-w-[160px]">{profile.email}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            {!editing && (
              <button
                onClick={() => setEditing(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold rounded-lg border-2 border-[var(--color-brand-black)] bg-white hover:bg-[var(--color-brand-yellow)] transition-colors shadow-[2px_2px_0_0_#111]"
              >
                <IconEdit className="w-3 h-3" />
                Edit
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-brand-black)] hover:bg-black/5 rounded-lg transition-colors ml-1"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">

          {!profile && !error && (
            <div className="flex items-center justify-center py-12">
              <Spinner size="lg" />
            </div>
          )}

          {error && (
            <div className="bg-red-50 border-2 border-red-400 rounded-xl px-4 py-3 text-sm text-red-700 mb-4">{error}</div>
          )}

          {success && (
            <div className="bg-green-50 border-2 border-green-400 rounded-xl px-4 py-3 text-sm text-green-700 mb-4 font-semibold">
              Profile saved!
            </div>
          )}

          {profile && !editing && (
            <div className="flex flex-col gap-5">
              {/* Grade */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1">Grade / Class</p>
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {profile.class_ || <span className="text-[var(--color-text-subtle)] font-normal italic">Not set</span>}
                </p>
              </div>

              {/* Stream */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1.5">Stream</p>
                {profile.stream
                  ? <span className="inline-block bg-[var(--color-brand-yellow)] border-2 border-[var(--color-brand-black)] text-[var(--color-brand-black)] text-xs font-bold px-3 py-1.5 rounded-lg shadow-[2px_2px_0_0_#111]">{profile.stream}</span>
                  : <p className="text-sm text-[var(--color-text-subtle)] italic">Not set</p>
                }
              </div>

              {/* Subjects */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1.5">Subjects</p>
                {(profile.subjects?.length ?? 0) > 0
                  ? <div className="flex flex-wrap gap-1.5">{profile.subjects!.map((s) => <span key={s} className="topic-tag">{s}</span>)}</div>
                  : <p className="text-sm text-[var(--color-text-subtle)] italic">None added</p>
                }
              </div>

              {/* Weak areas */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1.5">Weak Areas</p>
                {(profile.weak_areas?.length ?? 0) > 0
                  ? <div className="flex flex-wrap gap-1.5">{profile.weak_areas!.map((s) => <span key={s} className="topic-tag topic-tag-weak">{s}</span>)}</div>
                  : <p className="text-sm text-[var(--color-text-subtle)] italic">None added</p>
                }
              </div>
            </div>
          )}

          {profile && editing && (
            <form id="profile-form" onSubmit={handleSave} className="flex flex-col gap-5">
              {/* Grade */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-primary)]">Grade / Class</label>
                <input
                  type="text"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  placeholder="e.g. Class 12, Year 2"
                  className="border border-[var(--color-border-dark)] rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-yellow)]"
                />
              </div>

              {/* Stream */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-primary)]">Stream</label>
                <div className="flex flex-wrap gap-1.5">
                  {STREAMS.map((s) => (
                    <PillToggle key={s} label={s} selected={stream === s} onClick={() => setStream(stream === s ? "" : s)} />
                  ))}
                </div>
              </div>

              {/* Subjects */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-primary)]">Subjects</label>
                <TagInput tags={subjects} suggestions={SUBJECT_SUGGESTIONS} placeholder="Add a subject..." onChange={setSubjects} />
              </div>

              {/* Weak areas */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-primary)]">Weak Areas</label>
                <TagInput tags={weakAreas} suggestions={WEAK_AREA_SUGGESTIONS} placeholder="Add a topic..." onChange={setWeakAreas} />
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t-2 border-[var(--color-brand-black)] flex flex-col gap-2 shrink-0 bg-white">
          {editing ? (
            <div className="flex gap-2">
              <button
                type="submit"
                form="profile-form"
                disabled={saving}
                className="btn-primary flex-1 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? <><Spinner size="sm" /> Saving…</> : "Save Changes"}
              </button>
              <button
                type="button"
                onClick={() => { setEditing(false); setError(""); }}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={handleLogout}
              className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl border-2 border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:border-red-400 hover:text-red-500 hover:bg-red-50 transition-all text-xs font-bold uppercase tracking-widest"
            >
              <IconLogout className="w-4 h-4" />
              Log out
            </button>
          )}
        </div>

      </div>
    </div>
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
  const [profileOpen, setProfileOpen] = useState(false);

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
      <div className="dashboard-header animate-slide-in flex items-start justify-between gap-4">
        <div>
          <p className="section-label">Overview</p>
          <h1 className="greeting">
            {greeting}
            <IconHand className="greeting-icon" />
          </h1>
        </div>

        {/* Profile avatar — black round button, top right */}
        <button
          onClick={() => setProfileOpen(true)}
          className="shrink-0 w-10 h-10 rounded-full bg-[var(--color-brand-black)] flex items-center justify-center shadow-[3px_3px_0_0_rgba(0,0,0,0.2)] hover:shadow-[4px_4px_0_0_var(--color-brand-yellow)] hover:scale-105 transition-all mt-1 border-2 border-[var(--color-brand-black)]"
          aria-label="View profile"
        >
          <IconUser className="w-5 h-5 text-white" />
        </button>
      </div>

      {profileOpen && <ProfileModal onClose={() => setProfileOpen(false)} />}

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
