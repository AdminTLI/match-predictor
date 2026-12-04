import { PageShell } from "@/components/layout/PageShell";

export default function NationsLeagueLoading() {
  return (
    <PageShell>
      <div className="mb-8 space-y-3">
        <div className="h-3 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-9 w-72 max-w-full animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="liquid-glass-panel space-y-4 rounded-2xl p-5">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-28 w-full animate-pulse rounded-xl bg-slate-200/60 dark:bg-slate-800/60" />
        <div className="h-28 w-full animate-pulse rounded-xl bg-slate-200/60 dark:bg-slate-800/60" />
      </div>
    </PageShell>
  );
}
