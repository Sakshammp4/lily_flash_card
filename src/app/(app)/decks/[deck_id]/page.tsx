"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";
import HowItWorksModal from "@/components/HowItWorksModal";

// Geometric icons
function IconPlay({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <polygon points="5 3 19 12 5 21 5 3" />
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

function IconChevron({ className, expanded }: { className?: string; expanded?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} transition-transform ${expanded ? "rotate-90" : ""}`} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function IconCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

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
  delay = 0,
}: {
  label: string;
  value: number | string;
  bg: string;
  delay?: number;
}) {
  return (
    <div className={`stat-card ${bg} animate-fade-in-up`} style={{ animationDelay: `${delay}ms` }}>
      <p className="stat-value">{value}</p>
      <p className="stat-label">{label}</p>
    </div>
  );
}

// ── Difficulty badge ─────────────────────────────────────────────────────────

const DIFFICULTY_STYLES: Record<string, string> = {
  easy:   "bg-[#DCFCE7] text-[#166534] border-[#86EFAC]",
  medium: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]",
  hard:   "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
};

function DifficultyBadge({ level }: { level: string }) {
  const style = DIFFICULTY_STYLES[level?.toLowerCase()] ?? "bg-[var(--color-canvas)] text-[var(--color-text-muted)] border-[var(--color-border-subtle)]";
  return (
    <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-lg border ${style}`}>
      {level}
    </span>
  );
}

// ── Expandable card item ─────────────────────────────────────────────────────

function CardItem({ card, index, deckId, onReset }: { card: Card; index: number; deckId: string; onReset?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  const extras = [
    { label: "Example", value: card.example },
    { label: "Hint", value: card.hint },
    { label: "Analogy", value: card.analogy },
    { label: "Common Mistake", value: card.common_mistake },
  ].filter((e) => e.value);

  async function handleReset() {
    if (resetting) return;
    setResetting(true);
    try {
      await api.post(`/decks/${deckId}/cards/${card.id}/reset`);
      setResetSuccess(true);
      setTimeout(() => {
        setResetSuccess(false);
        onReset?.();
      }, 1500);
    } catch {
      // Silently fail - card will just not show reset state
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className={`deck-card ${expanded ? "deck-card-expanded" : ""} animate-fade-in-up`} style={{ animationDelay: `${index * 50}ms` }}>
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-left p-5"
      >
        {/* Top row: tags + difficulty */}
        <div className="flex items-center gap-2 flex-wrap mb-3">
          {card.tags
            ?.filter((tag) => typeof tag === "string" && tag.length <= 60)
            .map((tag) => (
              <span key={tag} className="topic-tag">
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
          <IconChevron className="w-3 h-3" expanded={expanded} />
          {expanded ? "Hide Answer" : "Show Answer"}
        </p>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="px-5 pb-5 border-t border-[var(--color-border-subtle)]">
          {/* Answer */}
          <div className="mt-4">
            <p className="section-label">Answer</p>
            <p className="text-sm text-[var(--color-text-primary)] leading-relaxed">
              {card.answer}
            </p>
          </div>

          {/* Extras */}
          {extras.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-3">
              {extras.map(({ label, value }) => (
                <div key={label} className="bg-[var(--color-pastel-peach)]/30 rounded-xl px-4 py-3 border border-[var(--color-border-subtle)]">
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

          {/* Reset progress button */}
          <div className="mt-4 pt-4 border-t border-[var(--color-border-subtle)]">
            <button
              onClick={handleReset}
              disabled={resetting || resetSuccess}
              className={`flex items-center gap-2 text-xs font-bold transition-all ${
                resetSuccess
                  ? "text-green-600"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-brand-black)]"
              }`}
            >
              {resetSuccess ? (
                <>
                  <IconCheck className="w-4 h-4" />
                  Reset to New
                </>
              ) : (
                <>
                  <IconReset className={`w-4 h-4 ${resetting ? "animate-spin" : ""}`} />
                  {resetting ? "Resetting..." : "Reset to New"}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function IconChat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function IconChevronDown({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function IconReset({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function IconSend({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

// ── Markdown renderer (no extra library) ─────────────────────────────────────
// Handles: **bold**, *italic*, `code`, - lists, numbered lists, blank lines

function renderMarkdown(text: string): React.ReactNode[] {
  if (!text || typeof text !== "string") return [];
  // Hard cap prevents a maliciously large response from locking the browser
  const safe = text.length > 8000 ? text.slice(0, 8000) + "…" : text;
  const lines = safe.split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;

  function inlineFormat(raw: string, key: string): React.ReactNode {
    const parts: React.ReactNode[] = [];
    let remaining = raw;
    let partIdx = 0;

    while (remaining.length > 0) {
      // **bold**
      const boldMatch = remaining.match(/^([\s\S]*?)\*\*([\s\S]+?)\*\*/);
      // *italic*
      const italicMatch = remaining.match(/^([\s\S]*?)\*([\s\S]+?)\*/);
      // `code`
      const codeMatch = remaining.match(/^([\s\S]*?)`([\s\S]+?)`/);

      const candidates = [
        boldMatch   ? { match: boldMatch,   type: "bold",   start: boldMatch[1].length }   : null,
        italicMatch ? { match: italicMatch, type: "italic", start: italicMatch[1].length } : null,
        codeMatch   ? { match: codeMatch,   type: "code",   start: codeMatch[1].length }   : null,
      ].filter(Boolean) as { match: RegExpMatchArray; type: string; start: number }[];

      if (candidates.length === 0) {
        parts.push(remaining);
        break;
      }

      const earliest = candidates.reduce((a, b) => a.start <= b.start ? a : b);
      const { match, type } = earliest;

      if (match[1]) parts.push(match[1]);

      if (type === "bold") {
        parts.push(<strong key={`${key}-b${partIdx++}`} className="font-bold text-[var(--color-text-primary)]">{match[2]}</strong>);
        remaining = remaining.slice(match[1].length + match[2].length + 4);
      } else if (type === "italic") {
        parts.push(<em key={`${key}-i${partIdx++}`} className="italic">{match[2]}</em>);
        remaining = remaining.slice(match[1].length + match[2].length + 2);
      } else {
        parts.push(<code key={`${key}-c${partIdx++}`} className="bg-[var(--color-canvas)] text-[var(--color-brand-black)] font-mono text-[11px] px-1.5 py-0.5 rounded border border-[var(--color-border-subtle)]">{match[2]}</code>);
        remaining = remaining.slice(match[1].length + match[2].length + 2);
      }
    }
    return parts.length === 1 && typeof parts[0] === "string" ? parts[0] : <>{parts}</>;
  }

  while (i < lines.length) {
    const line = lines[i];

    // Blank line → spacer
    if (line.trim() === "") { nodes.push(<div key={`sp-${i}`} className="h-2" />); i++; continue; }

    // Bullet list block
    if (/^[-*•]\s/.test(line.trim())) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^[-*•]\s/.test(lines[i].trim())) {
        items.push(<li key={i} className="ml-4 list-disc text-[var(--color-text-primary)]">{inlineFormat(lines[i].trim().slice(2), `li-${i}`)}</li>);
        i++;
      }
      nodes.push(<ul key={`ul-${i}`} className="flex flex-col gap-0.5 my-1">{items}</ul>);
      continue;
    }

    // Numbered list block
    if (/^\d+\.\s/.test(line.trim())) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(<li key={i} className="ml-4 list-decimal text-[var(--color-text-primary)]">{inlineFormat(lines[i].trim().replace(/^\d+\.\s/, ""), `oli-${i}`)}</li>);
        i++;
      }
      nodes.push(<ol key={`ol-${i}`} className="flex flex-col gap-0.5 my-1">{items}</ol>);
      continue;
    }

    // Regular paragraph
    nodes.push(<p key={`p-${i}`} className="leading-relaxed">{inlineFormat(line, `p-${i}`)}</p>);
    i++;
  }

  return nodes;
}

// ── Chat types ────────────────────────────────────────────────────────────────

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

// ── Chat panel ────────────────────────────────────────────────────────────────

function ChatPanel({ deckId }: { deckId: string }) {
  const [open, setOpen] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const msgsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = msgsRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function sendMessage() {
    const text = input.trim();
    if (!text || sending) return;

    setInput("");
    setSending(true);

    // Add user message + empty assistant placeholder
    setMessages((prev) => [
      ...prev,
      { role: "user", content: text },
      { role: "assistant", content: "", streaming: true },
    ]);

    try {
      const token = localStorage.getItem("access_token");
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/decks/${deckId}/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ message: text }),
        }
      );

      if (!response.ok || !response.body) {
        throw new Error("Chat request failed.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: "assistant", content: accumulated, streaming: true };
          return updated;
        });
      }

      // Mark streaming done
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { role: "assistant", content: accumulated, streaming: false };
        return updated;
      });
    } catch {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: "Something went wrong. Please try again.",
          streaming: false,
        };
        return updated;
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="animate-fade-in-up" style={{ animationDelay: "100ms" }}>
      {/* Header — click anywhere to toggle */}
      <button
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl border-2 border-[var(--color-brand-black)] group transition-all
          ${open
            ? "bg-[var(--color-brand-yellow)] shadow-[4px_4px_0_0_#111] mb-0 rounded-b-none border-b-0"
            : "bg-white shadow-[4px_4px_0_0_#111] mb-6 hover:bg-[var(--color-brand-yellow)]/10"
          }`}
      >
        <IconChat className={`w-4 h-4 shrink-0 ${open ? "text-[var(--color-brand-black)]" : "text-[var(--color-brand-yellow)]"}`} />
        <span className={`text-xs font-black uppercase tracking-widest flex-1 text-left ${open ? "text-[var(--color-brand-black)]" : "text-[var(--color-text-primary)]"}`}>
          Chat with your notes
        </span>
        <span className={`text-[10px] font-mono uppercase tracking-widest mr-1 transition-colors ${open ? "text-[var(--color-brand-black)]/60" : "text-[var(--color-text-muted)]"}`}>
          {open ? "hide" : "show"}
        </span>
        <IconChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-300 ${open ? "rotate-0 text-[var(--color-brand-black)]" : "-rotate-90 text-[var(--color-text-muted)]"}`}
        />
      </button>

      {/* Animated body */}
      <div
        className="overflow-hidden transition-all duration-300 ease-in-out"
        style={{ maxHeight: open ? "600px" : "0px" }}
      >

      {/* Message thread — top corners flat to merge with header */}
      <div className="card p-0 overflow-hidden rounded-t-none mb-6">
        <div ref={msgsRef} className="h-80 overflow-y-auto p-5 flex flex-col gap-4 bg-[var(--color-canvas)]">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-center">
              <div className="w-10 h-10 rounded-xl bg-[var(--color-pastel-blue)] flex items-center justify-center">
                <IconChat className="w-5 h-5 text-[var(--color-brand-black)]" />
              </div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">Ask anything about this deck</p>
              <p className="text-xs text-[var(--color-text-muted)] max-w-xs">
                Questions are answered using the content from your own notes.
              </p>
            </div>
          ) : (
            messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] px-4 py-2.5 rounded-xl text-sm leading-relaxed border-2 ${
                    msg.role === "user"
                      ? "bg-[var(--color-brand-black)] text-white border-[var(--color-brand-black)] shadow-[2px_2px_0_0_#D4A017]"
                      : "bg-white text-[var(--color-text-primary)] border-[var(--color-brand-black)] shadow-[3px_3px_0_0_#111]"
                  }`}
                >
                  {msg.streaming && !msg.content ? (
                    <span className="flex gap-1 items-center py-1">
                      <span className="w-1.5 h-1.5 bg-[var(--color-brand-yellow)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1.5 h-1.5 bg-[var(--color-brand-yellow)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-1.5 h-1.5 bg-[var(--color-brand-yellow)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </span>
                  ) : msg.role === "assistant" ? (
                    <div className="flex flex-col gap-1 text-sm">{renderMarkdown(msg.content)}</div>
                  ) : (
                    <span className="text-sm">{msg.content}</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Input row */}
        <div className="flex gap-2 p-3 border-t-2 border-[var(--color-brand-black)] bg-white">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            placeholder="Ask a question about this deck..."
            disabled={sending}
            className="flex-1 text-sm px-3 py-2 border border-[var(--color-border-dark)] rounded-lg bg-[var(--color-canvas)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-yellow)] disabled:opacity-50"
          />
          <button
            onClick={sendMessage}
            disabled={sending || !input.trim()}
            className="btn-primary px-3 disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-[4px_4px_0_0_#111]"
            aria-label="Send"
          >
            <IconSend className="w-4 h-4" />
          </button>
        </div>
      </div>
      </div>{/* end animated body */}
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
  const [helpOpen, setHelpOpen] = useState(false);

  // Scroll the main container (overflow-y-auto) to top whenever deck changes
  useEffect(() => {
    document.querySelector("main")?.scrollTo(0, 0);
  }, [deck_id]);

  useEffect(() => {
    // Validate deck_id is a well-formed UUID before hitting the API
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!deck_id || !UUID_RE.test(deck_id)) {
      setError("Invalid deck.");
      setLoading(false);
      return;
    }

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
      <div className="p-8 w-full max-w-6xl">
        <div className="h-8 w-48 bg-[var(--color-brand-black)]/10 rounded-xl animate-pulse mb-3" />
        <div className="h-5 w-32 bg-[var(--color-brand-black)]/5 rounded-lg animate-pulse mb-8" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-[var(--color-brand-black)]/5 animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
          ))}
        </div>
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-[var(--color-brand-black)]/5 animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />
          ))}
        </div>
      </div>
    );
  }

  // ── Error ──
  if (error || !deck) {
    return (
      <div className="p-8 w-full max-w-6xl">
        <div className="error-alert">
          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <p className="text-sm">{error || "Deck not found."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 w-full max-w-6xl">

      {helpOpen && (
        <HowItWorksModal onClose={() => setHelpOpen(false)} />
      )}

      {/* Header */}
      <div className="flex items-start justify-between mb-6 gap-4 animate-fade-in">
        <div>
          <p className="section-label mb-1">
            <IconCards className="w-3.5 h-3.5 inline-block mr-1 -mt-0.5" />
            Deck · {deck.card_count} cards
          </p>
          <h1 className="text-3xl font-bold text-[var(--color-text-primary)]">
            {deck.title}
          </h1>
        </div>
        {activeSession?.has_active ? (
          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="flex items-center gap-2">
              {/* Help button */}
              <button
                onClick={() => setHelpOpen(true)}
                title="How this app works"
                className="w-8 h-8 rounded-full border-2 border-[var(--color-brand-black)] bg-[var(--color-canvas)] flex items-center justify-center text-[var(--color-brand-black)] hover:bg-[var(--color-brand-black)] hover:text-white transition-colors text-xs font-black shadow-[2px_2px_0_0_var(--color-brand-black)]"
              >
                ?
              </button>
              <button
                onClick={() => router.push(`/decks/${deck_id}/session`)}
                className="btn-primary text-sm flex items-center gap-2"
              >
                <IconPlay className="w-4 h-4" />
                Resume Session
              </button>
            </div>
            <button
              onClick={async () => {
                await api.post(`/sessions/${activeSession.session_id}/end`);
                router.push(`/decks/${deck_id}/session`);
              }}
              className="btn-secondary text-xs"
            >
              Start Fresh
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            {/* Help button */}
            <button
              onClick={() => setHelpOpen(true)}
              title="How this app works"
              className="w-8 h-8 rounded-full border-2 border-[var(--color-brand-black)] bg-[var(--color-canvas)] flex items-center justify-center text-[var(--color-brand-black)] hover:bg-[var(--color-brand-black)] hover:text-white transition-colors text-xs font-black shadow-[2px_2px_0_0_var(--color-brand-black)]"
            >
              ?
            </button>
            <button
              onClick={() => router.push(`/decks/${deck_id}/session`)}
              className="btn-primary text-sm flex items-center gap-2"
            >
              <IconPlay className="w-4 h-4" />
              Start Session
            </button>
          </div>
        )}
      </div>

      {/* Chat with notes — top, always visible for saved decks */}
      {deck.id && <ChatPanel deckId={deck.id} />}

      {/* Stats bar */}
      {stats && (
        <div className="stats-grid mb-8 mt-8">
          <StatCard label="Mastered" value={stats.mastered} bg="stat-blue" delay={100} />
          <StatCard label="Shaky" value={stats.shaky} bg="stat-peach" delay={200} />
          <StatCard label="Due Today" value={stats.due_today} bg="stat-pink" delay={300} />
          <StatCard label="New" value={stats.new_cards} bg="stat-white" delay={400} />
        </div>
      )}

      {/* Retention rate */}
      {stats && stats.retention_rate > 0 && (
        <div className="mb-8 animate-fade-in" style={{ animationDelay: "500ms" }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)]">
              Retention Rate
            </span>
            <span className="text-xs font-mono font-bold text-[var(--color-brand-black)]">
              {stats.retention_rate}%
            </span>
          </div>
          <div className="retention-bar">
            <div
              className="retention-bar-fill"
              style={{ width: `${stats.retention_rate}%` }}
            />
          </div>
        </div>
      )}

      {/* Card list */}
      <div className="flex flex-col gap-3">
        {deck.cards.length === 0 ? (
          <div className="empty-state animate-scale-in">
            <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-[var(--color-pastel-peach)] flex items-center justify-center">
              <IconCards className="w-8 h-8 text-[var(--color-brand-black)]" />
            </div>
            <p className="text-sm text-[var(--color-text-muted)]">
              No cards in this deck yet.
            </p>
          </div>
        ) : (
          deck.cards.map((card, index) => (
              <CardItem
                key={card.id}
                card={card}
                index={index}
                deckId={deck_id}
                onReset={() => {
                  // Refresh stats after card reset
                  api.get<DeckStats>(`/decks/${deck_id}/stats`).then(({ data }) => setStats(data));
                }}
              />
            ))
        )}
      </div>

    </div>
  );
}
