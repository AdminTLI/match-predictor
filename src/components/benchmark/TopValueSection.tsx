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

export function TopValueSection({
  picks,
  unlocked,
}: {
  picks: PlatformTopValuePick[];
  unlocked: boolean;
}) {
  const placeholderRows = Array.from({ length: 5 }).map((_, i) => ({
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
  const rows = picks.length > 0 ? picks : unlocked ? [] : placeholderRows;

  return (
    <section className="relative mt-2 overflow-hidden rounded-2xl border border-glass-border bg-surface/40">
      <div className={unlocked ? undefined : "grid"}>
        <div className={unlocked ? undefined : "col-start-1 row-start-1 min-w-0"}>
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-glass-border/80 px-4 py-3">
            <div>
              <h3 className="type-section-title text-lg">Value</h3>
            </div>
            {unlocked ? (
              <Link
                href="/value"
                className="text-sm font-semibold text-primary hover:underline"
              >
                Open Value board
              </Link>
            ) : null}
          </div>

          <div className={unlocked ? undefined : "select-none"}>
            <div
              className={
                unlocked
                  ? undefined
                  : "pointer-events-none blur-[6px] opacity-70"
              }
              aria-hidden={!unlocked}
            >
              {unlocked && picks.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted">
                  No open value picks in the current window. Open the Value board
                  for the full slate.
                </p>
              ) : (
                <ul className="divide-y divide-glass-border/70">
                  {rows.map((pick, index) => (
                    <li
                      key={`${pick.matchSmId}-${pick.rowId}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">
                          <span className="mr-2 text-xs font-bold text-muted">
                            #{index + 1}
                          </span>
                          {pick.homeTeamName} vs {pick.awayTeamName}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {pick.marketLabel}
                          {pick.family ? ` · ${pick.family}` : ""}
                          {" · "}
                          {formatKickoff(pick.kickoffAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums">
                        <span className="rounded-full border border-glass-border px-2.5 py-1">
                          OVR {Math.round(pick.ovrScore)}
                        </span>
                        <span className="rounded-full border border-glass-border px-2.5 py-1">
                          Rel {Math.round(pick.reliabilityScore)}
                        </span>
                        <span className="rounded-full bg-slate-900 px-2.5 py-1 text-white dark:bg-emerald-500 dark:text-slate-950">
                          @{pick.bookOdds.toFixed(2)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {!unlocked ? (
          <div className="z-10 col-start-1 row-start-1 flex items-center justify-center bg-surface/40 px-4 py-4 backdrop-blur-[1px]">
            <div className="w-full max-w-md rounded-2xl border border-glass-border bg-surface/95 p-5 text-center shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Oracle
              </p>
              <h4 className="mt-1 text-lg font-bold text-foreground">
                Unlock this Value section
              </h4>
              <p className="mt-2 text-sm text-muted">
                See the platform&apos;s strongest open ledger picks ranked by
                model strength. Included on the Oracle plan.
              </p>
              <Link
                href="/pricing?plan=oracle"
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-slate-950"
              >
                Upgrade to Oracle
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
