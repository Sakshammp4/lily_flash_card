"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";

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

function CardItem({ card, index }: { card: Card; index: number }) {
  const [expanded, setExpanded] = useState(false);

  const extras = [
    { label: "Example", value: card.example },
    { label: "Hint", value: card.hint },
    { label: "Analogy", value: card.analogy },
    { label: "Common Mistake", value: card.common_mistake },
  ].filter((e) => e.value);

  return (
    <div className={`deck-card ${expanded ? "deck-card-expanded" : ""} animate-fade-in-up`} style={{ animationDelay: `${index * 50}ms` }}>
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-left p-5"
      >
        {/* Top row: tags + difficulty */}
        <div className="flex items-center gap-2 flex-wrap mb-3">
          {card.tags?.map((tag) => (
            <span
              key={tag}
              className="topic-tag"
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

function IconSend({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

// ── Chat types ────────────────────────────────────────────────────────────────

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

// ── Chat panel ────────────────────────────────────────────────────────────────

function ChatPanel({ deckId }: { deckId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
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
    <div className="mt-10 animate-fade-in-up" style={{ animationDelay: "200ms" }}>
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <IconChat className="w-4 h-4 text-[var(--color-brand-yellow)]" />
        <p className="section-label mb-0">Chat with your notes</p>
      </div>

      {/* Message thread */}
      <div className="card p-0 overflow-hidden">
        <div className="h-80 overflow-y-auto p-5 flex flex-col gap-4 bg-[var(--color-canvas)]">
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
                  {msg.content || (msg.streaming ? (
                    <span className="flex gap-1 items-center py-1">
                      <span className="w-1.5 h-1.5 bg-[var(--color-brand-yellow)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1.5 h-1.5 bg-[var(--color-brand-yellow)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-1.5 h-1.5 bg-[var(--color-brand-yellow)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </span>
                  ) : "")}
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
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
  const [chatOpen, setChatOpen] = useState(false);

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
            <button
              onClick={() => router.push(`/decks/${deck_id}/session`)}
              className="btn-primary text-sm flex items-center gap-2"
            >
              <IconPlay className="w-4 h-4" />
              Resume Session
            </button>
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
          <button
            onClick={() => router.push(`/decks/${deck_id}/session`)}
            className="btn-primary shrink-0 text-sm flex items-center gap-2"
          >
            <IconPlay className="w-4 h-4" />
            Start Session
          </button>
        )}
      </div>

      {/* Stats bar */}
      {stats && (
        <div className="stats-grid mb-8">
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
          deck.cards.map((card, index) => <CardItem key={card.id} card={card} index={index} />)
        )}
      </div>

      {/* Chat with notes — only for saved decks */}
      {deck.id && (
        <div className="mt-10 mb-4">
          <button
            onClick={() => setChatOpen((v) => !v)}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors group"
          >
            <span className={`w-5 h-5 rounded-md border-2 border-current flex items-center justify-center transition-colors ${chatOpen ? "bg-[var(--color-brand-yellow)] border-[var(--color-brand-black)] text-[var(--color-brand-black)]" : ""}`}>
              <IconChat className="w-3 h-3" />
            </span>
            Chat with your notes
            <svg viewBox="0 0 24 24" fill="none" className={`w-3 h-3 transition-transform ${chatOpen ? "rotate-180" : ""}`} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {chatOpen && <ChatPanel deckId={deck.id} />}
        </div>
      )}

    </div>
  );
}
