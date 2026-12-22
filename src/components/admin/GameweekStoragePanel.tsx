"use client";

import { useMemo, useState } from "react";
import { AdminKpiRow } from "@/components/admin/AdminKpiRow";
import { AdminSection } from "@/components/admin/AdminSection";
import { AdminTable, AdminTd } from "@/components/admin/AdminTable";
import { int, pct } from "@/components/admin/format";
import type {
  GameweekCoveragePayload,
  GameweekCoverageRow,
} from "@/lib/admin/gameweek-coverage";

type LayerKey = "providerXgPct" | "eventsPct" | "featuresPct" | "payloadPct";

const LAYERS: Array<{ key: LayerKey; short: string; label: string }> = [
  { key: "providerXgPct", short: "xG", label: "Provider xG" },
  { key: "eventsPct", short: "Evt", label: "Events" },
  { key: "featuresPct", short: "Feat", label: "L2 features" },
  { key: "payloadPct", short: "Pay", label: "Raw payload" },
];

type LeagueSummary = {
  seasonId: number;
  leagueSmId: number | null;
  leagueName: string;
  gameweeks: GameweekCoverageRow[];
  fixtures: number;
  finished: number;
  gwCount: number;
  finishedGwCount: number;
  gapGwCount: number;
  providerXgPct: number | null;
  eventsPct: number | null;
  featuresPct: number | null;
  payloadPct: number | null;
  weakest: { key: LayerKey; label: string; pct: number | null } | null;
};

type ViewMode = "overview" | "gaps";

function meanPct(
  rows: GameweekCoverageRow[],
  key: LayerKey
): number | null {
  let sum = 0;
  let n = 0;
  for (const row of rows) {
    if (row.finished <= 0) continue;
    const v = row[key];
    if (v == null || !Number.isFinite(v)) continue;
    sum += v;
    n += 1;
  }
  return n > 0 ? sum / n : null;
}

function weightedLayerPct(
  rows: GameweekCoverageRow[],
  key: LayerKey
): number | null {
  let num = 0;
  let den = 0;
  for (const row of rows) {
    if (row.finished <= 0) continue;
    den += row.finished;
    if (key === "providerXgPct") num += row.withProviderXg;
    else if (key === "eventsPct") num += row.withEvents;
    else if (key === "featuresPct") num += row.withFeatures;
    else num += row.withPayload;
  }
  if (den <= 0) return null;
  return num / den;
}

function layerTone(value: number | null): "good" | "ok" | "bad" | "empty" {
  if (value == null || !Number.isFinite(value)) return "empty";
  if (value >= 0.95) return "good";
  if (value >= 0.7) return "ok";
  return "bad";
}

function toneBarClass(tone: ReturnType<typeof layerTone>): string {
  if (tone === "good") return "bg-emerald-500/80";
  if (tone === "ok") return "bg-amber-500/80";
  if (tone === "bad") return "bg-rose-500/80";
  return "bg-slate-300 dark:bg-slate-600";
}

function toneTextClass(tone: ReturnType<typeof layerTone>): string {
  if (tone === "good") return "text-emerald-700 dark:text-emerald-300";
  if (tone === "ok") return "text-amber-700 dark:text-amber-300";
  if (tone === "bad") return "text-rose-700 dark:text-rose-300";
  return "text-slate-500 dark:text-slate-400";
}

function gwHasGap(row: GameweekCoverageRow): boolean {
  if (row.finished <= 0) return false;
  return LAYERS.some((layer) => {
    const v = row[layer.key];
    return v == null || v < 0.95;
  });
}

function buildLeagueSummaries(
  rows: GameweekCoverageRow[],
  seasons: GameweekCoveragePayload["seasons"] = []
): LeagueSummary[] {
  const byLeague = new Map<string, GameweekCoverageRow[]>();
  for (const row of rows) {
    const key = `${row.seasonId}:${row.leagueSmId ?? "x"}`;
    const list = byLeague.get(key) ?? [];
    list.push(row);
    byLeague.set(key, list);
  }

  // Always surface every season in the payload, even if GW rows are empty.
  for (const season of seasons) {
    const key = `${season.seasonId}:${season.leagueSmId ?? "x"}`;
    if (!byLeague.has(key)) byLeague.set(key, []);
  }

  return [...byLeague.entries()]
    .map(([mapKey, gameweeks]) => {
      const sorted = [...gameweeks].sort((a, b) => a.gameweek - b.gameweek);
      const seasonMeta = seasons.find(
        (s) => `${s.seasonId}:${s.leagueSmId ?? "x"}` === mapKey
      );
      const first = sorted[0];
      const seasonId = first?.seasonId ?? seasonMeta?.seasonId ?? 0;
      const leagueSmId = first?.leagueSmId ?? seasonMeta?.leagueSmId ?? null;
      const leagueName =
        first?.leagueName ?? seasonMeta?.leagueName ?? "Unknown";
      const fixtures = sorted.reduce((s, r) => s + r.fixtures, 0);
      const finished = sorted.reduce((s, r) => s + r.finished, 0);
      const finishedGwCount = sorted.filter((r) => r.finished > 0).length;
      const gapGwCount = sorted.filter(gwHasGap).length;
      const layers = LAYERS.map((layer) => ({
        key: layer.key,
        label: layer.label,
        pct: weightedLayerPct(sorted, layer.key),
      }));
      const weakest = [...layers]
        .filter((l) => l.pct != null)
        .sort((a, b) => (a.pct ?? 1) - (b.pct ?? 1))[0] ?? null;

      return {
        seasonId,
        leagueSmId,
        leagueName,
        gameweeks: sorted,
        fixtures,
        finished,
        gwCount: sorted.length,
        finishedGwCount,
        gapGwCount,
        providerXgPct: weightedLayerPct(sorted, "providerXgPct"),
        eventsPct: weightedLayerPct(sorted, "eventsPct"),
        featuresPct: weightedLayerPct(sorted, "featuresPct"),
        payloadPct: weightedLayerPct(sorted, "payloadPct"),
        weakest,
      };
    })
    .sort((a, b) => {
      // Gaps first, then name.
      if (a.gapGwCount !== b.gapGwCount) return b.gapGwCount - a.gapGwCount;
      return a.leagueName.localeCompare(b.leagueName);
    });
}

function CoverageMeter({
  label,
  value,
}: {
  label: string;
  value: number | null;
}) {
  const tone = layerTone(value);
  const width =
    value != null && Number.isFinite(value)
      ? `${Math.max(0, Math.min(100, value * 100))}%`
      : "0%";

  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </span>
        <span className={`text-xs tabular-nums ${toneTextClass(tone)}`}>
          {pct(value)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80">
        <div
          className={`h-full rounded-full transition-[width] ${toneBarClass(tone)}`}
          style={{ width }}
        />
      </div>
    </div>
  );
}

function GwStatusDot({ row }: { row: GameweekCoverageRow }) {
  if (row.finished <= 0) {
    return (
      <span
        className="inline-block h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600"
        title={`GW ${row.gameweek}: no finished fixtures`}
      />
    );
  }
  const worst = Math.min(
    ...LAYERS.map((l) => row[l.key]).filter(
      (v): v is number => v != null && Number.isFinite(v)
    )
  );
  const tone = layerTone(Number.isFinite(worst) ? worst : null);
  const cls =
    tone === "good"
      ? "bg-emerald-500"
      : tone === "ok"
        ? "bg-amber-500"
        : tone === "bad"
          ? "bg-rose-500"
          : "bg-slate-300 dark:bg-slate-600";
  return (
    <span
      className={`inline-block h-2 w-2 rounded-full ${cls}`}
      title={`GW ${row.gameweek}: weakest layer ${pct(
        Number.isFinite(worst) ? worst : null
      )}`}
    />
  );
}

export function GameweekStoragePanel({
  coverage,
  seasonId,
  onSeasonChange,
}: {
  coverage: GameweekCoveragePayload | null;
  seasonId: string;
  onSeasonChange: (next: string) => void;
}) {
  const [view, setView] = useState<ViewMode>("overview");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [detailGw, setDetailGw] = useState<string | null>(null);

  const summaries = useMemo(
    () =>
      buildLeagueSummaries(coverage?.rows ?? [], coverage?.seasons ?? []),
    [coverage?.rows, coverage?.seasons]
  );

  const visibleSummaries = useMemo(() => {
    if (view === "gaps") {
      return summaries.filter((s) => s.gapGwCount > 0);
    }
    return summaries;
  }, [summaries, view]);

  const totals = useMemo(() => {
    const gapLeagues = summaries.filter((s) => s.gapGwCount > 0).length;
    const gapGws = summaries.reduce((s, r) => s + r.gapGwCount, 0);
    const finished = summaries.reduce((s, r) => s + r.finished, 0);
    const finishedGws = summaries.reduce((s, r) => s + r.finishedGwCount, 0);
    const avgXg = meanPct(
      summaries.flatMap((s) => s.gameweeks),
      "providerXgPct"
    );
    return {
      gapLeagues,
      gapGws,
      finished,
      finishedGws,
      avgXg,
      leagues: summaries.length,
    };
  }, [summaries]);

  return (
    <AdminSection
      title="Gameweek Storage"
      tip={
        <p>
          Overview by league first. Expand a league for per-gameweek coverage of
          provider xG, events (SportMonks goals/cards/subs timeline), L2
          features, and raw payload on finished matches. Green ≥95%, amber ≥70%,
          red below.
        </p>
      }
    >
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="text-sm text-slate-500 dark:text-slate-400">
          Season
          <select
            className="ml-2 rounded-md border border-glass-border bg-transparent px-2 py-1 text-sm text-foreground"
            value={seasonId}
            onChange={(e) => onSeasonChange(e.target.value)}
          >
            <option value="">All</option>
            {(coverage?.seasons ?? []).map((s) => (
              <option key={s.seasonId} value={String(s.seasonId)}>
                {s.leagueName} ({s.seasonId})
              </option>
            ))}
          </select>
        </label>
        <div
          className="flex rounded-full border border-glass-border p-0.5"
          role="group"
          aria-label="Gameweek storage view"
        >
          {(
            [
              { id: "overview" as const, label: "Overview" },
              { id: "gaps" as const, label: "Gaps only" },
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
          { label: "Leagues", value: int(totals.leagues) },
          {
            label: "Leagues with gaps",
            value: int(totals.gapLeagues),
            tip: <p>At least one finished gameweek under 95% on any layer.</p>,
          },
          {
            label: "GWs with gaps",
            value: int(totals.gapGws),
          },
          {
            label: "Finished GWs",
            value: int(totals.finishedGws),
          },
          {
            label: "Finished fixtures",
            value: int(totals.finished),
          },
          {
            label: "Avg xG coverage",
            value: pct(totals.avgXg),
            tip: (
              <p>
                Mean real xG % (SportMonks / uploads) across finished gameweeks.
              </p>
            ),
          },
        ]}
      />

      {!visibleSummaries.length ? (
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
          {view === "gaps"
            ? "No coverage gaps on finished gameweeks."
            : "No gameweek rows yet."}
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {visibleSummaries.map((league) => {
            const key = `${league.seasonId}:${league.leagueSmId ?? "x"}`;
            const open = expandedKey === key;
            const gwRange =
              league.gameweeks.length > 0
                ? `GW ${league.gameweeks[0].gameweek}-${league.gameweeks[league.gameweeks.length - 1].gameweek}`
                : "-";

            return (
              <li
                key={key}
                className="rounded-xl border border-glass-border/80 bg-surface/30"
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => {
                    setExpandedKey(open ? null : key);
                    setDetailGw(null);
                  }}
                  className="flex w-full flex-col gap-3 px-4 py-3 text-left transition hover:bg-surface/50 sm:flex-row sm:items-center sm:gap-6"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {league.leagueName}
                      </span>
                      {league.gapGwCount > 0 ? (
                        <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          {league.gapGwCount} gap
                          {league.gapGwCount === 1 ? "" : "s"}
                        </span>
                      ) : league.finishedGwCount > 0 ? (
                        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Complete
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Upcoming
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 type-meta text-slate-500 dark:text-slate-400">
                      {gwRange} · {int(league.finished)}/{int(league.fixtures)}{" "}
                      finished
                      {league.weakest?.pct != null
                        ? ` · weakest ${league.weakest.label} ${pct(league.weakest.pct)}`
                        : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {league.gameweeks.map((gw) => (
                        <GwStatusDot
                          key={`${gw.seasonId}-${gw.gameweek}`}
                          row={gw}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="grid w-full grid-cols-2 gap-3 sm:w-[18rem] sm:shrink-0">
                    <CoverageMeter label="xG" value={league.providerXgPct} />
                    <CoverageMeter label="Events" value={league.eventsPct} />
                    <CoverageMeter label="Features" value={league.featuresPct} />
                    <CoverageMeter label="Payload" value={league.payloadPct} />
                  </div>
                  <span
                    className="hidden text-slate-400 sm:inline"
                    aria-hidden
                  >
                    {open ? "▾" : "▸"}
                  </span>
                </button>

                {open ? (
                  <div className="border-t border-glass-border/70 px-4 py-4">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Gameweeks
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
                      {league.gameweeks.map((gw) => {
                        const gwKey = `${gw.seasonId}-${gw.gameweek}`;
                        const selected = detailGw === gwKey;
                        const gap = gwHasGap(gw);
                        const idle = gw.finished <= 0;
                        return (
                          <button
                            key={gwKey}
                            type="button"
                            onClick={() =>
                              setDetailGw(selected ? null : gwKey)
                            }
                            className={`rounded-lg border px-2.5 py-2 text-left transition ${
                              selected
                                ? "border-primary bg-primary/10"
                                : gap
                                  ? "border-rose-500/30 bg-rose-500/5 hover:border-rose-500/50"
                                  : idle
                                    ? "border-glass-border/60 bg-transparent hover:bg-surface/40"
                                    : "border-emerald-500/25 bg-emerald-500/5 hover:border-emerald-500/40"
                            }`}
                          >
                            <div className="text-xs font-semibold text-foreground">
                              GW {gw.gameweek}
                            </div>
                            <div className="mt-0.5 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {idle
                                ? `${int(gw.fixtures)} fx`
                                : `${int(gw.finished)} fin`}
                            </div>
                            {!idle ? (
                              <div className="mt-1.5 space-y-1">
                                {LAYERS.map((layer) => {
                                  const v = gw[layer.key];
                                  const tone = layerTone(v);
                                  return (
                                    <div
                                      key={layer.key}
                                      className="flex items-center gap-1"
                                      title={`${layer.label}: ${pct(v)}`}
                                    >
                                      <span className="w-6 shrink-0 text-[9px] uppercase text-slate-400">
                                        {layer.short}
                                      </span>
                                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/80">
                                        <div
                                          className={`h-full rounded-full ${toneBarClass(tone)}`}
                                          style={{
                                            width:
                                              v != null
                                                ? `${Math.max(0, Math.min(100, v * 100))}%`
                                                : "0%",
                                          }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="mt-1 text-[10px] text-slate-400">
                                Not finished
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {detailGw ? (
                      <div className="mt-4">
                        <AdminTable
                          headers={[
                            "GW",
                            "Fixtures",
                            "Finished",
                            "xG",
                            "Events",
                            "Features",
                            "Payload",
                          ]}
                          empty={false}
                        >
                          {league.gameweeks
                            .filter(
                              (gw) =>
                                `${gw.seasonId}-${gw.gameweek}` === detailGw
                            )
                            .map((gw) => (
                              <tr
                                key={`${gw.seasonId}-${gw.gameweek}-detail`}
                                className="border-b border-glass-border/40"
                              >
                                <AdminTd mono>{int(gw.gameweek)}</AdminTd>
                                <AdminTd mono>{int(gw.fixtures)}</AdminTd>
                                <AdminTd mono>{int(gw.finished)}</AdminTd>
                                <AdminTd mono>
                                  {pct(gw.providerXgPct)}
                                  <span className="ml-1 text-slate-400">
                                    ({int(gw.withProviderXg)})
                                  </span>
                                </AdminTd>
                                <AdminTd mono>
                                  {pct(gw.eventsPct)}
                                  <span className="ml-1 text-slate-400">
                                    ({int(gw.withEvents)})
                                  </span>
                                </AdminTd>
                                <AdminTd mono>
                                  {pct(gw.featuresPct)}
                                  <span className="ml-1 text-slate-400">
                                    ({int(gw.withFeatures)})
                                  </span>
                                </AdminTd>
                                <AdminTd mono>
                                  {pct(gw.payloadPct)}
                                  <span className="ml-1 text-slate-400">
                                    ({int(gw.withPayload)})
                                  </span>
                                </AdminTd>
                              </tr>
                            ))}
                        </AdminTable>
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                          Counts are finished fixtures with that layer saved.
                          Click the GW tile again to hide detail.
                        </p>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                        Click a gameweek tile for exact counts. Dot strip above
                        shows season health at a glance.
                      </p>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </AdminSection>
  );
}
