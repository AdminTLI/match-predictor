"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Tooltip } from "@/components/ui/Tooltip";
import type { GlpmXgTableRow } from "@/lib/glpm/xg-table";
import { perGame } from "@/lib/glpm/xg-table";
import { resolveTeamLogo } from "@/lib/data/team-logos";
import { clubTeamPageHrefFromName } from "@/lib/glpm/team-slug";

function fmt1(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  return n.toFixed(1);
}

function fmt2(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  return n.toFixed(2);
}

function fmtSigned1(n: number): string {
  if (!Number.isFinite(n)) return "-";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}`;
}

function DiffCell({ value }: { value: number }) {
  if (!Number.isFinite(value)) {
    return <span className="text-muted">-</span>;
  }
  const sign = value > 0 ? "+" : "";
  const color =
    value > 0.05
      ? "text-emerald-600 dark:text-emerald-400"
      : value < -0.05
        ? "text-rose-600 dark:text-rose-400"
        : "text-foreground";
  return (
    <span className={`font-semibold tabular-nums ${color}`}>
      {sign}
      {value.toFixed(1)}
    </span>
  );
}

function ScoreCell({ value }: { value: number }) {
  if (!Number.isFinite(value)) {
    return <span className="text-muted">-</span>;
  }
  const sign = value > 0 ? "+" : "";
  return (
    <span className="font-semibold tabular-nums text-primary">
      {sign}
      {value.toFixed(1)}
    </span>
  );
}

const HEADER_TIPS: Record<string, string> = {
  "#": "Rank by xG Score (highest expected goal difference first).",
  Team: "Click a row to select for side-by-side compare (up to two teams).",
  Pos: "Live league table position from finished match results.",
  P: "Matches played in this season (finished fixtures only).",
  GF: "Goals for - actual goals scored this season.",
  xGF: "Expected goals for - chance quality created this season.",
  GA: "Goals against - actual goals conceded this season.",
  xGA: "Expected goals against - chance quality conceded this season.",
  "GF/P": "Goals for per game (GF divided by matches played).",
  "xGF/P": "Expected goals for per game (xGF divided by matches played).",
  "GA/P": "Goals against per game (GA divided by matches played).",
  "xGA/P": "Expected goals against per game (xGA divided by matches played).",
  "xG Score": "xGF minus xGA. Positive means creating more than conceding in chance quality.",
  xPTS: "Expected points from match xG via Poisson win/draw probabilities, summed over the season.",
  Diff: "Actual goal difference minus xG Score. Positive means outperforming expected GD; negative means underperforming.",
};

function HeaderTip({
  label,
  className,
}: {
  label: keyof typeof HEADER_TIPS;
  className?: string;
}) {
  const tip = HEADER_TIPS[label];
  return (
    <Tooltip label={label} content={<p>{tip}</p>} side="bottom">
      <button
        type="button"
        className={`cursor-help rounded-md px-0.5 text-left uppercase tracking-wide outline-none transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40 ${className ?? ""}`}
      >
        {label}
      </button>
    </Tooltip>
  );
}

/**
 * Opaque sticky cell backgrounds so horizontally scrolled metrics cannot
 * show through (translucent surface / tint classes are not enough).
 */
const STICKY_BG = "bg-[var(--background)]";
const STICKY_HEAD_BG = "bg-[var(--background)]";
const STICKY_TEAM_NEUTRAL = "bg-[var(--background)]";
const STICKY_TEAM_OVER =
  "bg-[color-mix(in_srgb,rgb(16,185,129)_12%,var(--background))] dark:bg-[color-mix(in_srgb,rgb(52,211,153)_14%,var(--background))]";
const STICKY_TEAM_UNDER =
  "bg-[color-mix(in_srgb,rgb(244,63,94)_12%,var(--background))] dark:bg-[color-mix(in_srgb,rgb(251,113,133)_14%,var(--background))]";
const STICKY_TEAM_SELECTED =
  "bg-[color-mix(in_srgb,var(--primary)_18%,var(--background))] text-foreground";

const stickyRankClass =
  `sticky left-0 z-20 w-10 min-w-10 max-w-10 ${STICKY_BG}`;
const stickyTeamBase =
  "sticky left-10 z-20 min-w-[7.5rem] max-w-[10rem] shadow-[4px_0_8px_-4px_rgba(0,0,0,0.18)] dark:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.45)]";
const stickyRankHeadClass =
  `sticky left-0 z-30 w-10 min-w-10 max-w-10 ${STICKY_HEAD_BG}`;
const stickyTeamHeadClass =
  `sticky left-10 z-30 min-w-[7.5rem] max-w-[10rem] shadow-[4px_0_8px_-4px_rgba(0,0,0,0.18)] dark:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.45)] ${STICKY_HEAD_BG}`;

const cellPad = "px-2 py-2.5 sm:px-3";
const spacer = "w-3 min-w-3 max-w-3 border-0 bg-transparent p-0";

/** Soft band behind season totals (GF, xGF, GA, xGA) - no outline */
const totalsBand = "bg-slate-500/[0.05] dark:bg-white/[0.035]";
/** Soft band behind per-game rates */
const rateBand = "bg-primary/[0.04] dark:bg-primary/[0.07]";

type CompareMetric = {
  key: string;
  label: string;
  a: string;
  b: string;
  /** Positive means A is higher (or better for attack metrics). */
  delta: number | null;
  /** For defensive metrics, lower is better. */
  lowerIsBetter?: boolean;
};

function buildCompareMetrics(
  a: GlpmXgTableRow,
  b: GlpmXgTableRow
): CompareMetric[] {
  const aNo = a.xgSource === "none";
  const bNo = b.xgSource === "none";
  const numOrNull = (n: number, hide: boolean) => (hide ? null : n);
  const show = (n: number | null, digits: 1 | 2) =>
    n == null ? "-" : digits === 1 ? fmt1(n) : fmt2(n);

  const pairs: Array<{
    key: string;
    label: string;
    av: number | null;
    bv: number | null;
    digits: 1 | 2;
    lowerIsBetter?: boolean;
  }> = [
    { key: "pos", label: "Pos", av: a.tablePos, bv: b.tablePos, digits: 1, lowerIsBetter: true },
    { key: "p", label: "P", av: a.played, bv: b.played, digits: 1 },
    { key: "gf", label: "GF", av: a.gf, bv: b.gf, digits: 1 },
    {
      key: "xgf",
      label: "xGF",
      av: numOrNull(a.xgf, aNo),
      bv: numOrNull(b.xgf, bNo),
      digits: 1,
    },
    { key: "ga", label: "GA", av: a.ga, bv: b.ga, digits: 1, lowerIsBetter: true },
    {
      key: "xga",
      label: "xGA",
      av: numOrNull(a.xga, aNo),
      bv: numOrNull(b.xga, bNo),
      digits: 1,
      lowerIsBetter: true,
    },
    {
      key: "xgfp",
      label: "xGF/P",
      av: numOrNull(perGame(a.xgf, a.played) ?? 0, aNo || a.played <= 0),
      bv: numOrNull(perGame(b.xgf, b.played) ?? 0, bNo || b.played <= 0),
      digits: 2,
    },
    {
      key: "xgap",
      label: "xGA/P",
      av: numOrNull(perGame(a.xga, a.played) ?? 0, aNo || a.played <= 0),
      bv: numOrNull(perGame(b.xga, b.played) ?? 0, bNo || b.played <= 0),
      digits: 2,
      lowerIsBetter: true,
    },
    {
      key: "xgscore",
      label: "xG Score",
      av: numOrNull(a.xgScore, aNo),
      bv: numOrNull(b.xgScore, bNo),
      digits: 1,
    },
    {
      key: "xpts",
      label: "xPTS",
      av: numOrNull(a.xpts, aNo),
      bv: numOrNull(b.xpts, bNo),
      digits: 1,
    },
    {
      key: "diff",
      label: "Diff",
      av: numOrNull(a.diff, aNo),
      bv: numOrNull(b.diff, bNo),
      digits: 1,
    },
  ];

  return pairs.map((p) => ({
    key: p.key,
    label: p.label,
    a: p.key === "pos" || p.key === "p" || p.key === "gf" || p.key === "ga"
      ? p.av == null
        ? "-"
        : String(p.av)
      : show(p.av, p.digits),
    b:
      p.key === "pos" || p.key === "p" || p.key === "gf" || p.key === "ga"
        ? p.bv == null
          ? "-"
          : String(p.bv)
        : show(p.bv, p.digits),
    delta: p.av != null && p.bv != null ? p.av - p.bv : null,
    lowerIsBetter: p.lowerIsBetter,
  }));
}

function deltaTone(
  delta: number | null,
  lowerIsBetter?: boolean
): "better" | "worse" | "even" | "empty" {
  if (delta == null || !Number.isFinite(delta)) return "empty";
  if (Math.abs(delta) < 0.05) return "even";
  const aBetter = lowerIsBetter ? delta < 0 : delta > 0;
  return aBetter ? "better" : "worse";
}

function DeltaText({
  delta,
  lowerIsBetter,
}: {
  delta: number | null;
  lowerIsBetter?: boolean;
}) {
  const tone = deltaTone(delta, lowerIsBetter);
  if (tone === "empty") {
    return <span className="text-muted">-</span>;
  }
  if (tone === "even") {
    return <span className="tabular-nums text-muted">even</span>;
  }
  const color =
    tone === "better"
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-rose-600 dark:text-rose-400";
  return (
    <span className={`tabular-nums font-medium ${color}`}>
      {fmtSigned1(delta!)}
    </span>
  );
}

function CompareCrest({
  teamSmId,
  teamName,
  side,
}: {
  teamSmId: number;
  teamName: string;
  side: "left" | "right";
}) {
  const src = resolveTeamLogo({ id: teamSmId, name: teamName });
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
          side === "left"
            ? "bg-primary/15 text-primary"
            : "bg-accent/15 text-accent"
        }`}
        aria-hidden
      >
        {teamName.slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local /team-logos files
    <img
      src={src}
      alt=""
      width={36}
      height={36}
      className="h-9 w-9 shrink-0 object-contain"
      onError={() => setFailed(true)}
    />
  );
}

function DuelBar({
  a,
  b,
  lowerIsBetter,
}: {
  a: number | null;
  b: number | null;
  lowerIsBetter?: boolean;
}) {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) {
    return <div className="h-1.5 w-full rounded-full bg-white/5" />;
  }
  const absA = Math.abs(a);
  const absB = Math.abs(b);
  const total = absA + absB;
  if (total <= 0) {
    return <div className="h-1.5 w-full rounded-full bg-white/5" />;
  }
  const leftPct = (absA / total) * 100;
  const tone = deltaTone(a - b, lowerIsBetter);
  const leftWin = tone === "better";
  const rightWin = tone === "worse";

  return (
    <div className="relative flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
      <div
        className={`h-full transition-[width] ${
          leftWin ? "bg-primary" : "bg-primary/40"
        }`}
        style={{ width: `${leftPct}%` }}
      />
      <div
        className={`h-full transition-[width] ${
          rightWin ? "bg-accent" : "bg-accent/40"
        }`}
        style={{ width: `${100 - leftPct}%` }}
      />
      <span
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/25"
        aria-hidden
      />
    </div>
  );
}

function parseMetricNumber(raw: string): number | null {
  if (raw === "-" || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function XgComparePanel({
  left,
  right,
  leftRank,
  rightRank,
  seasonId,
  onClear,
  onRemove,
}: {
  left: GlpmXgTableRow;
  right: GlpmXgTableRow | null;
  leftRank: number;
  rightRank: number | null;
  seasonId?: number | null;
  onClear: () => void;
  onRemove: (teamSmId: number) => void;
}) {
  const metrics = right ? buildCompareMetrics(left, right) : null;
  const fullCompareHref =
    right != null
      ? `/predict?entity=club&mode=compare&home=${left.teamSmId}&away=${right.teamSmId}${
          seasonId != null ? `&seasonId=${seasonId}` : ""
        }`
      : null;

  return (
    <div className="sticky top-2 z-40 mb-4 overflow-hidden rounded-2xl border border-glass-border bg-[var(--background)] shadow-lg backdrop-blur-md">
      <div className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Team compare</p>
          <p className="type-meta truncate">
            {right
              ? "Mirrored season totals. Delta is left minus right."
              : "Pick a second team from the table."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {fullCompareHref ? (
            <Link
              href={fullCompareHref}
              className="rounded-full border border-glass-border bg-surface/80 px-3 py-1 text-xs font-medium text-foreground transition hover:border-primary/40"
            >
              Clubs compare
            </Link>
          ) : null}
          <button
            type="button"
            onClick={onClear}
            className="rounded-full px-3 py-1 text-xs font-medium text-muted transition hover:bg-surface hover:text-foreground"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-4 sm:gap-4 sm:px-5">
        <div className="flex min-w-0 items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => onRemove(left.teamSmId)}
            className="rounded-md px-1.5 py-0.5 text-[11px] text-muted transition hover:bg-surface hover:text-foreground"
            aria-label={`Remove ${left.teamName}`}
          >
            ×
          </button>
          <div className="min-w-0 text-right">
            <p className="truncate text-sm font-semibold text-primary sm:text-base">
              {left.teamName}
            </p>
            <p className="type-meta mt-0.5">
              xG #{leftRank}
              {left.tablePos != null ? ` · Pos ${left.tablePos}` : ""}
            </p>
          </div>
          <CompareCrest
            teamSmId={left.teamSmId}
            teamName={left.teamName}
            side="left"
          />
        </div>

        <div className="flex flex-col items-center justify-center px-1">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface/70 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
            vs
          </span>
        </div>

        <div className="min-w-0">
          {right ? (
            <div className="flex items-center justify-start gap-2.5">
              <CompareCrest
                teamSmId={right.teamSmId}
                teamName={right.teamName}
                side="right"
              />
              <div className="min-w-0 text-left">
                <p className="truncate text-sm font-semibold text-accent sm:text-base">
                  {right.teamName}
                </p>
                <p className="type-meta mt-0.5">
                  xG #{rightRank}
                  {right.tablePos != null ? ` · Pos ${right.tablePos}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(right.teamSmId)}
                className="rounded-md px-1.5 py-0.5 text-[11px] text-muted transition hover:bg-surface hover:text-foreground"
                aria-label={`Remove ${right.teamName}`}
              >
                ×
              </button>
            </div>
          ) : (
            <p className="text-sm text-muted">Waiting for second team…</p>
          )}
        </div>
      </div>

      {metrics ? (
        <div className="px-3 pb-3 pt-1 sm:px-5 sm:pb-4">
          <div className="mx-auto max-w-xl space-y-0.5">
            {metrics.map((m) => {
              const aNum = parseMetricNumber(m.a);
              const bNum = parseMetricNumber(m.b);
              return (
                <div
                  key={m.key}
                  className="py-2.5"
                >
                  <div className="mb-1.5 flex items-center justify-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                      {m.label}
                    </span>
                    <span className="text-[11px] leading-none text-muted/80">
                      ·
                    </span>
                    <span className="text-[11px] leading-none">
                      <DeltaText
                        delta={m.delta}
                        lowerIsBetter={m.lowerIsBetter}
                      />
                    </span>
                  </div>
                  <div className="grid grid-cols-[4rem_minmax(0,1fr)_4rem] items-center gap-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] sm:gap-3">
                    <span className="text-right text-sm font-semibold tabular-nums text-primary sm:text-[15px]">
                      {m.a}
                    </span>
                    <DuelBar
                      a={aNum}
                      b={bNum}
                      lowerIsBetter={m.lowerIsBetter}
                    />
                    <span className="text-left text-sm font-semibold tabular-nums text-accent sm:text-[15px]">
                      {m.b}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function GlpmXgTable({
  rows,
  seasonId,
}: {
  rows: GlpmXgTableRow[];
  seasonId?: number | null;
}) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const rankById = useMemo(() => {
    const map = new Map<number, number>();
    rows.forEach((r, i) => map.set(r.teamSmId, i + 1));
    return map;
  }, [rows]);

  const selectedRows = useMemo(
    () =>
      selectedIds
        .map((id) => rows.find((r) => r.teamSmId === id) ?? null)
        .filter((r): r is GlpmXgTableRow => r != null),
    [rows, selectedIds]
  );

  function toggleSelect(teamSmId: number) {
    setSelectedIds((prev) => {
      if (prev.includes(teamSmId)) {
        return prev.filter((id) => id !== teamSmId);
      }
      if (prev.length >= 2) {
        return [prev[1]!, teamSmId];
      }
      return [...prev, teamSmId];
    });
  }

  if (!rows.length) {
    return (
      <p className="text-sm text-muted">
        No finished matches for this season yet. Standings and xG will appear once
        results are ingested.
      </p>
    );
  }

  const left = selectedRows[0] ?? null;
  const right = selectedRows[1] ?? null;

  return (
    <div className="space-y-0">
      {left ? (
        <XgComparePanel
          left={left}
          right={right}
          leftRank={rankById.get(left.teamSmId) ?? 0}
          rightRank={right ? rankById.get(right.teamSmId) ?? null : null}
          seasonId={seasonId}
          onClear={() => setSelectedIds([])}
          onRemove={(id) =>
            setSelectedIds((prev) => prev.filter((x) => x !== id))
          }
        />
      ) : (
        <p className="mb-3 type-meta px-1">
          Click any row to pin a team, then click another to compare side by side.
        </p>
      )}

      <div className="table-h-scroll rounded-2xl border border-glass-border">
        <table className="w-full min-w-[56rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-glass-border bg-surface text-left text-[11px] text-muted">
              <th className={`${cellPad} font-medium ${stickyRankHeadClass}`}>
                <HeaderTip label="#" />
              </th>
              <th className={`${cellPad} font-medium ${stickyTeamHeadClass}`}>
                <HeaderTip label="Team" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums`}>
                <HeaderTip label="Pos" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums`}>
                <HeaderTip label="P" />
              </th>
              <th aria-hidden className={spacer} />
              <th className={`${cellPad} font-medium tabular-nums ${totalsBand}`}>
                <HeaderTip label="GF" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums ${totalsBand}`}>
                <HeaderTip label="xGF" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums ${totalsBand}`}>
                <HeaderTip label="GA" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums ${totalsBand}`}>
                <HeaderTip label="xGA" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums ${rateBand}`}>
                <HeaderTip label="GF/P" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums ${rateBand}`}>
                <HeaderTip label="xGF/P" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums ${rateBand}`}>
                <HeaderTip label="GA/P" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums ${rateBand}`}>
                <HeaderTip label="xGA/P" />
              </th>
              <th aria-hidden className={spacer} />
              <th className={`${cellPad} font-medium tabular-nums`}>
                <HeaderTip label="xG Score" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums`}>
                <HeaderTip label="xPTS" />
              </th>
              <th className={`${cellPad} font-medium tabular-nums`}>
                <HeaderTip label="Diff" />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const xgfP = perGame(row.xgf, row.played);
              const xgaP = perGame(row.xga, row.played);
              const gfP = perGame(row.gf, row.played);
              const gaP = perGame(row.ga, row.played);
              const noXg = row.xgSource === "none";
              const xgRank = i + 1;
              const selected = selectedIds.includes(row.teamSmId);
              const selectSlot = selectedIds.indexOf(row.teamSmId);
              const teamBg = selected
                ? STICKY_TEAM_SELECTED
                : row.tablePos == null
                  ? `${STICKY_TEAM_NEUTRAL} text-foreground`
                  : xgRank >= row.tablePos
                    ? `${STICKY_TEAM_OVER} text-foreground`
                    : `${STICKY_TEAM_UNDER} text-foreground`;

              return (
                <tr
                  key={row.teamSmId}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selected}
                  onClick={() => toggleSelect(row.teamSmId)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleSelect(row.teamSmId);
                    }
                  }}
                  className={`cursor-pointer border-b border-white/10 last:border-0 outline-none transition dark:border-slate-800/50 ${
                    selected
                      ? "bg-primary/[0.08] ring-1 ring-inset ring-primary/35"
                      : "hover:bg-surface/60"
                  }`}
                  title={
                    selected
                      ? `Selected for compare (${selectSlot + 1}/2). Click again to remove.`
                      : `Click to compare ${row.teamName}`
                  }
                >
                  <td
                    className={`${cellPad} tabular-nums text-muted ${stickyRankClass} ${
                      selected ? "bg-[color-mix(in_srgb,var(--primary)_18%,var(--background))]" : ""
                    }`}
                  >
                    {xgRank}
                  </td>
                  <td
                    className={`${cellPad} font-semibold ${stickyTeamBase} ${teamBg}`}
                  >
                    <span
                      className="block truncate"
                      title={
                        row.tablePos != null
                          ? `${row.teamName} - xG rank ${xgRank}, table Pos ${row.tablePos}`
                          : row.teamName
                      }
                    >
                      {selected ? (
                        <span className="mr-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
                          {selectSlot + 1}
                        </span>
                      ) : null}
                      <Link
                        href={clubTeamPageHrefFromName(row.teamName, seasonId)}
                        className="hover:text-primary hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {row.teamName}
                      </Link>
                    </span>
                  </td>
                  <td className={`${cellPad} tabular-nums text-muted`}>
                    {row.tablePos != null ? row.tablePos : "-"}
                  </td>
                  <td className={`${cellPad} tabular-nums`}>{row.played}</td>
                  <td aria-hidden className={spacer} />
                  <td className={`${cellPad} tabular-nums ${totalsBand}`}>
                    {row.gf}
                  </td>
                  <td className={`${cellPad} tabular-nums ${totalsBand}`}>
                    {noXg ? "-" : fmt1(row.xgf)}
                  </td>
                  <td className={`${cellPad} tabular-nums ${totalsBand}`}>
                    {row.ga}
                  </td>
                  <td className={`${cellPad} tabular-nums ${totalsBand}`}>
                    {noXg ? "-" : fmt1(row.xga)}
                  </td>
                  <td className={`${cellPad} tabular-nums text-muted ${rateBand}`}>
                    {fmt2(gfP)}
                  </td>
                  <td className={`${cellPad} tabular-nums text-muted ${rateBand}`}>
                    {noXg ? "-" : fmt2(xgfP)}
                  </td>
                  <td className={`${cellPad} tabular-nums text-muted ${rateBand}`}>
                    {fmt2(gaP)}
                  </td>
                  <td className={`${cellPad} tabular-nums text-muted ${rateBand}`}>
                    {noXg ? "-" : fmt2(xgaP)}
                  </td>
                  <td aria-hidden className={spacer} />
                  <td className={cellPad}>
                    {noXg ? (
                      <span className="text-muted">-</span>
                    ) : (
                      <ScoreCell value={row.xgScore} />
                    )}
                  </td>
                  <td className={`${cellPad} tabular-nums`}>
                    {noXg ? "-" : fmt1(row.xpts)}
                  </td>
                  <td className={cellPad}>
                    {noXg ? (
                      <span className="text-muted">-</span>
                    ) : (
                      <DiffCell value={row.diff} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
