export default function DashboardPage() {
  return (
    <div className="p-8">
      <p className="text-xs font-mono text-[var(--color-text-muted)] uppercase tracking-widest mb-1">
        Overview
      </p>
      <h1 className="text-3xl font-bold text-[var(--color-text-primary)] mb-2">
        Dashboard
      </h1>
      <p className="text-sm text-[var(--color-text-muted)]">
        Full stats and progress charts build in P5.7. Select a deck from the sidebar to study.
      </p>
    </div>
  );
}
