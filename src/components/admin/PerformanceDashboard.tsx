"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminChart } from "@/components/admin/AdminChart";
import {
  ADMIN_CHART,
  ADMIN_CHART_MARGIN,
} from "@/components/admin/chart-theme";
import { AdminKpiRow } from "@/components/admin/AdminKpiRow";
import { AdminSection } from "@/components/admin/AdminSection";
import { AdminTable, AdminTd } from "@/components/admin/AdminTable";
import {
  int,
  num,
  pct,
  shortDate,
  shortDateTime,
} from "@/components/admin/format";
import { LaneToggle } from "@/components/admin/LaneToggle";
import type { CalibrationGapsPayload } from "@/lib/admin/calibration-gaps";
import type { ClvSummaryPayload } from "@/lib/admin/clv-summary";
import type { EvVsActualPayload } from "@/lib/admin/ev-vs-actual";
import type { OddsWeekCurvePayload } from "@/lib/admin/odds-week-curve";
import {
  ODDS_CURVE_FAMILIES,
  type OddsCurveFamily,
} from "@/lib/admin/odds-week-curve";
import type { PerformanceLedgerPayload } from "@/lib/admin/performance-ledger";
import {
  DEFAULT_ADMIN_RELIABILITY_MIN,
  type AdminReliabilityMin,
} from "@/lib/admin/reliability-lane";
import {
  ADMIN_WINDOWS,
  DEFAULT_ADMIN_WINDOW,
  type AdminWindow,
} from "@/lib/admin/windows";

const WINDOW_LABELS: Record<AdminWindow, string> = {
  "7d": "7d",
  "30d": "30d",
  season: "Season",
  all: "All",
};

const FAMILY_LABELS: Record<OddsCurveFamily, string> = {
  all: "All",
  "1x2": "1X2",
  ou: "O/U",
  btts: "BTTS",
};

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string | number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-glass-border/70 bg-surface px-3 py-2 text-sm shadow-sm">
      <p className="mb-1 text-slate-500 dark:text-slate-400">{label}</p>
      {payload.map((p) => (
        <p key={String(p.name)} className="tabular-nums text-foreground">
          <span style={{ color: p.color }}>{p.name}</span>:{" "}
          {typeof p.value === "number" ? p.value.toFixed(3) : "-"}
        </p>
      ))}
    </div>
  );
}

export function PerformanceDashboard() {
  const [reliabilityMin, setReliabilityMin] = useState<AdminReliabilityMin>(
    DEFAULT_ADMIN_RELIABILITY_MIN
  );
  const [window, setWindow] = useState<AdminWindow>(DEFAULT_ADMIN_WINDOW);
  const [family, setFamily] = useState<OddsCurveFamily>("all");

  const [ledger, setLedger] = useState<PerformanceLedgerPayload | null>(null);
  const [ev, setEv] = useState<EvVsActualPayload | null>(null);
  const [odds, setOdds] = useState<OddsWeekCurvePayload | null>(null);
  const [clv, setClv] = useState<ClvSummaryPayload | null>(null);
  const [calibration, setCalibration] =
    useState<CalibrationGapsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const q = `window=${window}&reliabilityMin=${reliabilityMin}`;
      try {
        const [ledgerRes, evRes, oddsRes, clvRes, calRes] = await Promise.all([
          fetch(`/api/admin/performance-ledger?${q}`, {
            credentials: "same-origin",
          }),
          fetch(`/api/admin/ev-vs-actual?${q}`, { credentials: "same-origin" }),
          fetch(
            `/api/admin/odds-week-curve?windowHours=168&family=${family}`,
            { credentials: "same-origin" }
          ),
          fetch(`/api/admin/clv-summary?${q}`, { credentials: "same-origin" }),
          fetch(`/api/admin/calibration-gaps`, { credentials: "same-origin" }),
        ]);

        if (
          !ledgerRes.ok ||
          !evRes.ok ||
          !oddsRes.ok ||
          !clvRes.ok ||
          !calRes.ok
        ) {
          throw new Error("Failed to load performance data");
        }

        const [
          ledgerJson,
          evJson,
          oddsJson,
          clvJson,
          calJson,
        ] = await Promise.all([
          ledgerRes.json() as Promise<PerformanceLedgerPayload>,
          evRes.json() as Promise<EvVsActualPayload>,
          oddsRes.json() as Promise<OddsWeekCurvePayload>,
          clvRes.json() as Promise<ClvSummaryPayload>,
          calRes.json() as Promise<CalibrationGapsPayload>,
        ]);

        if (!cancelled) {
          setLedger(ledgerJson);
          setEv(evJson);
          setOdds(oddsJson);
          setClv(clvJson);
          setCalibration(calJson);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Load failed");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [reliabilityMin, window, family]);

  const compareSeries = useMemo(
    () =>
      (ledger?.series ?? []).map((p) => ({
        date: shortDate(p.date),
        Platform: p.platformCumRoi != null ? p.platformCumRoi * 100 : null,
        Portfolios: p.youCumRoi != null ? p.youCumRoi * 100 : null,
      })),
    [ledger]
  );

  const evSeries = useMemo(
    () =>
      (ev?.series ?? []).map((p) => ({
        date: shortDate(p.date),
        Expected: p.cumExpectedPnl,
        Actual: p.cumActualPnl,
      })),
    [ev]
  );

  const oddsSeries = useMemo(
    () =>
      (odds?.points ?? []).map((p) => ({
        label: `${p.hoursToKickoff}h`,
        "Avg odds": p.avgOdds,
        n: p.n,
      })),
    [odds]
  );

  if (loading && !ledger) {
    return <p className="mt-8 text-sm text-slate-500">Loading performance…</p>;
  }

  if (error) {
    return <p className="mt-8 text-sm text-red-600 dark:text-red-400">{error}</p>;
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <LaneToggle value={reliabilityMin} onChange={setReliabilityMin} />
        <div
          className="flex flex-wrap gap-3"
          role="group"
          aria-label="Time window"
        >
          {ADMIN_WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWindow(w)}
              className={
                window === w
                  ? "text-sm font-semibold text-foreground underline underline-offset-4"
                  : "text-sm font-semibold text-slate-500 transition hover:text-foreground dark:text-slate-400"
              }
              aria-pressed={window === w}
            >
              {WINDOW_LABELS[w]}
            </button>
          ))}
        </div>
      </div>

      <AdminSection
        title="Qualifying ledger"
        tip={
          <p>
            Platform picks with OVR ≥ 70 and Reliability ≥ {reliabilityMin}.
            Flat €1 stake on the platform ledger. Research metrics - not betting
            advice.
          </p>
        }
      >
        <AdminKpiRow
          items={[
            {
              label: "Settled",
              value: int(ledger?.platform.settled),
            },
            {
              label: "Hit rate",
              value: pct(ledger?.platform.hitRate),
            },
            {
              label: "ROI",
              value: pct(ledger?.platform.roi),
            },
            {
              label: "Open",
              value: int(ledger?.platform.openCount),
            },
            {
              label: "Avg odds",
              value: num(ledger?.platform.avgOdds),
            },
            {
              label: "Stake at risk",
              value: `€${num(ledger?.platform.stakeAtRisk, 0)}`,
              tip: <p>Sum of stakes on still-open qualifying picks.</p>,
            },
          ]}
        />
      </AdminSection>

      <AdminSection
        title="Platform vs portfolios"
        tip={
          <p>
            Cumulative ROI for the platform lane versus all beta portfolio
            positions combined (no per-user breakdown).
          </p>
        }
      >
        <AdminKpiRow
          items={[
            {
              label: "Portfolio settled",
              value: int(ledger?.portfolios.settled),
            },
            {
              label: "Portfolio hit rate",
              value: pct(ledger?.portfolios.hitRate),
            },
            {
              label: "Portfolio ROI",
              value: pct(ledger?.portfolios.roi),
            },
            {
              label: "Portfolio open",
              value: int(ledger?.portfolios.openCount),
            },
          ]}
        />
        <div className="mt-6">
          <AdminChart>
            <LineChart data={compareSeries} margin={ADMIN_CHART_MARGIN}>
              <CartesianGrid stroke={ADMIN_CHART.grid} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tick={{ fill: ADMIN_CHART.axis, fontSize: 12 }}
              />
              <YAxis
                tick={{ fill: ADMIN_CHART.axis, fontSize: 12 }}
                unit="%"
              />
              <Tooltip content={<ChartTooltip />} />
              <Legend />
              <Line
                type="monotone"
                dataKey="Platform"
                stroke={ADMIN_CHART.primary}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="Portfolios"
                stroke={ADMIN_CHART.secondary}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </AdminChart>
        </div>
      </AdminSection>

      <AdminSection
        title="By market"
        tip={<p>Settled volume and hit rate for the active reliability lane.</p>}
      >
        <AdminTable
          headers={["Market", "Settled", "Hit rate", "ROI", "Open"]}
          empty={!ledger?.byMarket.length}
        >
          {(ledger?.byMarket ?? []).map((row) => (
            <tr key={row.key} className="border-b border-glass-border/40">
              <AdminTd>{row.label}</AdminTd>
              <AdminTd mono>{int(row.settled)}</AdminTd>
              <AdminTd mono>{pct(row.hitRate)}</AdminTd>
              <AdminTd mono>{pct(row.roi)}</AdminTd>
              <AdminTd mono>{int(row.openCount)}</AdminTd>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>

      <AdminSection title="By league">
        <AdminTable
          headers={["League", "Settled", "Hit rate", "ROI", "Open"]}
          empty={!ledger?.byLeague.length}
        >
          {(ledger?.byLeague ?? []).map((row) => (
            <tr key={row.key} className="border-b border-glass-border/40">
              <AdminTd>{row.label}</AdminTd>
              <AdminTd mono>{int(row.settled)}</AdminTd>
              <AdminTd mono>{pct(row.hitRate)}</AdminTd>
              <AdminTd mono>{pct(row.roi)}</AdminTd>
              <AdminTd mono>{int(row.openCount)}</AdminTd>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>

      <AdminSection
        title="EV vs actual return"
        tip={
          <p>
            Expected P&L uses stake * (model probability * book odds - 1) at
            settle time. Actual is realized ledger P&L. Cumulative by settle
            day.
          </p>
        }
      >
        <AdminKpiRow
          items={[
            { label: "Expected P&L", value: `€${num(ev?.totals.expectedPnl)}` },
            { label: "Actual P&L", value: `€${num(ev?.totals.actualPnl)}` },
            { label: "Settled N", value: int(ev?.totals.n) },
          ]}
        />
        <div className="mt-6">
          <AdminChart>
            <LineChart data={evSeries} margin={ADMIN_CHART_MARGIN}>
              <CartesianGrid stroke={ADMIN_CHART.grid} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tick={{ fill: ADMIN_CHART.axis, fontSize: 12 }}
              />
              <YAxis tick={{ fill: ADMIN_CHART.axis, fontSize: 12 }} />
              <Tooltip content={<ChartTooltip />} />
              <Legend />
              <Line
                type="monotone"
                dataKey="Expected"
                stroke={ADMIN_CHART.primary}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="Actual"
                stroke={ADMIN_CHART.secondary}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </AdminChart>
        </div>
      </AdminSection>

      <AdminSection
        title="Average odds through the week"
        tip={
          <p>
            Mean decimal odds from snapshots, bucketed by hours before kickoff.
            Coverage depends on PropLine / Odds API archive density.
          </p>
        }
      >
        <div
          className="mb-4 flex flex-wrap gap-3"
          role="group"
          aria-label="Odds family"
        >
          {ODDS_CURVE_FAMILIES.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFamily(f)}
              className={
                family === f
                  ? "text-sm font-semibold text-foreground underline underline-offset-4"
                  : "text-sm font-semibold text-slate-500 transition hover:text-foreground dark:text-slate-400"
              }
              aria-pressed={family === f}
            >
              {FAMILY_LABELS[f]}
            </button>
          ))}
        </div>
        <AdminChart>
          <LineChart data={oddsSeries} margin={ADMIN_CHART_MARGIN}>
            <CartesianGrid stroke={ADMIN_CHART.grid} strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              tick={{ fill: ADMIN_CHART.axis, fontSize: 12 }}
              reversed
            />
            <YAxis
              domain={["auto", "auto"]}
              tick={{ fill: ADMIN_CHART.axis, fontSize: 12 }}
            />
            <Tooltip content={<ChartTooltip />} />
            <Legend />
            <Line
              type="monotone"
              dataKey="Avg odds"
              stroke={ADMIN_CHART.primary}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </LineChart>
        </AdminChart>
      </AdminSection>

      <AdminSection
        title="Closing-line value"
        tip={
          <p>
            CLV is closing odds / taken odds - 1 using the last snapshot before
            kickoff. Positive means a better price than close. Coverage % shows
            how many settled picks had a usable closing snapshot.
          </p>
        }
      >
        <AdminKpiRow
          items={[
            { label: "Settled", value: int(clv?.n) },
            { label: "Covered", value: int(clv?.covered) },
            { label: "Coverage", value: pct(clv?.coveragePct) },
            { label: "Mean CLV", value: pct(clv?.meanClv) },
            { label: "Beat close", value: pct(clv?.beatClosePct) },
          ]}
        />
        <div className="mt-6 grid gap-10 lg:grid-cols-2">
          <AdminTable
            headers={["League", "N", "Mean CLV", "Beat close"]}
            empty={!clv?.byLeague.length}
          >
            {(clv?.byLeague ?? []).map((row) => (
              <tr key={row.key} className="border-b border-glass-border/40">
                <AdminTd>{row.label}</AdminTd>
                <AdminTd mono>{int(row.n)}</AdminTd>
                <AdminTd mono>{pct(row.meanClv)}</AdminTd>
                <AdminTd mono>{pct(row.beatClosePct)}</AdminTd>
              </tr>
            ))}
          </AdminTable>
          <AdminTable
            headers={["Family", "N", "Mean CLV", "Beat close"]}
            empty={!clv?.byFamily.length}
          >
            {(clv?.byFamily ?? []).map((row) => (
              <tr key={row.key} className="border-b border-glass-border/40">
                <AdminTd>{row.label}</AdminTd>
                <AdminTd mono>{int(row.n)}</AdminTd>
                <AdminTd mono>{pct(row.meanClv)}</AdminTd>
                <AdminTd mono>{pct(row.beatClosePct)}</AdminTd>
              </tr>
            ))}
          </AdminTable>
        </div>
      </AdminSection>

      <AdminSection
        title="Calibration gaps"
        tip={
          <p>
            Avg predicted probability minus hit rate by league and market.
            Source: {calibration?.source ?? "-"}.
          </p>
        }
      >
        <AdminTable
          headers={[
            "League",
            "Market",
            "N",
            "Hit rate",
            "Avg pred",
            "Gap",
          ]}
          empty={!calibration?.rows.length}
        >
          {(calibration?.rows ?? []).slice(0, 80).map((row) => (
            <tr
              key={`${row.leagueSmId}-${row.marketId}-${row.marketKey}`}
              className="border-b border-glass-border/40"
            >
              <AdminTd>{row.leagueName}</AdminTd>
              <AdminTd>
                {row.marketId}
                {row.marketKey ? ` / ${row.marketKey}` : ""}
              </AdminTd>
              <AdminTd mono>{int(row.n)}</AdminTd>
              <AdminTd mono>{pct(row.hitRate)}</AdminTd>
              <AdminTd mono>{pct(row.avgPred)}</AdminTd>
              <AdminTd mono>{pct(row.calibrationGap)}</AdminTd>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>

      <AdminSection
        title="Open qualifying picks"
        tip={
          <p>
            Still-open ledger rows for OVR ≥ 70 and Reliability ≥{" "}
            {reliabilityMin}. Move is current board odds minus odds when the
            pick first qualified (positive = longer).
          </p>
        }
      >
        <AdminTable
          headers={[
            "Kickoff",
            "Match",
            "Market",
            "League",
            "OVR",
            "Rel",
            "Odds",
            "Move",
            "Stake",
          ]}
          empty={!ledger?.openPicks.length}
        >
          {(ledger?.openPicks ?? []).map((row) => (
            <tr key={row.id} className="border-b border-glass-border/40">
              <AdminTd mono>{shortDateTime(row.kickoffAt)}</AdminTd>
              <AdminTd>
                {row.homeTeam ?? "Home"} - {row.awayTeam ?? "Away"}
              </AdminTd>
              <AdminTd>{row.marketLabel}</AdminTd>
              <AdminTd>{row.leagueName}</AdminTd>
              <AdminTd mono>{int(row.ovrScore)}</AdminTd>
              <AdminTd mono>{int(row.reliabilityScore)}</AdminTd>
              <AdminTd mono>{num(row.bookOdds)}</AdminTd>
              <AdminTd mono>
                {row.oddsMove == null
                  ? "-"
                  : `${row.oddsMove > 0 ? "+" : ""}${row.oddsMove.toFixed(2)}`}
              </AdminTd>
              <AdminTd mono>{num(row.stake, 0)}</AdminTd>
            </tr>
          ))}
        </AdminTable>
      </AdminSection>
    </div>
  );
}
