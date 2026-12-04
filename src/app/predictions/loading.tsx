import { PageShell } from "@/components/layout/PageShell";

export default function PredictionsLoading() {
  return (
    <PageShell>
      <div className="mb-8 space-y-3">
        <div className="h-3 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-9 w-48 max-w-full animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-full max-w-lg animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-2xl border border-glass-border bg-slate-100/70 dark:bg-slate-900/40"
          />
        ))}
      </div>
    </PageShell>
  );
}