"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

// Geometric icons
function IconDashboard({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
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

function IconSearch({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconClose({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconDots({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <circle cx="5"  cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </svg>
  );
}

function IconTrash({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4h6v2" />
    </svg>
  );
}

interface Deck {
  id: string;
  title: string;
  source: string;
  card_count: number;
  created_at: string;
}

interface SidebarProps {
  onNewDeck: () => void;
  refreshKey?: number;
  onClose?: () => void;
}

// ── Deck row with 3-dot menu ──────────────────────────────────────────────────

function DeckRow({
  deck,
  isActive,
  onNavigate,
  onDeleted,
}: {
  deck: Deck;
  isActive: boolean;
  onNavigate: () => void;
  onDeleted: (id: string) => void;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    if (!menuOpen) return;
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirming(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.delete(`/decks/${deck.id}`);
      onDeleted(deck.id);
      // If currently viewing the deleted deck, go to dashboard
      if (window.location.pathname.startsWith(`/decks/${deck.id}`)) {
        router.replace("/dashboard");
      }
    } catch {
      // Silently fail — deck list will still refresh
    } finally {
      setDeleting(false);
      setMenuOpen(false);
      setConfirming(false);
    }
  }

  return (
    <div className="relative group mb-1">
      <Link
        href={`/decks/${deck.id}`}
        onClick={onNavigate}
        className={`flex items-center justify-between px-3 py-2.5 rounded-xl transition-all animate-fade-in pr-8 ${
          isActive
            ? "bg-[var(--color-brand-yellow)]/20 border-l-2 border-[var(--color-brand-yellow)] shadow-[2px_2px_0_0_rgba(212,160,23,0.3)]"
            : "hover:bg-[var(--color-brand-black)]/5 border-l-2 border-transparent"
        }`}
      >
        <span className={`text-sm font-medium truncate max-w-[120px] ${
          isActive ? "text-[var(--color-brand-black)] font-semibold" : "text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-black)]"
        }`}>
          {deck.title}
        </span>
        <span className={`text-[10px] font-mono px-2 py-0.5 rounded-lg shrink-0 ml-2 ${
          isActive ? "bg-[var(--color-brand-yellow)] text-white" : "bg-[var(--color-brand-black)]/10 text-[var(--color-text-muted)]"
        }`}>
          {deck.card_count}
        </span>
      </Link>

      {/* 3-dot trigger — always visible on active, hover on others */}
      <div className="absolute right-1.5 top-1/2 -translate-y-1/2" ref={menuRef}>
        <button
          onClick={(e) => { e.preventDefault(); setMenuOpen((v) => !v); setConfirming(false); }}
          className={`p-1 rounded-lg transition-all ${
            menuOpen
              ? "bg-[var(--color-brand-black)] text-white"
              : "text-[var(--color-text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[var(--color-brand-black)]/10 hover:text-[var(--color-brand-black)]"
          } ${isActive ? "opacity-100" : ""}`}
          aria-label="Deck options"
        >
          <IconDots className="w-3.5 h-3.5" />
        </button>

        {/* Dropdown */}
        {menuOpen && (
          <div className="absolute right-0 top-full mt-1 w-44 bg-white border-2 border-[var(--color-brand-black)] rounded-xl shadow-[4px_4px_0_0_#111] z-50 overflow-hidden animate-scale-in">
            {!confirming ? (
              <button
                onClick={() => setConfirming(true)}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
              >
                <IconTrash className="w-3.5 h-3.5 shrink-0" />
                Delete deck
              </button>
            ) : (
              <div className="p-3 flex flex-col gap-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-muted)]">Are you sure?</p>
                <p className="text-xs text-[var(--color-text-primary)] leading-snug">
                  This deletes the deck, all cards, and chat history permanently.
                </p>
                <div className="flex gap-2 mt-1">
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    className="flex-1 bg-red-600 text-white text-xs font-bold py-1.5 rounded-lg border-2 border-red-700 shadow-[2px_2px_0_0_#991b1b] disabled:opacity-60 hover:bg-red-700 transition-colors"
                  >
                    {deleting ? "Deleting…" : "Delete"}
                  </button>
                  <button
                    onClick={() => { setConfirming(false); setMenuOpen(false); }}
                    className="flex-1 bg-white text-xs font-bold py-1.5 rounded-lg border-2 border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:border-[var(--color-brand-black)] transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

export default function Sidebar({ onNewDeck, refreshKey = 0, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();

  const [decks, setDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    setLoading(true);
    api
      .get<Deck[]>("/decks")
      .then((res) => setDecks(res.data))
      .catch(() => setDecks([]))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  function handleDeckDeleted(id: string) {
    setDecks((prev) => prev.filter((d) => d.id !== id));
  }

  const filtered = query.trim()
    ? decks.filter((d) => d.title.toLowerCase().includes(query.toLowerCase()))
    : decks;

  return (
    <aside className="w-64 shrink-0 h-screen flex flex-col bg-[var(--color-canvas)] border-r-2 border-[var(--color-brand-black)]">

      {/* Logo row */}
      <div className="px-5 pt-5 pb-4 border-b-2 border-[var(--color-brand-black)] flex items-start justify-between">
        <div>
          <Link href="/dashboard" onClick={onClose} className="flex items-baseline gap-0.5">
            <span className="text-lg font-black tracking-widest text-[var(--color-brand-black)] uppercase">Lily</span>
            <span className="text-lg font-black tracking-widest text-[var(--color-brand-yellow)] uppercase">Flash</span>
          </Link>
          <p className="text-[10px] font-mono text-[var(--color-text-muted)] uppercase tracking-widest mt-0.5">
            Math · Spaced Repetition
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="text-[var(--color-text-muted)] hover:text-[var(--color-brand-black)] transition-colors mt-1 md:hidden p-1 hover:bg-black/5 rounded-lg"
            aria-label="Close sidebar"
          >
            <IconClose className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* New Deck CTA */}
      <div className="px-4 py-3 border-b-2 border-[var(--color-brand-black)]">
        <button
          onClick={onNewDeck}
          className="btn-primary w-full text-sm gap-2"
        >
          <span className="text-base leading-none">+</span>
          New Deck
        </button>
      </div>

      {/* Search */}
      <div className="px-4 py-3 border-b-2 border-[var(--color-brand-black)]">
        <div className="flex items-center gap-2 bg-white border-2 border-[var(--color-brand-black)] rounded-xl px-3 py-2.5 focus-within:border-[var(--color-brand-yellow)] transition-all shadow-[3px_3px_0_0_rgba(0,0,0,0.1)]">
          <IconSearch className="w-4 h-4 text-[var(--color-text-muted)] shrink-0" />
          <input
            type="text"
            placeholder="Search decks..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="bg-transparent text-xs text-[var(--color-text-primary)] placeholder-[var(--color-text-subtle)] outline-none w-full"
          />
          {query && (
            <button 
              onClick={() => setQuery("")} 
              className="text-[var(--color-text-muted)] hover:text-[var(--color-brand-black)] transition-colors p-0.5 hover:bg-black/5 rounded"
            >
              <IconClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Deck list */}
      <nav className="flex-1 overflow-y-auto px-3 py-3">
        <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)] px-2 mb-2">
          Your Decks {!loading && decks.length > 0 && <span className="ml-1 opacity-60">({decks.length})</span>}
        </p>

        {loading && (
          <div className="flex flex-col gap-2 px-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 rounded-xl bg-[var(--color-brand-black)]/5 animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
            ))}
          </div>
        )}

        {!loading && decks.length === 0 && (
          <p className="text-xs text-[var(--color-text-subtle)] px-2 py-2">
            No decks yet. Upload a PDF to get started.
          </p>
        )}

        {!loading && decks.length > 0 && filtered.length === 0 && (
          <p className="text-xs text-[var(--color-text-subtle)] px-2 py-2">No decks match &quot;{query}&quot;</p>
        )}

        {!loading && filtered.map((deck) => (
          <DeckRow
            key={deck.id}
            deck={deck}
            isActive={pathname.startsWith(`/decks/${deck.id}`)}
            onNavigate={() => onClose?.()}
            onDeleted={handleDeckDeleted}
          />
        ))}
      </nav>

      {/* Bottom bar — Dashboard + Logout */}
      <div className="px-4 py-4 border-t-2 border-[var(--color-brand-black)] flex flex-col gap-2">
        <Link
          href="/dashboard"
          onClick={onClose}
          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl transition-all ${
            pathname === "/dashboard"
              ? "bg-[var(--color-brand-black)] text-white shadow-[3px_3px_0_0_rgba(0,0,0,0.2)]"
              : "text-[var(--color-text-muted)] hover:bg-[var(--color-brand-black)]/5 hover:text-[var(--color-brand-black)]"
          }`}
        >
          <IconDashboard className="w-4 h-4" />
          <span className="text-xs font-semibold uppercase tracking-widest">Dashboard</span>
        </Link>

        <button
          onClick={handleLogout}
          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[var(--color-text-muted)] hover:bg-red-500/10 hover:text-red-500 transition-all w-full"
        >
          <IconLogout className="w-4 h-4" />
          <span className="text-xs font-semibold uppercase tracking-widest">Log out</span>
        </button>
      </div>

    </aside>
  );
}
