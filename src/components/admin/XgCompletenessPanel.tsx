"use client";

import { useMemo, useState } from "react";
import { AdminKpiRow } from "@/components/admin/AdminKpiRow";
import { AdminSection } from "@/components/admin/AdminSection";
import { int, pct } from "@/components/admin/format";
import type {
  GameweekCoveragePayload,
  GameweekCoverageRow,
  LeagueXgCompleteness,
} from "@/lib/admin/gameweek-coverage";

function toneForPct(
  value: number | null,
  passBar: number
): "good" | "ok" | "bad" | "empty" {
  if (value == null || !Number.isFinite(value)) return "empty";
  if (value >= 0.95) return "good";
  if (value >= passBar) return "ok";
  return "bad";
}

function barClass(tone: ReturnType<typeof toneForPct>): string {
  if (tone === "good") return "bg-emerald-500/80";
  if (tone === "ok") return "bg-amber-500/80";
  if (tone === "bad") return "bg-rose-500/80";
  return "bg-slate-300 dark:bg-slate-600";
}

function textClass(tone: ReturnType<typeof toneForPct>): string {
  if (tone === "good") return "text-emerald-700 dark:text-emerald-300";
  if (tone === "ok") return "text-amber-700 dark:text-amber-300";
  if (tone === "bad") return "text-rose-700 dark:text-rose-300";
  return "text-slate-500 dark:text-slate-400";
}

function missingXgGameweeks(
  rows: GameweekCoverageRow[],
  league: LeagueXgCompleteness
): GameweekCoverageRow[] {
  return rows
    .filter(
      (r) =>
        r.seasonId === league.seasonId &&
        r.leagueSmId === league.leagueSmId &&
        r.finished > 0 &&
        (r.providerXgPct == null || r.providerXgPct < 0.95)
    )
    .sort((a, b) => a.gameweek - b.gameweek);
}

export function XgCompletenessPanel({
  coverage,
}: {
  coverage: GameweekCoveragePayload | null;
}) {
  const [view, setView] = useState<"all" | "failing">("all");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const rows = useMemo(() => {
    const list = [...(coverage?.xgByLeague ?? [])];
    list.sort((a, b) => {
      if (a.passes !== b.passes) return a.passes ? 1 : -1;
      return (a.providerXgPct ?? 0) - (b.providerXgPct ?? 0);
    });
    return list;
  }, [coverage?.xgByLeague]);

  const gwRows = coverage?.rows ?? [];

  const visible = useMemo(
    () => (view === "failing" ? rows.filter((r) => !r.passes) : rows),
    [rows, view]
  );

  const kpis = useMemo(() => {
    const passBar = rows[0]?.passBar ?? 0.7;
    const passing = rows.filter((r) => r.passes).length;
    const failing = rows.length - passing;
    const finished = rows.reduce((s, r) => s + r.finished, 0);
    const withXg = rows.reduce((s, r) => s + r.withProviderXg, 0);
    const overall = finished > 0 ? withXg / finished : null;
    const missingGwCount = rows.reduce((sum, league) => {
      return sum + missingXgGameweeks(gwRows, league).length;
    }, 0);
    return {
      passing,
      failing,
      finished,
      withXg,
      overall,
      passBar,
      missingGwCount,
    };
  }, [rows, gwRows]);

  return (
    <AdminSection
      title="xG Completeness"
      tip={
        <p>
          Share of finished fixtures with real (non-proxy) xG on both teams from
          SportMonks, Understat, Wyscout, xGscore, or FootyStats HTML. Pass bar
          is{" "}
          {Math.round(kpis.passBar * 100)}%. Expand a league to see which
          gameweeks still need xG.
        </p>
      }
    >
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div
          className="flex rounded-full border border-glass-border p-0.5"
          role="group"
          aria-label="xG completeness filter"
        >
          {(
            [
              { id: "all" as const, label: "All leagues" },
              { id: "failing" as const, label: "Below bar" },
            ] as const
          ).map((opt) => {
            const active = view === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setView(opt.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-slate-500 hover:text-foreground dark:text-slate-400"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <AdminKpiRow
        items={[
          { label: "Leagues", value: int(rows.length) },
          { label: "Passing", value: int(kpis.passing) },
          { label: "Below bar", value: int(kpis.failing) },
          {
            label: "GWs missing xG",
            value: int(kpis.missingGwCount),
            tip: (
              <p>
                Finished gameweeks under 95% real xG coverage. Expand a league
                for the GW list.
              </p>
            ),
          },
          {
            label: "Overall xG coverage",
            value: pct(kpis.overall),
          },
          {
            label: "Pass bar",
            value: pct(kpis.passBar, 0),
          },
        ]}
      />

      {!visible.length ? (
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
          {view === "failing"
            ? "Every league clears the provider xG pass bar."
            : "No league xG rows yet."}
        </p>
      ) : (
        <ul className="mt-6 space-y-2">
          {visible.map((row) => {
            const key = `${row.seasonId}-${row.leagueSmId ?? "x"}`;
            return (
              <LeagueXgRow
                key={key}
                row={row}
                missingGws={missingXgGameweeks(gwRows, row)}
                expanded={expandedKey === key}
                onToggle={() =>
                  setExpandedKey((cur) => (cur === key ? null : key))
                }
              />
            );
          })}
        </ul>
      )}
    </AdminSection>
  );
}

function LeagueXgRow({
  row,
  missingGws,
  expanded,
  onToggle,
}: {
  row: LeagueXgCompleteness;
  missingGws: GameweekCoverageRow[];
  expanded: boolean;
  onToggle: () => void;
}) {
  const tone = toneForPct(row.providerXgPct, row.passBar);
  const width =
    row.providerXgPct != null
      ? `${Math.max(0, Math.min(100, row.providerXgPct * 100))}%`
      : "0%";
  const missing = Math.max(0, row.finished - row.withProviderXg);

  return (
    <li className="rounded-xl border border-glass-border/80 bg-surface/30">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="w-full px-4 py-3 text-left transition hover:bg-surface/50"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">
                {row.leagueName}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  row.passes
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                }`}
              >
                {row.passes ? "Pass" : "Below bar"}
              </span>
              {missingGws.length > 0 ? (
                <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                  {missingGws.length} GW
                  {missingGws.length === 1 ? "" : "s"} incomplete
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {int(row.withProviderXg)}/{int(row.finished)} finished with real
              xG
              {missing > 0 ? ` · ${int(missing)} still proxy/missing` : ""}
              {missingGws.length
                ? ` · click for GW list`
                : ""}
            </p>
          </div>
          <span
            className={`text-sm font-semibold tabular-nums ${textClass(tone)}`}
          >
            {pct(row.providerXgPct)}
          </span>
        </div>
        <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80">
          <div
            className="absolute inset-y-0 w-px bg-slate-500/70 dark:bg-slate-300/70"
            style={{ left: `${row.passBar * 100}%` }}
            title={`Pass bar ${pct(row.passBar, 0)}`}
          />
          <div
            className={`h-full rounded-full ${barClass(tone)}`}
            style={{ width }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[10px] uppercase tracking-wide text-slate-400">
          <span>0%</span>
          <span>Bar {pct(row.passBar, 0)}</span>
          <span>100%</span>
        </div>
      </button>

      {expanded ? (
        <div className="border-t border-glass-border/70 px-4 py-3">
          {missingGws.length === 0 ? (
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              Every finished gameweek is at ≥95% real xG.
            </p>
          ) : (
            <>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Gameweeks still missing real xG
              </p>
              <div className="flex flex-wrap gap-1.5">
                {missingGws.map((gw) => {
                  const miss = Math.max(0, gw.finished - gw.withProviderXg);
                  return (
                    <span
                      key={`${gw.seasonId}-${gw.gameweek}`}
                      className="rounded-lg border border-rose-500/25 bg-rose-500/5 px-2.5 py-1.5 text-xs tabular-nums"
                      title={`${int(gw.withProviderXg)}/${int(gw.finished)} with real xG`}
                    >
                      <span className="font-semibold text-foreground">
                        GW {gw.gameweek}
                      </span>
                      <span className="ml-1.5 text-slate-500 dark:text-slate-400">
                        {pct(gw.providerXgPct)} · {int(miss)} missing
                      </span>
                    </span>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}
