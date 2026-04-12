"use client";

import { useState } from "react";

const STORAGE_KEY = "lily_how_it_works_seen";

export function markHowItWorksSeen() {
  localStorage.setItem(STORAGE_KEY, "1");
}

export function hasSeenHowItWorks(): boolean {
  return localStorage.getItem(STORAGE_KEY) === "1";
}

// ── Step data ────────────────────────────────────────────────────────────────

const STEPS = [
  {
    bg: "var(--color-pastel-peach)",
    icon: (
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
        {/* Document with arrow */}
        <rect x="8" y="4" width="28" height="36" rx="3" fill="white" stroke="#111" strokeWidth="2" />
        <line x1="14" y1="13" x2="30" y2="13" stroke="#111" strokeWidth="2" strokeLinecap="round" />
        <line x1="14" y1="19" x2="30" y2="19" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="14" y1="25" x2="24" y2="25" stroke="#6B7280" strokeWidth="1.5" strokeLinecap="round" />
        {/* Star burst = AI */}
        <circle cx="37" cy="37" r="9" fill="#D4A017" stroke="#111" strokeWidth="2" />
        <path d="M37 31v12M31 37h12" stroke="#111" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
    step: "Step 1",
    title: "Upload Your Notes",
    body: "Take any PDF — your class notes, a textbook chapter, anything — and upload it. Our AI reads through it and automatically creates flashcards from the key concepts.",
    tip: "You don't have to make any cards yourself. Just upload and you're ready.",
  },
  {
    bg: "var(--color-pastel-blue)",
    icon: (
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
        {/* Flashcard */}
        <rect x="6" y="10" width="36" height="28" rx="4" fill="white" stroke="#111" strokeWidth="2" />
        {/* Question mark */}
        <text x="24" y="30" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#111">?</text>
        {/* 4 rating buttons below */}
        <rect x="6" y="40" width="7" height="5" rx="1.5" fill="#FEE2E2" stroke="#111" strokeWidth="1" />
        <rect x="15" y="40" width="7" height="5" rx="1.5" fill="#FEF3C7" stroke="#111" strokeWidth="1" />
        <rect x="24" y="40" width="7" height="5" rx="1.5" fill="#DCFCE7" stroke="#111" strokeWidth="1" />
        <rect x="33" y="40" width="7" height="5" rx="1.5" fill="#DBEAFE" stroke="#111" strokeWidth="1" />
      </svg>
    ),
    step: "Step 2",
    title: "Study & Rate Each Card",
    body: "You'll see one card at a time. Read the question, think of your answer, then flip it. After seeing the answer, tap one of four buttons — Again, Hard, Good, or Easy — to tell the app how well you knew it.",
    tip: "Be honest. The smarter you rate, the better it works for you.",
  },
  {
    bg: "var(--color-pastel-pink)",
    icon: (
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
        {/* Calendar */}
        <rect x="6" y="10" width="36" height="30" rx="3" fill="white" stroke="#111" strokeWidth="2" />
        <line x1="6" y1="18" x2="42" y2="18" stroke="#111" strokeWidth="2" />
        <circle cx="16" cy="8" r="2.5" fill="white" stroke="#111" strokeWidth="2" />
        <circle cx="32" cy="8" r="2.5" fill="white" stroke="#111" strokeWidth="2" />
        {/* Dots on calendar = spaced intervals */}
        <circle cx="14" cy="26" r="2" fill="#D4A017" />
        <circle cx="24" cy="30" r="2" fill="#D4A017" />
        <circle cx="36" cy="24" r="2" fill="#D4A017" />
        {/* Arrow showing spacing */}
        <path d="M14 26 Q19 22 24 30 Q30 36 36 24" stroke="#111" strokeWidth="1.5" strokeDasharray="2 2" fill="none" />
        {/* Brain icon overlay - small */}
        <circle cx="38" cy="38" r="8" fill="#F0C0D8" stroke="#111" strokeWidth="1.5" />
        <path d="M35 38 Q36 35 38 35 Q40 35 41 38 Q40 41 38 41 Q36 41 35 38Z" stroke="#111" strokeWidth="1" fill="none" />
      </svg>
    ),
    step: "Step 3",
    title: "The App Remembers For You",
    body: "Based on how you rated each card, the app decides exactly when to show it again. Easy cards come back in weeks. Hard cards come back tomorrow. You only review what your brain actually needs — nothing more, nothing less.",
    tip: "Come back daily. Even 5 minutes a day builds a strong memory over time.",
  },
];

// ── Modal ────────────────────────────────────────────────────────────────────

interface Props {
  onClose: () => void;
  /** When true shows "Got it, Upload My Notes" on last step instead of plain close */
  showUploadCta?: boolean;
}

export default function HowItWorksModal({ onClose, showUploadCta = false }: Props) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  function handleClose() {
    markHowItWorksSeen();
    onClose();
  }

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      {/* Card */}
      <div
        className="relative w-full max-w-md rounded-2xl border-2 border-[var(--color-brand-black)] bg-[var(--color-brand-white)] shadow-[8px_8px_0_0_var(--color-brand-black)] flex flex-col overflow-hidden animate-scale-in"
      >

        {/* Top colour band */}
        <div
          className="px-6 pt-8 pb-6 flex flex-col items-center text-center"
          style={{ backgroundColor: current.bg }}
        >
          {/* Icon */}
          <div className="mb-4">
            {current.icon}
          </div>

          {/* Step label */}
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-[var(--color-text-muted)] mb-1">
            {current.step} of {STEPS.length}
          </p>

          {/* Title */}
          <h2 className="text-xl font-black text-[var(--color-brand-black)] leading-tight">
            {current.title}
          </h2>
        </div>

        {/* Body */}
        <div className="px-6 py-5 flex flex-col gap-4">
          <p className="text-sm text-[var(--color-text-primary)] leading-relaxed text-center">
            {current.body}
          </p>

          {/* Tip pill */}
          <div className="flex items-start gap-2 bg-[var(--color-canvas)] border border-[var(--color-border-subtle)] rounded-xl px-4 py-3">
            <span className="text-base leading-none mt-0.5">💡</span>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              {current.tip}
            </p>
          </div>
        </div>

        {/* Dot indicator */}
        <div className="flex justify-center gap-2 pb-2">
          {STEPS.map((_, i) => (
            <button
              key={i}
              onClick={() => setStep(i)}
              className={`rounded-full transition-all ${
                i === step
                  ? "w-5 h-2 bg-[var(--color-brand-black)]"
                  : "w-2 h-2 bg-[var(--color-border-subtle)]"
              }`}
              aria-label={`Go to step ${i + 1}`}
            />
          ))}
        </div>

        {/* Footer buttons */}
        <div className="px-6 pb-6 pt-2 flex gap-3">
          {step > 0 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="btn-secondary text-sm px-4 py-2 flex-1"
            >
              Back
            </button>
          )}

          {isLast ? (
            <button
              onClick={handleClose}
              className="btn-primary text-sm flex-1"
            >
              {showUploadCta ? "Got it — Upload My Notes" : "Got it!"}
            </button>
          ) : (
            <button
              onClick={() => setStep((s) => s + 1)}
              className="btn-primary text-sm flex-1"
            >
              Next
            </button>
          )}
        </div>

        {/* Skip — subtle, always available */}
        <button
          onClick={handleClose}
          className="absolute top-3 right-3 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors p-1"
          aria-label="Close"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
