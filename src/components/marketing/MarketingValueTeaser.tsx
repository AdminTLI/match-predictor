import Link from "next/link";
import type { PlatformTopValuePick } from "@/lib/benchmark/top-value-picks";

function formatKickoff(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MarketingValueTeaser({
  picks,
}: {
  picks: PlatformTopValuePick[];
}) {
  const rows =
    picks.length > 0
      ? picks
      : Array.from({ length: 5 }).map((_, i) => ({
          matchSmId: i,
          homeTeamName: "Home",
          awayTeamName: "Away",
          kickoffAt: null as string | null,
          marketLabel: "Market",
          family: null as string | null,
          bookOdds: 1.9,
          ovrScore: 80,
          reliabilityScore: 70,
          combinedScore: 150,
          rowId: `placeholder-${i}`,
        }));

  return (
    <section className="min-w-0" aria-labelledby="marketing-value-heading">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="marketing-value-heading" className="type-section-title">
            Value opportunities
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Top open edges ranked by model strength. Join the beta to unlock markets, OVR,
            reliability, and full EV detail.
          </p>
        </div>
        <Link href="/beta" className="shrink-0 text-sm font-semibold text-primary hover:underline">
          Unlock value
        </Link>
      </div>

      <ul className="divide-y divide-glass-border/70 border-y border-glass-border/70">
        {rows.map((pick, index) => (
          <li
            key={`${pick.matchSmId}-${pick.rowId}`}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                <span className="mr-2 text-xs font-bold text-muted">#{index + 1}</span>
                {pick.homeTeamName} vs {pick.awayTeamName}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                <span className="inline-block blur-[5px] select-none" aria-hidden>
                  {pick.marketLabel}
                  {pick.family ? ` · ${pick.family}` : ""}
                </span>
                <span className="sr-only">Market locked</span>
                {" · "}
                {formatKickoff(pick.kickoffAt)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums">
              <span
                className="rounded-full border border-glass-border px-2.5 py-1 blur-[5px] select-none"
                aria-hidden
              >
                OVR {Math.round(pick.ovrScore)}
              </span>
              <span
                className="rounded-full border border-glass-border px-2.5 py-1 blur-[5px] select-none"
                aria-hidden
              >
                Rel {Math.round(pick.reliabilityScore)}
              </span>
              <span className="rounded-full bg-slate-900 px-2.5 py-1 text-white dark:bg-emerald-500 dark:text-slate-950">
                @{pick.bookOdds.toFixed(2)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
