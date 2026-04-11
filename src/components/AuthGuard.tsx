"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) {
    return (
      <div className="grid-bg min-h-screen flex items-center justify-center">
        <div className="card p-8 flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[var(--color-brand-black)] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-[var(--color-text-muted)] font-mono">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return <>{children}</>;
}
