"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const { data } = await api.post("/auth/login", { email, password });
      login(data.access_token, data.user_id);
      router.replace("/dashboard");
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? "Invalid email or password.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="grid-bg min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <span className="text-2xl font-black tracking-widest text-[var(--color-brand-black)] uppercase">
            Lily
          </span>
          <span className="ml-1 text-2xl font-black tracking-widest text-[var(--color-brand-yellow)] uppercase">
            Flashcard
          </span>
          <p className="text-xs text-[var(--color-text-muted)] font-mono mt-1 uppercase tracking-widest">
            Math · Spaced Repetition
          </p>
        </div>

        {/* Card */}
        <div className="card p-8">
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)] mb-1">
            Welcome back
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mb-6">
            Sign in to continue your math journey.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">

            {/* Email */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-primary)]">
                Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="border border-[var(--color-border-dark)] rounded-lg px-4 py-2.5 text-sm bg-white text-[var(--color-text-primary)] placeholder:text-[var(--color-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-yellow)]"
              />
            </div>

            {/* Password */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold uppercase tracking-widest text-[var(--color-text-primary)]">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-[var(--color-border-dark)] rounded-lg px-4 py-2.5 pr-12 text-sm bg-white text-[var(--color-text-primary)] placeholder:text-[var(--color-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-yellow)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)] font-mono hover:text-[var(--color-text-primary)] transition-colors"
                >
                  {showPassword ? "hide" : "show"}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <p className="text-xs text-[var(--color-accent-red)] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading}
              className="btn-primary w-full mt-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-[var(--color-brand-black)] border-t-transparent rounded-full animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign In"
              )}
            </button>

          </form>
        </div>

        {/* Footer link */}
        <p className="text-center text-sm text-[var(--color-text-muted)] mt-4">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="font-bold text-[var(--color-text-primary)] underline underline-offset-2"
          >
            Register
          </Link>
        </p>

      </div>
    </div>
  );
}
