"use client";

import { useEffect, useState } from "react";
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

        {!loading && filtered.map((deck, index) => {
          const isActive = pathname.startsWith(`/decks/${deck.id}`);
          return (
            <Link
              key={deck.id}
              href={`/decks/${deck.id}`}
              onClick={onClose}
              className={`flex items-center justify-between px-3 py-2.5 rounded-xl mb-1 group transition-all animate-fade-in ${
                isActive
                  ? "bg-[var(--color-brand-yellow)]/20 border-l-2 border-[var(--color-brand-yellow)] shadow-[2px_2px_0_0_rgba(212,160,23,0.3)]"
                  : "hover:bg-[var(--color-brand-black)]/5 border-l-2 border-transparent"
              }`}
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <span className={`text-sm font-medium truncate max-w-[148px] ${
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
          );
        })}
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
