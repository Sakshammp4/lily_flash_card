"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";

// ── Step data (mirrored from HowItWorksModal) ─────────────────────────────────
const STEPS = [
  {
    bg: "var(--color-pastel-peach)",
    step: "01",
    title: "Upload PDF",
    body: "Drop notes. AI extracts key concepts. Auto-generates flashcards.",
    icon: (
      <svg width="40" height="40" viewBox="0 0 48 48" fill="none">
        <rect x="8" y="4" width="28" height="36" rx="3" fill="white" stroke="#111" strokeWidth="2" />
        <line x1="14" y1="13" x2="30" y2="13" stroke="#111" strokeWidth="2" strokeLinecap="round" />
        <line x1="14" y1="19" x2="30" y2="19" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="14" y1="25" x2="24" y2="25" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="37" cy="37" r="9" fill="#D4A017" stroke="#111" strokeWidth="2" />
        <path d="M37 31v12M31 37h12" stroke="#111" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    bg: "var(--color-pastel-blue)",
    step: "02",
    title: "Study & Rate",
    body: "Flip cards. Rate: Again, Hard, Good, Easy. Algorithm adapts.",
    icon: (
      <svg width="40" height="40" viewBox="0 0 48 48" fill="none">
        <rect x="6" y="10" width="36" height="28" rx="4" fill="white" stroke="#111" strokeWidth="2" />
        <text x="24" y="30" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#111">?</text>
        <rect x="6" y="40" width="7" height="5" rx="1.5" fill="#FEE2E2" stroke="#111" strokeWidth="1" />
        <rect x="15" y="40" width="7" height="5" rx="1.5" fill="#FEF3C7" stroke="#111" strokeWidth="1" />
        <rect x="24" y="40" width="7" height="5" rx="1.5" fill="#DCFCE7" stroke="#111" strokeWidth="1" />
        <rect x="33" y="40" width="7" height="5" rx="1.5" fill="#DBEAFE" stroke="#111" strokeWidth="1" />
      </svg>
    ),
  },
  {
    bg: "var(--color-pastel-pink)",
    step: "03",
    title: "Smart Review",
    body: "Spaced repetition. Easy cards: weeks. Hard cards: tomorrow.",
    icon: (
      <svg width="40" height="40" viewBox="0 0 48 48" fill="none">
        <rect x="6" y="10" width="36" height="30" rx="3" fill="white" stroke="#111" strokeWidth="2" />
        <line x1="6" y1="18" x2="42" y2="18" stroke="#111" strokeWidth="2" />
        <circle cx="16" cy="8" r="2.5" fill="white" stroke="#111" strokeWidth="2" />
        <circle cx="32" cy="8" r="2.5" fill="white" stroke="#111" strokeWidth="2" />
        <circle cx="14" cy="26" r="2" fill="#D4A017" />
        <circle cx="24" cy="30" r="2" fill="#D4A017" />
        <circle cx="36" cy="24" r="2" fill="#D4A017" />
        <path d="M14 26 Q19 22 24 30 Q30 36 36 24" stroke="#111" strokeWidth="1.5" strokeDasharray="2 2" fill="none" />
      </svg>
    ),
  },
];

// ── Geometric Icons (replacing emojis) ──────────────────────────────────────────

function IconLightbulb({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a6 6 0 0 0-6 6c0 2.5 1.5 4.5 3 6v2h6v-2c1.5-1.5 3-3.5 3-6a6 6 0 0 0-6-6Z" />
    </svg>
  );
}

function IconBeaker({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3v8.5a5 5 0 0 0 1.5 3.5 5 5 0 0 0 3 1.5 5 5 0 0 0 3-1.5 5 5 0 0 0 1.5-3.5V3" />
      <path d="M6 3h12" />
      <path d="M8 3l2.5 7h3L16 3" />
    </svg>
  );
}

function IconZap({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function IconTarget({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function IconBook({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    </svg>
  );
}

function IconSearch({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function IconBrain({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.46 2.5 2.5 0 0 1-2.46-2.46A2.5 2.5 0 0 1 2 12V6a4 4 0 0 1 4-4h2.5Z" />
      <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.46 2.5 2.5 0 0 0 2.46-2.46A2.5 2.5 0 0 0 22 12V6a4 4 0 0 0-4-4h-2.5Z" />
    </svg>
  );
}

// ── Mini flashcard mockup ─────────────────────────────────────────────────────
function FlashcardMockup() {
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="relative w-full max-w-lg mx-auto select-none">
      {/* Shadow card */}
      <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-[var(--color-brand-black)]" />
      {/* Main card */}
      <div
        className="relative rounded-2xl border-2 border-[var(--color-brand-black)] bg-[var(--color-brand-white)] p-7 cursor-pointer transition-all duration-200 hover:-translate-y-0.5"
        onClick={() => setFlipped((f) => !f)}
      >
        {/* Tags row */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex gap-2">
            <span className="border border-[var(--color-border-dark)] rounded-full px-3 py-0.5 text-xs font-mono">chemical reaction</span>
            <span className="border border-[var(--color-border-dark)] rounded-full px-3 py-0.5 text-xs font-mono">definition</span>
          </div>
          <span className="text-xs font-mono text-[var(--color-text-muted)] tracking-widest">EASY</span>
        </div>

        <p className="text-lg font-bold text-[var(--color-brand-black)] mb-4">
          What is a chemical reaction?
        </p>

        <div className={`transition-all duration-300 overflow-hidden ${flipped ? "opacity-100 max-h-96" : "opacity-0 max-h-0"}`}>
          <hr className="border-[var(--color-border-subtle)] mb-4" />
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1">ANSWER</p>
          <p className="text-base text-[var(--color-text-primary)] leading-relaxed mb-4">
            A chemical reaction is a process in which new substances with new properties are formed.
          </p>
          <div className="space-y-2">
            <div className="bg-[var(--color-canvas)] rounded-xl px-4 py-3">
              <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1">HINT</p>
              <p className="text-sm text-[var(--color-text-primary)]">Focus on what changes about the substances involved.</p>
            </div>
            <div className="bg-[var(--color-canvas)] rounded-xl px-4 py-3">
              <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1">EXAMPLE</p>
              <p className="text-sm text-[var(--color-text-primary)]">Magnesium + oxygen → magnesium oxide.</p>
            </div>
          </div>
        </div>

        {!flipped && (
          <p className="text-xs text-[var(--color-text-muted)] mt-2">Click to reveal answer</p>
        )}

        {/* Rating buttons */}
        {flipped && (
          <div className="grid grid-cols-4 gap-2 mt-5">
            {[
              { label: "Again", bg: "#FEE2E2", color: "#DC2626" },
              { label: "Hard",  bg: "#FEF3C7", color: "#D97706" },
              { label: "Good",  bg: "#DCFCE7", color: "#16A34A" },
              { label: "Easy",  bg: "#DBEAFE", color: "#2563EB" },
            ].map(({ label, bg, color }) => (
              <button
                key={label}
                style={{ backgroundColor: bg, color }}
                className="rounded-2xl py-3 text-sm font-bold border border-[var(--color-border-subtle)]"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Chat mockup ───────────────────────────────────────────────────────────────
function ChatMockup() {
  return (
    <div className="relative w-full max-w-lg mx-auto">
      <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-[var(--color-brand-black)]" />
      <div className="relative rounded-2xl border-2 border-[var(--color-brand-black)] bg-[var(--color-brand-white)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 bg-[var(--color-brand-yellow)] border-b-2 border-[var(--color-brand-black)]">
          <div className="flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--color-brand-black)]">Chat With Your Notes</span>
          </div>
        </div>

        {/* Messages */}
        <div className="p-4 space-y-3 bg-[var(--color-canvas)] min-h-[180px]">
          <div className="flex justify-end">
            <div className="bg-[var(--color-brand-black)] text-white rounded-2xl rounded-tr-sm px-4 py-2 text-sm max-w-[70%]">
              What causes photosynthesis?
            </div>
          </div>
          <div className="flex justify-start">
            <div className="bg-white border border-[var(--color-border-subtle)] rounded-2xl rounded-tl-sm px-4 py-2 text-sm max-w-[80%] text-[var(--color-text-primary)]">
              Photosynthesis is driven by sunlight. Chlorophyll in plant cells absorbs light energy and uses it to convert CO₂ and water into glucose and oxygen.
            </div>
          </div>
        </div>

        {/* Input */}
        <div className="flex items-center gap-2 px-4 py-3 border-t-2 border-[var(--color-brand-black)] bg-white">
          <div className="flex-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-canvas)] px-4 py-2 text-sm text-[var(--color-text-muted)]">
            Ask a question about this deck...
          </div>
          <button className="w-9 h-9 rounded-full bg-[var(--color-brand-yellow)] border-2 border-[var(--color-brand-black)] flex items-center justify-center">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Dashboard mockup ──────────────────────────────────────────────────────────
function DashboardMockup() {
  const stats = [
    { label: "Day Streak", value: "12", bg: "var(--color-pastel-peach)" },
    { label: "Total Points", value: "840", bg: "white" },
    { label: "Retention", value: "78%", bg: "var(--color-pastel-blue)" },
    { label: "Cards This Week", value: "64", bg: "var(--color-pastel-pink)" },
  ];
  return (
    <div className="relative w-full max-w-2xl mx-auto">
      <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-[var(--color-brand-black)]" />
      <div className="relative rounded-2xl border-2 border-[var(--color-brand-black)] bg-[var(--color-brand-white)] overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center gap-3 px-6 py-4 border-b-2 border-[var(--color-brand-black)]">
          <span className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)]">Overview</span>
        </div>
        <div className="p-6">
          <h3 className="text-xl font-black text-[var(--color-brand-black)] mb-4">Good afternoon</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {stats.map(({ label, value, bg }) => (
              <div
                key={label}
                style={{ backgroundColor: bg }}
                className="rounded-xl border-2 border-[var(--color-brand-black)] p-3"
              >
                <p className="text-2xl font-black text-[var(--color-brand-black)]">{value}</p>
                <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)] mt-1">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main landing page ─────────────────────────────────────────────────────────
export default function LandingPage() {
  return (
    <div className="grid-bg min-h-screen">

      {/* ── Nav ── */}
      <nav className="sticky top-0 z-40 border-b-2 border-[var(--color-brand-black)] bg-[var(--color-canvas)]/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          {/* Logo with avatar */}
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-[var(--color-brand-yellow)] border-2 border-[var(--color-brand-black)] flex items-center justify-center overflow-hidden">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#111" strokeWidth="1.5">
                <circle cx="12" cy="8" r="4" />
                <path d="M6 20c0-4 3-6 6-6s6 2 6 6" />
                <path d="M8 14l-2 3M16 14l2 3" />
              </svg>
            </div>
            <div className="flex items-center gap-0.5">
              <span className="text-lg font-black text-[var(--color-brand-black)] tracking-tight">LILY</span>
              <span className="text-lg font-black text-[var(--color-brand-yellow)] tracking-tight">FLASH</span>
            </div>
          </div>
          {/* Auth buttons - login on right */}
          <div className="flex items-center gap-2">
            <Link href="/register" className="btn-primary text-sm px-4 py-2">
              Get Started
            </Link>
            <Link href="/login" className="btn-secondary text-sm px-4 py-2">
              Log in
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="max-w-6xl mx-auto px-6 pt-20 pb-16 text-center">
        <div className="inline-flex items-center gap-2 bg-[var(--color-pastel-peach)] border-2 border-[var(--color-brand-black)] rounded-full px-4 py-1.5 mb-6">
          <span className="w-2 h-2 rounded-full bg-[var(--color-brand-yellow)]" />
          <span className="text-xs font-mono font-bold uppercase tracking-widest">AI-Powered Spaced Repetition</span>
        </div>

        <h1 className="text-5xl sm:text-6xl font-black text-[var(--color-brand-black)] leading-tight mb-4 max-w-3xl mx-auto">
          Drop your notes.<br />
          <span className="text-[var(--color-brand-yellow)]">Get a full deck.</span>
        </h1>

        <p className="text-lg text-[var(--color-text-muted)] max-w-xl mx-auto mb-8 leading-relaxed">
          PDF to flashcards in seconds. Chat with <strong className="text-[var(--color-brand-black)]">YOUR</strong> notes. Hints, examples, spaced repetition that just works.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-16">
          <Link href="/register" className="btn-primary text-base px-8 py-3 w-full sm:w-auto">
            Start for free
          </Link>
          <Link href="/login" className="btn-secondary text-base px-8 py-3 w-full sm:w-auto">
            Log in
          </Link>
        </div>

        {/* Dashboard preview image */}
        <div className="relative max-w-4xl mx-auto">
          {/* Shadow layer */}
          <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl bg-[var(--color-brand-black)]" />
          {/* Image container */}
          <div className="relative rounded-2xl border-2 border-[var(--color-brand-black)] overflow-hidden bg-[var(--color-brand-white)]">
            <Image
              src="/dashboard-preview.png"
              alt="Lily Flash Dashboard Preview"
              width={1200}
              height={675}
              className="w-full h-auto"
              priority
            />
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="border-t-2 border-[var(--color-brand-black)] bg-[var(--color-brand-white)]">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="text-center mb-14">
            <p className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-2">How it works</p>
            <h2 className="text-3xl sm:text-4xl font-black text-[var(--color-brand-black)]">
              Three steps to never forget again
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map(({ step, title, body, icon, bg }) => (
              <div
                key={step}
                className="rounded-2xl border-2 border-[var(--color-brand-black)] overflow-hidden shadow-[4px_4px_0_0_var(--color-brand-black)]"
              >
                {/* Colour band */}
                <div className="px-6 pt-8 pb-6 flex flex-col items-center text-center" style={{ backgroundColor: bg }}>
                  <div className="mb-3">{icon}</div>
                  <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1">{step}</p>
                  <h3 className="text-lg font-black text-[var(--color-brand-black)]">{title}</h3>
                </div>
                {/* Body */}
                <div className="px-6 py-5 bg-white">
                  <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Study section ── */}
      <section className="border-t-2 border-[var(--color-brand-black)]">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            {/* Card mockup */}
            <FlashcardMockup />

            {/* Text */}
            <div>
              <p className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-3">Smart Flashcards</p>
              <h2 className="text-3xl sm:text-4xl font-black text-[var(--color-brand-black)] leading-tight mb-4">
                Not Q&amp;A.<br />
                <span className="text-[var(--color-brand-yellow)]">The full picture.</span>
              </h2>
              <p className="text-base text-[var(--color-text-muted)] leading-relaxed mb-6">
                Every card: hint when stuck, real example, common mistake. AI-generated depth.
              </p>
              <ul className="space-y-3">
                {[
                  { icon: <IconLightbulb className="w-4 h-4" />, text: "Hints that nudge without giving it away" },
                  { icon: <IconBeaker className="w-4 h-4" />, text: "Real examples from your subject area" },
                  { icon: <IconZap className="w-4 h-4" />, text: "Hard cards auto-reappear as bonus rounds" },
                  { icon: <IconTarget className="w-4 h-4" />, text: "2× points for nailing bonus cards" },
                ].map(({ icon, text }) => (
                  <li key={text} className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-[var(--color-pastel-peach)] border-2 border-[var(--color-brand-black)] flex items-center justify-center text-[var(--color-brand-black)] flex-shrink-0">{icon}</span>
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── Chat section ── */}
      <section className="border-t-2 border-[var(--color-brand-black)] bg-[var(--color-brand-white)]">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            {/* Text */}
            <div>
              <p className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-3">Chat With Your Notes</p>
              <h2 className="text-3xl sm:text-4xl font-black text-[var(--color-brand-black)] leading-tight mb-4">
                <strong className="text-[var(--color-brand-yellow)]">YOUR</strong> notes.<br />
                A personal tutor.
              </h2>
              <p className="text-base text-[var(--color-text-muted)] leading-relaxed mb-6">
                Ask anything. Clarifications, deep dives, connections. Answers grounded in <strong className="text-[var(--color-brand-black)]">your</strong> uploaded content only.
              </p>
              <ul className="space-y-3">
                {[
                  { icon: <IconBook className="w-4 h-4" />, text: "Grounded in your actual uploaded content" },
                  { icon: <IconSearch className="w-4 h-4" />, text: "Ask follow-up questions while you study" },
                  { icon: <IconBrain className="w-4 h-4" />, text: "Understand concepts, not just memorise them" },
                ].map(({ icon, text }) => (
                  <li key={text} className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-[var(--color-pastel-blue)] border-2 border-[var(--color-brand-black)] flex items-center justify-center text-[var(--color-brand-black)] flex-shrink-0">{icon}</span>
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Chat mockup */}
            <ChatMockup />
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="border-t-2 border-[var(--color-brand-black)]">
        <div className="max-w-3xl mx-auto px-6 py-24 text-center">
          <h2 className="text-4xl sm:text-5xl font-black text-[var(--color-brand-black)] mb-4">
            Remember what you study.
          </h2>
          <p className="text-lg text-[var(--color-text-muted)] mb-8">
            Free. No card required. First deck in 30 seconds.
          </p>
          <Link href="/register" className="btn-primary text-base px-10 py-4 inline-block">
            Create your first deck
          </Link>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t-2 border-[var(--color-brand-black)] py-6 bg-[var(--color-brand-white)]">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-[var(--color-brand-yellow)] border-2 border-[var(--color-brand-black)] flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="#111" strokeWidth="1.5">
                <circle cx="12" cy="8" r="4" />
                <path d="M6 20c0-4 3-6 6-6s6 2 6 6" />
              </svg>
            </div>
            <div className="flex items-center gap-0.5">
              <span className="text-sm font-black text-[var(--color-brand-black)]">LILY</span>
              <span className="text-sm font-black text-[var(--color-brand-yellow)]">FLASH</span>
            </div>
          </div>

          {/* Tagline */}
          <p className="text-xs text-[var(--color-text-muted)] font-mono">
            Flashcards that actually work.
          </p>

          {/* Auth buttons - highlighted */}
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="text-xs font-bold px-4 py-2 rounded-lg border-2 border-[var(--color-brand-black)] bg-white hover:bg-[var(--color-brand-yellow)] transition-colors shadow-[2px_2px_0_0_#111]"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="text-xs font-bold px-4 py-2 rounded-lg bg-[var(--color-brand-yellow)] border-2 border-[var(--color-brand-black)] text-[var(--color-brand-black)] hover:bg-[#c99c14] transition-colors shadow-[2px_2px_0_0_#111]"
            >
              Sign up
            </Link>
          </div>
        </div>
      </footer>

    </div>
  );
}
