export function ValueBoardSkeleton() {
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {Array.from({ length: 9 }).map((_, i) => (
          <div
            key={i}
            className="h-9 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800"
          />
        ))}
      </div>
      <div className="space-y-2.5 lg:hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-44 animate-pulse rounded-2xl border border-glass-border bg-slate-50/80 dark:bg-slate-950/40"
          />
        ))}
      </div>
      <div className="liquid-glass-panel hidden overflow-hidden rounded-2xl p-2 sm:p-3 lg:block">
        <div className="overflow-hidden rounded-xl border border-glass-border">
          <div className="h-10 border-b border-glass-border bg-slate-100/80 dark:bg-slate-900/50" />
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className="h-11 animate-pulse border-b border-glass-border last:border-0 bg-slate-50/80 dark:bg-slate-950/40"
            />
          ))}
        </div>
      </div>
    </>
  );
}
