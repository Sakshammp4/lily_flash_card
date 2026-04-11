export default function DeckPage({
  params,
}: {
  params: { deck_id: string };
}) {
  return (
    <div className="p-8">
      <p className="text-xs font-mono text-[var(--color-text-muted)] uppercase tracking-widest mb-1">
        Deck
      </p>
      <h1 className="text-3xl font-bold text-[var(--color-text-primary)] mb-2">
        {params.deck_id}
      </h1>
      <p className="text-sm text-[var(--color-text-muted)]">
        Full deck view builds in P5.5.
      </p>
    </div>
  );
}
