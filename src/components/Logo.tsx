export default function Logo() {
  return (
    <div className="text-center">
      <div>
        <span className="text-2xl font-black tracking-widest text-[var(--color-brand-black)] uppercase">
          Lily
        </span>
        <span className="ml-1 text-2xl font-black tracking-widest text-[var(--color-brand-yellow)] uppercase">
          Flashcard
        </span>
      </div>
      <p className="text-xs text-[var(--color-text-muted)] font-mono mt-1 uppercase tracking-widest">
        Math · Spaced Repetition
      </p>
    </div>
  );
}
