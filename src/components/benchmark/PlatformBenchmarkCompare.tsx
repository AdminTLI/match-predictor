"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { InfoTip } from "@/components/ui/InfoTip";
import type { BenchmarkAggregate } from "@/lib/benchmark/aggregate";
import type { BenchmarkSeriesPoint } from "@/lib/benchmark/series";
import type { PlatformTopValuePick } from "@/lib/benchmark/top-value-picks";
import {
  BENCHMARK_WINDOWS,
  DEFAULT_BENCHMARK_WINDOW,
  type BenchmarkWindow,
} from "@/lib/benchmark/windows";

type CompareResponse = {
  window: BenchmarkWindow;
  from: string;
  to: string;
  platform: BenchmarkAggregate;
  you: BenchmarkAggregate;
  series: BenchmarkSeriesPoint[];
  topValuePicks: PlatformTopValuePick[];
  valueUnlocked: boolean;
};

const WINDOW_LABELS: Record<BenchmarkWindow, string> = {
  "1d": "1d",
  "1w": "1w",
  "1m": "1m",
  "6m": "6m",
  "1y": "1y",
};

const PLATFORM_COLOR = "#0ea5e9";
const YOU_COLOR = "#f97316";

const METRIC_TIPS: Record<string, { label: string; body: string }> = {
  Settled: {
    label: "Settled",
    body: "Number of finished picks in this window. Platform counts frozen ledger picks; You counts your settled portfolio positions. Research metrics - not betting advice.",
  },
  "Hit rate": {
    label: "Hit rate",
    body: "Share of settled picks that won in this window. Past results are not indicative of future results.",
  },
  ROI: {
    label: "ROI",
    body: "Return on stake for settled picks in this window. Platform ROI uses a flat €1 stake on frozen ledger picks. Your ROI uses your real stakes. Research metrics - not betting advice.",
  },
  "Avg odds": {
    label: "Avg odds",
    body: "Mean book odds across open picks plus settled picks in this window. Platform and You are averaged separately. Research metrics - not betting advice.",
  },
  Open: {
    label: "Open",
    body: "Picks still awaiting kickoff or settlement. Platform open counts frozen ledger rows that remain unsettled - including picks that may no longer appear on today's Value board.",
  },
};

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  return `${(n * 100).toFixed(1)}%`;
}

function oddsFmt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n <= 1) return "-";
  return n.toFixed(2);
}

function shortDate(isoDay: string): string {
  const parts = isoDay.split("-");
  if (parts.length !== 3) return isoDay;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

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

function StatRow({
  label,
  platform,
  you,
}: {
  label: keyof typeof METRIC_TIPS;
  platform: string;
  you: string;
}) {
  const tip = METRIC_TIPS[label];
  return (
    <div className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border-b border-glass-border/70 py-2.5 last:border-b-0">
      <div className="flex min-w-0 items-center gap-1.5">
        <p className="text-xs text-muted">{label}</p>
        <InfoTip label={tip.label} size="sm" side="top">
          <p>{tip.body}</p>
        </InfoTip>
      </div>
      <p className="min-w-[4.5rem] text-right text-sm font-bold tabular-nums text-foreground">
        {platform}
      </p>
      <p className="min-w-[4.5rem] text-right text-sm font-bold tabular-nums text-foreground">
        {you}
      </p>
    </div>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: unknown; color?: string }>;
  label?: string | number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="chart-float-tooltip min-w-[9.5rem] rounded-xl px-3 py-2.5 text-xs"
      style={{
        background: "var(--chart-tooltip-bg)",
        color: "var(--chart-tooltip-fg)",
        border: "1px solid var(--chart-tooltip-border)",
        boxShadow: "var(--chart-tooltip-shadow)",
      }}
    >
      {label != null ? (
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
          {label}
        </p>
      ) : null}
      <ul className="space-y-1">
        {payload.map((item, i) => {
          const n = Number(item.value);
          return (
            <li
              key={`${item.name ?? i}`}
              className="flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.color ?? PLATFORM_COLOR }}
                />
                <span>{item.name}</span>
              </span>
              <span className="font-semibold tabular-nums">
                {Number.isFinite(n) ? `${n.toFixed(1)}%` : "-"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CompareChart({ series }: { series: BenchmarkSeriesPoint[] }) {
  const data = useMemo(
    () =>
      series.map((p) => ({
        label: shortDate(p.date),
        Platform:
          p.platformCumRoi != null && Number.isFinite(p.platformCumRoi)
            ? Number((p.platformCumRoi * 100).toFixed(2))
            : null,
        You:
          p.youCumRoi != null && Number.isFinite(p.youCumRoi)
            ? Number((p.youCumRoi * 100).toFixed(2))
            : null,
      })),
    [series]
  );

  const yDomain = useMemo(() => {
    const values = data.flatMap((d) =>
      [d.Platform, d.You].filter((v): v is number => v != null && Number.isFinite(v))
    );
    if (!values.length) return [-100, 100] as [number, number];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(8, (max - min) * 0.15);
    return [Math.floor(min - pad), Math.ceil(max + pad)] as [number, number];
  }, [data]);

  if (!data.length) {
    return (
      <div className="flex h-72 items-center justify-center rounded-2xl border border-glass-border/80 bg-transparent px-4 text-center text-sm text-muted">
        No settled points in this window yet for a cumulative ROI chart.
      </div>
    );
  }

  return (
    <div className="relative h-72 overflow-hidden rounded-2xl border border-glass-border/80 bg-transparent px-3 py-4 sm:px-4">
      <div className="mb-3 flex items-center justify-between gap-3 px-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          Cumulative ROI
        </p>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-foreground/80">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: PLATFORM_COLOR }}
            />
            Platform
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: YOU_COLOR }}
            />
            You
          </span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height="85%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid
            stroke="currentColor"
            className="text-foreground/10"
            vertical={false}
            strokeDasharray="4 8"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "currentColor", fontSize: 11, fontWeight: 600 }}
            className="text-muted"
            dy={6}
          />
          <YAxis
            domain={yDomain}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "currentColor", fontSize: 11, fontWeight: 600 }}
            className="text-muted"
            tickFormatter={(v) => `${v}%`}
            width={48}
          />
          <Tooltip
            cursor={{ stroke: "currentColor", strokeOpacity: 0.15, strokeWidth: 1 }}
            content={<ChartTooltip />}
          />
          <Line
            type="monotone"
            dataKey="Platform"
            stroke={PLATFORM_COLOR}
            strokeWidth={2.5}
            dot={{ r: 3, strokeWidth: 0, fill: PLATFORM_COLOR }}
            activeDot={{ r: 5, strokeWidth: 0 }}
            connectNulls
          />
          <Line
            type="monotone"
            dataKey="You"
            stroke={YOU_COLOR}
            strokeWidth={2.5}
            dot={{ r: 3, strokeWidth: 0, fill: YOU_COLOR }}
            activeDot={{ r: 5, strokeWidth: 0 }}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function TopValueSection({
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

export function PlatformBenchmarkCompare({
  title = "Platform vs You",
  showLinks = true,
}: {
  title?: string;
  showLinks?: boolean;
}) {
  const [window, setWindow] = useState<BenchmarkWindow>(DEFAULT_BENCHMARK_WINDOW);
  const [data, setData] = useState<CompareResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (w: BenchmarkWindow) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/benchmark/compare?window=${w}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        setData(null);
        setError(
          res.status === 403
            ? "Portfolio compare needs a provisioned beta account."
            : "Sign in to compare your book to the platform benchmark."
        );
        return;
      }
      if (!res.ok) {
        setData(null);
        setError("Could not load benchmark compare.");
        return;
      }
      const json = (await res.json()) as CompareResponse;
      setData({
        ...json,
        series: Array.isArray(json.series) ? json.series : [],
        topValuePicks: Array.isArray(json.topValuePicks) ? json.topValuePicks : [],
        valueUnlocked: Boolean(json.valueUnlocked),
      });
    } catch {
      setData(null);
      setError("Could not load benchmark compare.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(window);
  }, [load, window]);

  const platform = data?.platform ?? null;
  const you = data?.you ?? null;

  return (
    <section className="space-y-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="type-section-title">{title}</h2>
        {showLinks ? (
          <div className="flex flex-wrap gap-3 text-sm font-semibold">
            <Link href="/portfolio" className="text-primary hover:underline">
              Portfolio
            </Link>
            <Link href="/value" className="text-primary hover:underline">
              Value
            </Link>
          </div>
        ) : null}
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

      {error ? (
        <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      ) : null}

      {loading && !data ? (
        <div
          className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
          aria-busy="true"
        >
          <div className="h-72 animate-pulse rounded-2xl border border-glass-border bg-slate-100/80 dark:bg-slate-900/50" />
          <div className="h-72 animate-pulse rounded-2xl border border-glass-border bg-slate-100/80 dark:bg-slate-900/50" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <CompareChart series={data?.series ?? []} />

            <div className="rounded-2xl border border-glass-border bg-surface/60 p-4">
              <div className="mb-1 grid grid-cols-[1fr_auto_auto] gap-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-muted">
                  Metric
                </p>
                <p className="min-w-[4.5rem] text-right text-[10px] font-semibold uppercase tracking-widest text-muted">
                  Platform
                </p>
                <p className="min-w-[4.5rem] text-right text-[10px] font-semibold uppercase tracking-widest text-muted">
                  You
                </p>
              </div>
              <StatRow
                label="Settled"
                platform={
                  platform && platform.settled > 0
                    ? String(platform.settled)
                    : "-"
                }
                you={you && you.settled > 0 ? String(you.settled) : "-"}
              />
              <StatRow
                label="Hit rate"
                platform={pct(platform?.hitRate)}
                you={pct(you?.hitRate)}
              />
              <StatRow
                label="ROI"
                platform={pct(platform?.roi)}
                you={pct(you?.roi)}
              />
              <StatRow
                label="Avg odds"
                platform={oddsFmt(platform?.avgOdds)}
                you={oddsFmt(you?.avgOdds)}
              />
              <StatRow
                label="Open"
                platform={platform != null ? String(platform.openCount) : "-"}
                you={you != null ? String(you.openCount) : "-"}
              />
            </div>
          </div>

          <TopValueSection
            picks={data?.topValuePicks ?? []}
            unlocked={Boolean(data?.valueUnlocked)}
          />
        </>
      )}
    </section>
  );
}
