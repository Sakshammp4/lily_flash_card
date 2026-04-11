const SIZE = {
  sm: "w-4 h-4 border-2",
  md: "w-6 h-6 border-2",
  lg: "w-8 h-8 border-2",
};

export default function Spinner({ size = "lg" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <div
      className={`${SIZE[size]} border-[var(--color-brand-black)] border-t-transparent rounded-full animate-spin`}
    />
  );
}
