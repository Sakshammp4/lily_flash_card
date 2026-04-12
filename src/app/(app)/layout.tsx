"use client";

import { useState, useCallback, Suspense } from "react";
import { useRouter } from "next/navigation";
import AuthGuard from "@/components/AuthGuard";
import Sidebar from "@/components/Sidebar";
import UploadModal from "@/components/UploadModal";
import UploadParamWatcher from "@/components/UploadParamWatcher";
import HowItWorksModal, { hasSeenHowItWorks } from "@/components/HowItWorksModal";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [deckRefreshKey, setDeckRefreshKey] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleUploadSuccess = useCallback((deckId: string) => {
    setUploadOpen(false);
    setDeckRefreshKey((k) => k + 1);
    router.push(`/decks/${deckId}`);
  }, [router]);

  // Show How It Works first if never seen; otherwise open upload directly
  const handleNewDeck = useCallback(() => {
    if (!hasSeenHowItWorks()) {
      setHowItWorksOpen(true);
    } else {
      setUploadOpen(true);
    }
  }, []);

  return (
    <AuthGuard>
      <div className="flex h-screen overflow-hidden">

        {/* Mobile backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/40 z-30 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <div
          className={`
            fixed inset-y-0 left-0 z-40 md:static md:z-auto md:translate-x-0
            sidebar-slide ${sidebarOpen ? "open" : "closed"}
            md:!transform-none
          `}
        >
          <Sidebar
            onNewDeck={handleNewDeck}
            refreshKey={deckRefreshKey}
            onClose={() => setSidebarOpen(false)}
          />
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col overflow-hidden">

          {/* Mobile top nav bar */}
          <div className="flex items-center gap-3 px-4 py-3 bg-[var(--color-brand-navy)] border-b border-white/10 md:hidden">
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="text-white p-1"
              aria-label="Toggle menu"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="3" y1="6"  x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <span className="text-white font-black text-base tracking-widest uppercase">
              Lily<span className="text-[var(--color-brand-yellow)]">Flash</span>
            </span>
          </div>

          <main className="flex-1 overflow-y-auto grid-bg">
            {children}
          </main>
        </div>

      </div>

      <Suspense>
        <UploadParamWatcher onOpen={handleNewDeck} />
      </Suspense>

      {howItWorksOpen && (
        <HowItWorksModal
          showUploadCta
          onClose={() => {
            setHowItWorksOpen(false);
            setUploadOpen(true);
          }}
        />
      )}

      {uploadOpen && (
        <UploadModal
          onClose={() => setUploadOpen(false)}
          onSuccess={handleUploadSuccess}
        />
      )}
    </AuthGuard>
  );
}
