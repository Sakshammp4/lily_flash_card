"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import AuthGuard from "@/components/AuthGuard";
import Sidebar from "@/components/Sidebar";
import UploadModal from "@/components/UploadModal";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deckRefreshKey, setDeckRefreshKey] = useState(0);

  const handleUploadSuccess = useCallback((deckId: string) => {
    setUploadOpen(false);
    setDeckRefreshKey((k) => k + 1);
    router.push(`/decks/${deckId}`);
  }, [router]);

  return (
    <AuthGuard>
      <div className="flex h-screen overflow-hidden">
        <Sidebar
          onNewDeck={() => setUploadOpen(true)}
          refreshKey={deckRefreshKey}
        />
        <main className="flex-1 overflow-y-auto grid-bg">
          {children}
        </main>
      </div>

      {uploadOpen && (
        <UploadModal
          onClose={() => setUploadOpen(false)}
          onSuccess={handleUploadSuccess}
        />
      )}
    </AuthGuard>
  );
}
