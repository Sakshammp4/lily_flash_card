export default function ErrorAlert({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-[var(--color-accent-red)] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
      {message}
    </p>
  );
}
