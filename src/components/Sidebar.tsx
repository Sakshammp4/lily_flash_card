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

  return (
    <aside className="w-64 shrink-0 h-screen flex flex-col bg-[var(--color-brand-navy)] border-r border-[var(--color-brand-navy)]">

      {/* Logo */}
      <div className="px-5 py-5 border-b border-white/10 flex items-start justify-between">
        <div>
          <Link href="/dashboard" className="flex items-baseline gap-1" onClick={onClose}>
            <span className="text-lg font-black tracking-widest text-white uppercase">
              Lily
            </span>
            <span className="text-lg font-black tracking-widest text-[var(--color-brand-yellow)] uppercase">
              Flash
            </span>
          </Link>
          <p className="text-[10px] font-mono text-white/40 uppercase tracking-widest mt-0.5">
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
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      {/* New Deck CTA */}
      <div className="px-4 py-4 border-b border-white/10">
        <button
          onClick={onNewDeck}
          className="btn-primary w-full text-sm flex items-center justify-center gap-2"
        >
          <span className="text-lg leading-none">+</span>
          New Deck
        </button>
      </div>

      {/* Deck list */}
      <nav className="flex-1 overflow-y-auto px-3 py-3">
        <p className="text-[10px] font-mono uppercase tracking-widest text-white/30 px-2 mb-2">
          Your Decks
        </p>

        {loading && (
          <div className="flex flex-col gap-2 px-2">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-10 rounded-lg bg-white/5 animate-pulse"
              />
            ))}
          </div>
        )}

        {!loading && decks.length === 0 && (
          <p className="text-xs text-white/30 px-2 py-2">
            No decks yet. Upload a PDF to get started.
          </p>
        )}

        {!loading && decks.map((deck) => {
          const isActive = pathname.startsWith(`/decks/${deck.id}`);
          return (
            <Link
              key={deck.id}
              href={`/decks/${deck.id}`}
              onClick={onClose}
              className={`flex items-center justify-between px-3 py-2.5 rounded-lg mb-1 group transition-all ${
                isActive
                  ? "bg-white/10 border-l-2 border-[var(--color-brand-yellow)]"
                  : "hover:bg-white/5 border-l-2 border-transparent"
              }`}
            >
              <span
                className={`text-sm font-medium truncate max-w-[140px] ${
                  isActive ? "text-white" : "text-white/70 group-hover:text-white"
                }`}
              >
                {deck.title}
              </span>
              <span className="text-[10px] font-mono bg-white/10 text-white/50 px-1.5 py-0.5 rounded shrink-0 ml-2">
                {deck.card_count}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom: profile + logout */}
      <div className="px-4 py-4 border-t border-white/10 flex items-center justify-between">
        <Link
          href="/dashboard"
          className="text-xs text-white/50 hover:text-white transition-colors truncate max-w-[150px]"
        >
          Dashboard
        </Link>
        <button
          onClick={handleLogout}
          className="text-[10px] font-mono uppercase tracking-widest text-white/30 hover:text-white/70 transition-colors shrink-0"
        >
          logout
        </button>
      </div>

    </aside>
  );
}
