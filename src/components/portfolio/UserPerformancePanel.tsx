"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TopValueSection } from "@/components/benchmark/TopValueSection";
import { InfoTip } from "@/components/ui/InfoTip";
import type { CumulativeRoiPoint } from "@/lib/benchmark/series";
import {
  BENCHMARK_WINDOWS,
  DEFAULT_BENCHMARK_WINDOW,
  type BenchmarkWindow,
} from "@/lib/benchmark/windows";
import type { PortfolioPerformance } from "@/lib/portfolio/performance";

const LINE_COLOR = "#0ea5e9";

const METRIC_TIPS = {
  Settled: "Number of your bets that finished in this window.",
  "Hit rate":
    "Share of your settled bets that won in this window. Past results are not indicative of future results.",
  ROI: "Return on your real stakes for bets settled in this window. Research metrics - not betting advice.",
  "Avg odds":
    "Mean book odds across your open bets plus those settled in this window.",
  Open: "Your bets still awaiting kickoff or settlement.",
} as const;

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

function StatRow({
  label,
  value,
}: {
  label: keyof typeof METRIC_TIPS;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-glass-border/70 py-2.5 last:border-b-0">
      <div className="flex min-w-0 items-center gap-1.5">
        <p className="text-xs text-muted">{label}</p>
        <InfoTip label={label} size="sm" side="top">
          <p>{METRIC_TIPS[label]}</p>
        </InfoTip>
      </div>
      <p className="text-right text-sm font-bold tabular-nums text-foreground">
        {value}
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
  payload?: Array<{ value?: unknown }>;
  label?: string | number;
}) {
  if (!active || !payload?.length) return null;
  const n = Number(payload[0]?.value);
  return (
    <div
      className="chart-float-tooltip min-w-[7rem] rounded-xl px-3 py-2.5 text-xs"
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
      <p className="flex items-center justify-between gap-3">
        <span>ROI</span>
        <span className="font-semibold tabular-nums">
          {Number.isFinite(n) ? `${n.toFixed(1)}%` : "-"}
        </span>
      </p>
    </div>
  );
}

function RoiChart({ series }: { series: CumulativeRoiPoint[] }) {
  const data = useMemo(
    () =>
      series.map((p) => ({
        label: shortDate(p.date),
        roi: Number((p.cumRoi * 100).toFixed(2)),
      })),
    [series]
  );

  const yDomain = useMemo((): [number, number] => {
    if (!data.length) return [-100, 100];
    const values = data.map((d) => d.roi);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(8, (max - min) * 0.15);
    return [Math.floor(min - pad), Math.ceil(max + pad)];
  }, [data]);

  if (!data.length) {
    return (
      <div className="flex h-72 items-center justify-center rounded-2xl border border-glass-border/80 bg-transparent px-4 text-center text-sm text-muted">
        None of your bets have settled in this window yet.
      </div>
    );
  }

  return (
    <div className="relative h-72 overflow-hidden rounded-2xl border border-glass-border/80 bg-transparent px-3 py-4 sm:px-4">
      <p className="mb-3 px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
        Your cumulative ROI
      </p>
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
            dataKey="roi"
            stroke={LINE_COLOR}
            strokeWidth={2.5}
            dot={{ r: 3, strokeWidth: 0, fill: LINE_COLOR }}
            activeDot={{ r: 5, strokeWidth: 0 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** The signed-in user's own betting results. Never shows platform results. */
export function UserPerformancePanel({
  showLinks = false,
  showValuePicks = false,
  initialData = null,
}: {
  showLinks?: boolean;
  showValuePicks?: boolean;
  /** Server-loaded results; the first client fetch is skipped when present. */
  initialData?: PortfolioPerformance | null;
}) {
  const [window, setWindow] = useState<BenchmarkWindow>(
    initialData?.window ?? DEFAULT_BENCHMARK_WINDOW
  );
  const [data, setData] = useState<PortfolioPerformance | null>(initialData);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialData);
  const loadedWindow = useRef<BenchmarkWindow | null>(initialData?.window ?? null);
  const latestRequest = useRef(0);

  const load = useCallback(async (w: BenchmarkWindow) => {
    const requestId = ++latestRequest.current;
    loadedWindow.current = null;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/portfolio/performance?window=${w}&picks=${showValuePicks ? 1 : 0}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (requestId !== latestRequest.current) return;
      if (!res.ok) {
        setData(null);
        setError(
          res.status === 401
            ? "Sign in to see your performance."
            : res.status === 403
              ? "Tracking your bets and performance needs portfolio access, included on the Oracle plan."
              : "Could not load your performance."
        );
        return;
      }
      const body = (await res.json()) as PortfolioPerformance;
      if (requestId !== latestRequest.current) return;
      setData(body);
      loadedWindow.current = w;
    } catch {
      if (requestId !== latestRequest.current) return;
      setData(null);
      setError("Could not load your performance.");
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [showValuePicks]);

  useEffect(() => {
    if (loadedWindow.current === window) return;
    void load(window);
  }, [load, window]);

  const you = data?.you ?? null;

  return (
    <section className="space-y-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="type-section-title">Your performance</h2>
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
            {id}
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
          {error ? null : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <RoiChart series={data?.series ?? []} />

              <div className="rounded-2xl border border-glass-border bg-surface/60 p-4">
                <StatRow
                  label="Settled"
                  value={you != null ? String(you.settled) : "-"}
                />
                <StatRow label="Hit rate" value={pct(you?.hitRate)} />
                <StatRow label="ROI" value={pct(you?.roi)} />
                <StatRow label="Avg odds" value={oddsFmt(you?.avgOdds)} />
                <StatRow
                  label="Open"
                  value={you != null ? String(you.openCount) : "-"}
                />
              </div>
            </div>
          )}

          {showValuePicks ? (
            <TopValueSection
              picks={data?.topValuePicks ?? []}
              unlocked={Boolean(data?.valueUnlocked)}
            />
          ) : null}
        </>
      )}
    </section>
  );
}
