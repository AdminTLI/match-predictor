import { PageShell } from "@/components/layout/PageShell";

export default function PredictLoading() {
  return (
    <PageShell className="min-h-[calc(100vh-4.5rem)]">
      <div className="mb-8 space-y-3">
        <div className="h-3 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-9 w-56 max-w-full animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="liquid-glass-panel space-y-4 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-9 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800"
            />
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-11 animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/80" />
          <div className="h-11 animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/80" />
        </div>
        <div className="h-40 animate-pulse rounded-xl bg-slate-200/60 dark:bg-slate-800/60" />
      </div>
    </PageShell>
  );
}
