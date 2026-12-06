"use client";

import { useMemo, useState } from "react";

export function ImpliedProbabilityCalculator() {
  const [odds, setOdds] = useState("2.10");
  const [probability, setProbability] = useState("");

  const fromOdds = useMemo(() => {
    const value = Number(odds);
    if (!Number.isFinite(value) || value <= 1) return null;
    return 1 / value;
  }, [odds]);

  const fromProbability = useMemo(() => {
    const raw = probability.trim() === "" ? NaN : Number(probability);
    if (!Number.isFinite(raw) || raw <= 0 || raw >= 1) return null;
    return 1 / raw;
  }, [probability]);

  return (
    <div className="rounded-2xl border border-glass-border bg-surface/50 p-5 sm:p-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label className="block text-sm">
            <span className="font-semibold text-foreground">Decimal odds</span>
            <input
              type="number"
              min={1.01}
              step="0.01"
              value={odds}
              onChange={(e) => setOdds(e.target.value)}
              className="mt-2 w-full rounded-xl border border-glass-border bg-background px-3 py-2 tabular-nums"
            />
          </label>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            Implied probability:{" "}
            <span className="font-bold tabular-nums text-foreground">
              {fromOdds ? `${(fromOdds * 100).toFixed(2)}%` : "-"}
            </span>
          </p>
        </div>
        <div>
          <label className="block text-sm">
            <span className="font-semibold text-foreground">Probability (0-1)</span>
            <input
              type="number"
              min={0.01}
              max={0.99}
              step="0.01"
              value={probability}
              onChange={(e) => setProbability(e.target.value)}
              placeholder="0.48"
              className="mt-2 w-full rounded-xl border border-glass-border bg-background px-3 py-2 tabular-nums"
            />
          </label>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            Fair decimal odds:{" "}
            <span className="font-bold tabular-nums text-foreground">
              {fromProbability ? fromProbability.toFixed(2) : "-"}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
