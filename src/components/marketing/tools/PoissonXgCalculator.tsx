"use client";

import { useMemo, useState } from "react";
import {
  formatOdds,
  formatPct,
  independentPoissonMatch,
} from "@/lib/marketing/poisson-math";

export function PoissonXgCalculator() {
  const [homeXg, setHomeXg] = useState("1.45");
  const [awayXg, setAwayXg] = useState("1.10");

  const result = useMemo(() => {
    const home = Number(homeXg);
    const away = Number(awayXg);
    if (!Number.isFinite(home) || !Number.isFinite(away) || home < 0 || away < 0) {
      return null;
    }
    return independentPoissonMatch(home, away);
  }, [homeXg, awayXg]);

  return (
    <div className="rounded-2xl border border-glass-border bg-surface/50 p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-semibold text-foreground">Home expected goals</span>
          <input
            type="number"
            min={0}
            step="0.05"
            value={homeXg}
            onChange={(e) => setHomeXg(e.target.value)}
            className="mt-2 w-full rounded-xl border border-glass-border bg-background px-3 py-2 tabular-nums"
          />
        </label>
        <label className="block text-sm">
          <span className="font-semibold text-foreground">Away expected goals</span>
          <input
            type="number"
            min={0}
            step="0.05"
            value={awayXg}
            onChange={(e) => setAwayXg(e.target.value)}
            className="mt-2 w-full rounded-xl border border-glass-border bg-background px-3 py-2 tabular-nums"
          />
        </label>
      </div>

      {result ? (
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Home win", formatPct(result.homeWin), `Fair ${formatOdds(result.fairHome)}`],
            ["Draw", formatPct(result.draw), `Fair ${formatOdds(result.fairDraw)}`],
            ["Away win", formatPct(result.awayWin), `Fair ${formatOdds(result.fairAway)}`],
            ["BTTS yes", formatPct(result.bttsYes), "From score matrix"],
            ["Over 2.5", formatPct(result.over25), "From score matrix"],
          ].map(([label, value, note]) => (
            <div
              key={label}
              className="rounded-xl border border-glass-border/80 px-3 py-3 text-center"
            >
              <dt className="text-[10px] font-semibold uppercase tracking-widest text-muted">
                {label}
              </dt>
              <dd className="mt-1 text-lg font-bold tabular-nums text-foreground">{value}</dd>
              <p className="mt-1 text-[11px] text-muted">{note}</p>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
          Enter non-negative expected goals values to see illustrative probabilities.
        </p>
      )}
    </div>
  );
}
