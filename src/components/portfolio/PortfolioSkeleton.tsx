const BLOCK =
  "animate-pulse rounded-2xl border border-glass-border bg-slate-100/80 dark:bg-slate-900/50";

export function PortfolioSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading portfolio">
      <div className="flex gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-11 w-16 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className={`h-72 ${BLOCK}`} />
        <div className={`h-72 ${BLOCK}`} />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className={`h-20 ${BLOCK}`} />
        ))}
      </div>
    </div>
  );
}
