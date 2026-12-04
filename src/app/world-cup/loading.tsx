import { PageShell } from "@/components/layout/PageShell";

export default function WorldCupLoading() {
  return (
    <PageShell>
      <div className="mb-8 space-y-3">
        <div className="h-3 w-36 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-9 w-64 max-w-full animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="liquid-glass-panel h-36 animate-pulse rounded-2xl bg-slate-200/50 dark:bg-slate-800/50"
          />
        ))}
      </div>
    </PageShell>
  );
}
