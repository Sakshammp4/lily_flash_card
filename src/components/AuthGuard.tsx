"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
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
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      router.replace("/login");
      return;
    }

    // Check onboarding — redirect to /onboarding if profile not complete
    api.get("/auth/me")
      .then(({ data }) => {
        if (!data.onboarding_complete) {
          router.replace("/onboarding");
        } else {
          setChecking(false);
        }
      })
      .catch(() => {
        // If profile fetch fails, let the user through — don't block on a network blip
        setChecking(false);
      });
  }, [isAuthenticated, isLoading, router]);

  if (isLoading || !isAuthenticated || checking) return <LoadingScreen />;

  return <>{children}</>;
}
