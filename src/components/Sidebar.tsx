"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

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
    <aside className="w-64 shrink-0 h-screen flex flex-col bg-[var(--color-brand-navy)]">

      {/* Logo row */}
      <div className="px-5 pt-5 pb-4 border-b border-white/10 flex items-start justify-between">
        <div>
          <Link href="/dashboard" onClick={onClose} className="flex items-baseline gap-0.5">
            <span className="text-lg font-black tracking-widest text-white uppercase">Lily</span>
            <span className="text-lg font-black tracking-widest text-[var(--color-brand-yellow)] uppercase">Flash</span>
          </Link>
          <p className="text-[10px] font-mono text-white/35 uppercase tracking-widest mt-0.5">
            Math · Spaced Repetition
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="text-white/40 hover:text-white transition-colors mt-1 md:hidden"
            aria-label="Close sidebar"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      {/* New Deck CTA */}
      <div className="px-4 py-3 border-b border-white/10">
        <button
          onClick={onNewDeck}
          className="btn-primary w-full text-sm gap-2"
        >
          <span className="text-base leading-none">+</span>
          New Deck
        </button>
      </div>

      {/* Search */}
      <div className="px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2 bg-white/8 border border-white/10 rounded-lg px-3 py-2">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="text-white/40 shrink-0">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search decks..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="bg-transparent text-xs text-white placeholder-white/30 outline-none w-full"
          />
          {query && (
            <button onClick={() => setQuery("")} className="text-white/30 hover:text-white transition-colors">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Deck list */}
      <nav className="flex-1 overflow-y-auto px-3 py-3">
        <p className="text-[10px] font-mono uppercase tracking-widest text-white/30 px-2 mb-2">
          Your Decks {!loading && decks.length > 0 && <span className="ml-1 opacity-60">({decks.length})</span>}
        </p>

        {loading && (
          <div className="flex flex-col gap-2 px-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-white/5 animate-pulse" />
            ))}
          </div>
        )}

        {!loading && decks.length === 0 && (
          <p className="text-xs text-white/30 px-2 py-2">
            No decks yet. Upload a PDF to get started.
          </p>
        )}

        {!loading && decks.length > 0 && filtered.length === 0 && (
          <p className="text-xs text-white/30 px-2 py-2">No decks match &quot;{query}&quot;</p>
        )}

        {!loading && filtered.map((deck) => {
          const isActive = pathname.startsWith(`/decks/${deck.id}`);
          return (
            <Link
              key={deck.id}
              href={`/decks/${deck.id}`}
              onClick={onClose}
              className={`flex items-center justify-between px-3 py-2.5 rounded-lg mb-1 group transition-all ${
                isActive
                  ? "bg-[var(--color-brand-yellow)]/15 border-l-2 border-[var(--color-brand-yellow)]"
                  : "hover:bg-white/6 border-l-2 border-transparent"
              }`}
            >
              <span className={`text-sm font-medium truncate max-w-[148px] ${
                isActive ? "text-[var(--color-brand-yellow)]" : "text-white/70 group-hover:text-white"
              }`}>
                {deck.title}
              </span>
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ml-2 ${
                isActive ? "bg-[var(--color-brand-yellow)]/20 text-[var(--color-brand-yellow)]" : "bg-white/8 text-white/40"
              }`}>
                {deck.card_count}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom bar — Dashboard + Logout */}
      <div className="px-4 py-4 border-t border-white/10 flex flex-col gap-2">
        <Link
          href="/dashboard"
          onClick={onClose}
          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all ${
            pathname === "/dashboard"
              ? "bg-white/10 text-white"
              : "text-white/50 hover:bg-white/6 hover:text-white"
          }`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
          </svg>
          <span className="text-xs font-semibold uppercase tracking-widest">Dashboard</span>
        </Link>

        <button
          onClick={handleLogout}
          className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-white/40 hover:bg-red-500/10 hover:text-red-400 transition-all w-full"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span className="text-xs font-semibold uppercase tracking-widest">Log out</span>
        </button>
      </div>

    </aside>
  );
}
