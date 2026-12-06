"use client";

import { useMemo, useState } from "react";

export function ExpectedValueCalculator() {
  const [probability, setProbability] = useState("0.45");
  const [odds, setOdds] = useState("2.40");

  const result = useMemo(() => {
    const p = Number(probability);
    const o = Number(odds);
    if (!Number.isFinite(p) || !Number.isFinite(o) || p <= 0 || p >= 1 || o <= 1) {
      return null;
    }
    const fairOdds = 1 / p;
    const edge = p * o - 1;
    return { fairOdds, edge, implied: 1 / o };
  }, [probability, odds]);

  return (
    <div className="rounded-2xl border border-glass-border bg-surface/50 p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-semibold text-foreground">Model probability (0-1)</span>
          <input
            type="number"
            min={0.01}
            max={0.99}
            step="0.01"
            value={probability}
            onChange={(e) => setProbability(e.target.value)}
            className="mt-2 w-full rounded-xl border border-glass-border bg-background px-3 py-2 tabular-nums"
          />
        </label>
        <label className="block text-sm">
          <span className="font-semibold text-foreground">Bookmaker decimal odds</span>
          <input
            type="number"
            min={1.01}
            step="0.01"
            value={odds}
            onChange={(e) => setOdds(e.target.value)}
            className="mt-2 w-full rounded-xl border border-glass-border bg-background px-3 py-2 tabular-nums"
          />
        </label>
      </div>

      {result ? (
        <dl className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-glass-border/80 px-3 py-3 text-center">
            <dt className="text-[10px] font-semibold uppercase tracking-widest text-muted">
              Fair odds
            </dt>
            <dd className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {result.fairOdds.toFixed(2)}
            </dd>
          </div>
          <div className="rounded-xl border border-glass-border/80 px-3 py-3 text-center">
            <dt className="text-[10px] font-semibold uppercase tracking-widest text-muted">
              Book implied
            </dt>
            <dd className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {(result.implied * 100).toFixed(1)}%
            </dd>
          </div>
          <div className="rounded-xl border border-glass-border/80 px-3 py-3 text-center">
            <dt className="text-[10px] font-semibold uppercase tracking-widest text-muted">
              Informational edge
            </dt>
            <dd className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {(result.edge * 100).toFixed(1)}%
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
          Enter a probability between 0 and 1 and decimal odds above 1.00.
        </p>
      )}
    </div>
  );
}
