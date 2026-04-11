"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import Spinner from "@/components/Spinner";

const LoadingScreen = () => (
  <div className="grid-bg min-h-screen flex items-center justify-center">
    <div className="card p-8 flex flex-col items-center gap-3">
      <Spinner size="lg" />
      <p className="text-sm text-[var(--color-text-muted)] font-mono">Loading...</p>
    </div>
  </div>
);

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated) return <LoadingScreen />;

  return <>{children}</>;
}
