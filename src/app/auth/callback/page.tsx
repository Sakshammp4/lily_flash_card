"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
import Spinner from "@/components/Spinner";

function CallbackHandler() {
  const router = useRouter();
  const params = useSearchParams();
  const { login } = useAuth();
  const [error, setError] = useState("");

  useEffect(() => {
    async function handleCallback() {
      try {
        let session = null;

        // PKCE flow: code arrives as ?code= query param
        const code = params.get("code");
        if (code) {
          const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (!exchangeError && data.session) {
            session = data.session;
          }
        }

        // Implicit flow: token arrives in URL hash — Supabase client auto-parses it
        if (!session) {
          const { data } = await supabase.auth.getSession();
          session = data.session;
        }

        if (!session) {
          setError("Sign-in failed. Please try signing in again.");
          return;
        }

        login(session.access_token, session.user.id);

        // Check onboarding status
        try {
          const profile = await api.get("/auth/me", {
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          if (!profile.data.onboarding_complete) {
            router.replace("/onboarding");
            return;
          }
        } catch {
          router.replace("/onboarding");
          return;
        }

        router.replace("/dashboard");
      } catch {
        setError("Something went wrong. Please try again.");
      }
    }

    handleCallback();
  }, []);

  if (error) {
    return (
      <div className="card p-8 max-w-md w-full text-center">
        <p className="text-sm font-bold text-red-500 mb-4">{error}</p>
        <button onClick={() => router.replace("/login")} className="btn-primary">
          Back to Login
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <Spinner size="lg" />
      <p className="text-sm text-[var(--color-text-muted)] font-mono">Signing you in…</p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <div className="grid-bg min-h-screen flex items-center justify-center px-4">
      <Suspense fallback={
        <div className="flex flex-col items-center gap-4">
          <Spinner size="lg" />
          <p className="text-sm text-[var(--color-text-muted)] font-mono">Signing you in…</p>
        </div>
      }>
        <CallbackHandler />
      </Suspense>
    </div>
  );
}
