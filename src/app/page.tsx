export default function Home() {
  return (
    <main className="grid-bg min-h-screen flex items-center justify-center">
      <div className="card p-10 text-center max-w-sm w-full mx-4">
        <p className="text-xs font-mono text-[var(--color-text-muted)] mb-2 uppercase tracking-widest">
          Lily Flashcard
        </p>
        <h1 className="text-3xl font-bold text-[var(--color-text-primary)] mb-1">
          Phase 5.1 ✓
        </h1>
        <p className="text-[var(--color-text-muted)] mb-6 text-sm">
          Project setup complete. Auth context and API wrapper ready.
        </p>
        <a href="/login" className="btn-primary inline-block">
          Get Started
        </a>
      </div>
    </main>
  );
}
