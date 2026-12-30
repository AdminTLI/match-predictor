"use client";

import { useMemo } from "react";
import { buildPortfolioInsightsBundle } from "@/lib/benchmark/portfolio-insights";
import type { BenchmarkSuggestion } from "@/lib/benchmark/suggestions";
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
  const bundle = useMemo(() => {
    if (!summary) return null;
    return buildPortfolioInsightsBundle({
      positions: positions.map((p) => ({
        status: p.status,
        hit: p.hit,
        pnl: p.pnl,
        stake: p.stake,
        bookOdds: p.bookOdds,
        family: p.family,
        settledAt: p.settledAt,
      })),
      byFamily: summary.byFamily,
      byLeague: summary.byLeague,
      byBookmaker: summary.byBookmaker,
    });
  }, [positions, summary]);

  return (
    <section className="space-y-4">
      <div>
        <h2 className="type-section-title">Insights</h2>
        <p className="mt-0.5 text-xs text-muted">
          Deeper stats on all your open and settled bets
        </p>
      </div>

      {!bundle ? (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4" aria-busy="true">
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
