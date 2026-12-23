export function InjuryIcon({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span
      className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold leading-none text-white"
      title="Current absence"
      aria-label="Current absence"
    >
      +
    </span>
  );
}
