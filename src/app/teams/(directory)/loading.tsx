import { PageShell } from "@/components/layout/PageShell";

const BAR = "animate-pulse rounded bg-slate-200 dark:bg-slate-800";

export default function TeamsDirectoryLoading() {
  return (
    <PageShell>
      <div className="space-y-6" aria-busy="true" aria-label="Loading clubs">
        <div className="space-y-3">
          <div className={`h-3 w-16 ${BAR}`} />
          <div className={`h-9 w-40 ${BAR}`} />
          <div className={`h-4 w-full max-w-xl ${BAR}`} />
        </div>
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-9 w-28 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800"
            />
          ))}
        </div>
        <div className={`h-11 w-full max-w-sm ${BAR}`} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="h-[4.5rem] animate-pulse rounded-2xl border border-glass-border bg-slate-100/80 dark:bg-slate-900/50"
            />
          ))}
        </div>
      </div>
    </PageShell>
  );
}
