"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import api, { getApiError } from "@/lib/api";
import Logo from "@/components/Logo";
import Spinner from "@/components/Spinner";
import ErrorAlert from "@/components/ErrorAlert";

// ── Suggested options ────────────────────────────────────────────────────────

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

// ── Pill toggle ───────────────────────────────────────────────────────────────

function PillToggle({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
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

// ── Tag input (custom entries) ─────────────────────────────────────────────────

function TagInput({
  tags,
  suggestions,
  placeholder,
  onChange,
}: {
  tags: string[];
  suggestions: string[];
  placeholder: string;
  onChange: (tags: string[]) => void;
}) {
  const [input, setInput] = useState("");

  function toggle(tag: string) {
    if (tags.includes(tag)) {
      onChange(tags.filter((t) => t !== tag));
    } else {
      onChange([...tags, tag]);
    }
  }

  function addCustom() {
    const val = input.trim().slice(0, 50);  // cap individual tag length
    if (val && !tags.includes(val) && tags.length < 20) {
      onChange([...tags, val]);
    }
    setInput("");
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Suggestions */}
      <div className="flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <PillToggle key={s} label={s} selected={tags.includes(s)} onClick={() => toggle(s)} />
        ))}
      </div>

      {/* Custom input */}
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
          placeholder={placeholder}
          className="flex-1 border border-[var(--color-border-dark)] rounded-lg px-3 py-2 text-sm bg-white text-[var(--color-text-primary)] placeholder:text-[var(--color-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-yellow)]"
        />
        <button
          type="button"
          onClick={addCustom}
          className="btn-secondary text-xs px-4"
        >
          Add
        </button>
      </div>

      {/* Selected custom tags */}
      {tags.filter((t) => !suggestions.includes(t)).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tags.filter((t) => !suggestions.includes(t)).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onChange(tags.filter((x) => x !== t))}
              className="px-3 py-1.5 rounded-lg border-2 border-[var(--color-brand-black)] bg-[var(--color-brand-yellow)] text-[var(--color-brand-black)] text-xs font-bold shadow-[2px_2px_0_0_#111] flex items-center gap-1.5"
            >
              {t}
              <span className="text-[10px] opacity-60">×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const router = useRouter();

  const [grade, setGrade] = useState("");
  const [stream, setStream] = useState("");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [weakAreas, setWeakAreas] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  // If already onboarded, skip straight to dashboard
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) { router.replace("/login"); return; }

    api.get("/auth/me").then(({ data }) => {
      if (data.onboarding_complete) router.replace("/dashboard");
      else setChecking(false);
    }).catch(() => setChecking(false));
  }, [router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!grade.trim()) { setError("Please enter your grade or class."); return; }
    if (!stream) { setError("Please select your stream."); return; }
    setError("");
    setIsLoading(true);

    try {
      await api.patch("/auth/me", {
        class_: grade.trim().slice(0, 50),   // cap field length
        stream,
        subjects: subjects.slice(0, 20),      // max 20 subjects
        weak_areas: weakAreas.slice(0, 20),   // max 20 weak areas
        onboarding_complete: true,
      });
      router.replace("/dashboard");
    } catch (err) {
      setError(getApiError(err, "Could not save your profile. Please try again."));
    } finally {
      setIsLoading(false);
    }
  }

  if (checking) {
    return (
      <div className="grid-bg min-h-screen flex items-center justify-center">
        <div className="card p-8 flex flex-col items-center gap-3">
          <Spinner size="lg" />
          <p className="text-sm text-[var(--color-text-muted)] font-mono">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid-bg min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl animate-fade-in">

        <div className="mb-8">
          <Logo />
        </div>

        <div className="card p-8">
          <p className="section-label mb-1">Step 1 of 1</p>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)] mb-1">
            Tell us about yourself
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mb-8">
            We use this to personalize your flashcards. You can update it anytime from your profile.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-7">

            {/* Grade */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-primary)]">
                Grade / Class
              </label>
              <input
                type="text"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                placeholder="e.g. Class 12, Year 2, Grade 10"
                className="border border-[var(--color-border-dark)] rounded-lg px-4 py-2.5 text-sm bg-white text-[var(--color-text-primary)] placeholder:text-[var(--color-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-yellow)]"
              />
            </div>

            {/* Stream */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-primary)]">
                Stream
              </label>
              <div className="flex flex-wrap gap-2">
                {STREAMS.map((s) => (
                  <PillToggle
                    key={s}
                    label={s}
                    selected={stream === s}
                    onClick={() => setStream(stream === s ? "" : s)}
                  />
                ))}
              </div>
            </div>

            {/* Subjects */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-primary)]">
                Subjects
                <span className="normal-case font-normal text-[var(--color-text-muted)] ml-1">(select all that apply)</span>
              </label>
              <TagInput
                tags={subjects}
                suggestions={SUBJECT_SUGGESTIONS}
                placeholder="Add a subject..."
                onChange={setSubjects}
              />
            </div>

            {/* Weak areas */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-primary)]">
                Weak Areas
                <span className="normal-case font-normal text-[var(--color-text-muted)] ml-1">(optional — helps us prioritize harder cards)</span>
              </label>
              <TagInput
                tags={weakAreas}
                suggestions={WEAK_AREA_SUGGESTIONS}
                placeholder="Add a topic you struggle with..."
                onChange={setWeakAreas}
              />
            </div>

            <ErrorAlert message={error} />

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={isLoading}
                className="btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isLoading ? <><Spinner size="sm" /> Saving...</> : "Save & Continue"}
              </button>
              <button
                type="button"
                onClick={() => router.replace("/dashboard")}
                className="text-xs text-[var(--color-text-muted)] underline underline-offset-2 hover:text-[var(--color-text-primary)] transition-colors"
              >
                Skip for now
              </button>
            </div>

          </form>
        </div>

      </div>
    </div>
  );
}
