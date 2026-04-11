"use client";

import AuthGuard from "@/components/AuthGuard";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter } from "next/navigation";

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}

function DashboardContent() {
  const { logout } = useAuth();
  const router = useRouter();

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <div className="grid-bg min-h-screen flex items-center justify-center px-4">
      <div className="card p-10 text-center max-w-sm w-full">
        <p className="text-xs font-mono text-[var(--color-text-muted)] mb-2 uppercase tracking-widest">
          Phase 5.3 coming next
        </p>
        <h1 className="text-3xl font-bold text-[var(--color-text-primary)] mb-3">
          Dashboard
        </h1>
        <p className="text-sm text-[var(--color-text-muted)] mb-6">
          You are logged in. Full dashboard UI builds in P5.3.
        </p>
        <button onClick={handleLogout} className="btn-secondary w-full">
          Sign Out
        </button>
      </div>
    </div>
  );
}
