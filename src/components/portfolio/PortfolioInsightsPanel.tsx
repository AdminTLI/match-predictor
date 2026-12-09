"use client";

import { useEffect, useMemo, useState } from "react";
import type { BenchmarkAggregate } from "@/lib/benchmark/aggregate";
import { buildPortfolioInsightsBundle } from "@/lib/benchmark/portfolio-insights";
import type { BenchmarkSuggestion } from "@/lib/benchmark/suggestions";
import {
  BENCHMARK_WINDOWS,
  DEFAULT_BENCHMARK_WINDOW,
  type BenchmarkWindow,
} from "@/lib/benchmark/windows";
import type { PortfolioPosition } from "@/components/portfolio/types";

type SummaryBuckets = {
  byLeague: Array<{
    key: string;
    label: string;
    count: number;
    pnl: number;
    hitRate: number | null;
  }>;
  byFamily: Array<{
    key: string;
    label: string;
    count: number;
    pnl: number;
    hitRate: number | null;
  }>;
  byBookmaker: Array<{
    key: string;
    label: string;
    count: number;
    pnl: number;
    hitRate: number | null;
  }>;
};

type CompareResponse = {
  platform: BenchmarkAggregate;
  you: BenchmarkAggregate;
};

const WINDOW_LABELS: Record<BenchmarkWindow, string> = {
  "1d": "1d",
  "1w": "1w",
  "1m": "1m",
  "6m": "6m",
  "1y": "1y",
};

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  return `${(n * 100).toFixed(1)}%`;
}

function money(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  const sign = n > 0 ? "+" : "";
  return `${sign}€${n.toFixed(2)}`;
}

function oddsFmt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n <= 1) return "-";
  return n.toFixed(2);
}

function deltaPct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  const sign = n > 0 ? "+" : "";
  return `${sign}${(n * 100).toFixed(1)}pp`;
}

function toneClass(tone: BenchmarkSuggestion["tone"]): string {
  if (tone === "positive") {
    return "border-emerald-500/30 bg-emerald-500/10";
  }
  if (tone === "watch") {
    return "border-amber-500/30 bg-amber-500/10";
  }
  return "border-glass-border bg-surface/50";
}

export function PortfolioInsightsPanel({
  positions,
  summary,
}: {
  positions: PortfolioPosition[];
  summary: SummaryBuckets | null;
}) {
  const [window, setWindow] = useState<BenchmarkWindow>(DEFAULT_BENCHMARK_WINDOW);
  const [platform, setPlatform] = useState<BenchmarkAggregate | null>(null);
  const [you, setYou] = useState<BenchmarkAggregate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/benchmark/compare?window=${window}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) {
            setPlatform(null);
            setYou(null);
            setError(
              res.status === 401 || res.status === 403
                ? "Sign in to load portfolio insights."
                : "Could not load insights."
            );
          }
          return;
        }
        const json = (await res.json()) as CompareResponse;
        if (!cancelled) {
          setPlatform(json.platform ?? null);
          setYou(json.you ?? null);
        }
      } catch {
        if (!cancelled) {
          setError("Could not load insights.");
          setPlatform(null);
          setYou(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [window]);

  const bundle = useMemo(() => {
    if (!platform || !you) return null;
    return buildPortfolioInsightsBundle({
      platform,
      you,
      positions: positions.map((p) => ({
        status: p.status,
        hit: p.hit,
        pnl: p.pnl,
        stake: p.stake,
        bookOdds: p.bookOdds,
        family: p.family,
        settledAt: p.settledAt,
      })),
      byFamily: summary?.byFamily,
      byLeague: summary?.byLeague,
      byBookmaker: summary?.byBookmaker,
    });
  }, [platform, you, positions, summary]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="type-section-title">Insights</h2>
          <p className="mt-0.5 text-xs text-muted">
            Deeper stats on your book versus the platform ledger
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {BENCHMARK_WINDOWS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setWindow(id)}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
                window === id
                  ? "bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950"
                  : "border border-glass-border bg-surface/50 text-muted"
              }`}
            >
              {WINDOW_LABELS[id]}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      ) : null}

      {loading && !bundle ? (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-glass-border bg-slate-100/80 dark:bg-slate-900/50"
            />
          ))}
        </div>
      ) : null}

      {bundle ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Hit vs platform",
                value: deltaPct(bundle.deltas.hitRate),
              },
              {
                label: "ROI vs platform",
                value: deltaPct(bundle.deltas.roi),
              },
              {
                label: "Avg odds (you)",
                value: oddsFmt(you?.avgOdds),
              },
              {
                label: "Avg odds (platform)",
                value: oddsFmt(platform?.avgOdds),
              },
              {
                label: "Avg stake",
                value:
                  bundle.deep.avgStake != null
                    ? `€${bundle.deep.avgStake.toFixed(2)}`
                    : "-",
              },
              {
                label: "Expectancy / bet",
                value: money(bundle.deep.expectancy),
              },
              {
                label: "Profit factor",
                value:
                  bundle.deep.profitFactor != null
                    ? bundle.deep.profitFactor.toFixed(2)
                    : "-",
              },
              {
                label: "Max drawdown",
                value: money(
                  bundle.deep.maxDrawdownStake != null
                    ? -bundle.deep.maxDrawdownStake
                    : null
                ),
              },
              {
                label: "Win streak",
                value: String(bundle.deep.longestWinStreak),
              },
              {
                label: "Lose streak",
                value: String(bundle.deep.longestLoseStreak),
              },
              {
                label: "Top family share",
                value:
                  bundle.deep.concentrationTopFamily != null
                    ? `${pct(bundle.deep.concentrationTopFamily)}${
                        bundle.deep.concentrationTopFamilyLabel
                          ? ` · ${bundle.deep.concentrationTopFamilyLabel}`
                          : ""
                      }`
                    : "-",
              },
              {
                label: "Settled odds",
                value: oddsFmt(bundle.deep.avgOddsSettled),
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-glass-border bg-surface/60 p-4"
              >
                <p className="text-xs text-muted">{card.label}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-glass-border bg-surface/40 p-4">
            <h3 className="text-sm font-bold text-foreground">Suggestions</h3>
            <p className="mt-0.5 text-xs text-muted">
              Research-only coaching from your settled sample - not betting advice.
            </p>
            <ul className="mt-3 space-y-2">
              {bundle.suggestions.map((tip) => (
                <li
                  key={tip.id}
                  className={`rounded-2xl border px-4 py-3 ${toneClass(tip.tone)}`}
                >
                  <p className="text-sm font-semibold text-foreground">
                    {tip.title}
                  </p>
                  <p className="mt-1 text-sm text-muted">{tip.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </section>
  );
}
