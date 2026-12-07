/**
 * Resolve per-tracker display status for match cards and live detail sheets.
 *
 * - pending: match has not started
 * - ongoing: match in play and the market is not decided yet
 * - hit / miss: decided (early during live, or after full-time / settlement)
 * - void: voided portfolio position
 */

import { settleValueBoardRow } from "@/lib/portfolio/settle-value-board-row";

export type MatchTrackerPhase = "pre" | "live" | "finished";

export type TrackerStatus = "pending" | "ongoing" | "hit" | "miss" | "void";

export type TrackerStatusInput = {
  phase: MatchTrackerPhase;
  rowId: string;
  /** Portfolio settlement when available. */
  status?: "open" | "settled" | "void" | "archived" | null;
  hit?: boolean | null;
  homeScore?: number | null;
  awayScore?: number | null;
};

/**
 * Markets that can lock in during live play from the scoreline alone.
 * Returns hit/miss when decided, ongoing when still open, null if unsupported.
 */
export function liveDecidedFromScore(
  rowId: string,
  homeGoals: number,
  awayGoals: number
): "hit" | "miss" | "ongoing" | null {
  if (!Number.isFinite(homeGoals) || !Number.isFinite(awayGoals)) return null;
  if (homeGoals < 0 || awayGoals < 0) return null;

  const total = homeGoals + awayGoals;

  if (rowId === "btts-yes") {
    return homeGoals > 0 && awayGoals > 0 ? "hit" : "ongoing";
  }
  if (rowId === "btts-no") {
    return homeGoals > 0 && awayGoals > 0 ? "miss" : "ongoing";
  }

  const ou = rowId.match(/^ou-(over|under)-(\d+(?:\.\d+)?)$/);
  if (ou) {
    const line = Number(ou[2]);
    if (ou[1] === "over") return total > line ? "hit" : "ongoing";
    return total > line ? "miss" : "ongoing";
  }

  const tt = rowId.match(/^tt-(home|away)-(over|under)-(\d+(?:\.\d+)?)$/);
  if (tt) {
    const goals = tt[1] === "home" ? homeGoals : awayGoals;
    const line = Number(tt[3]);
    if (tt[2] === "over") return goals > line ? "hit" : "ongoing";
    return goals > line ? "miss" : "ongoing";
  }

  // Result / handicap / range markets need full time.
  if (
    /^(1x2-|dc-|eh-|ah-|range-)/.test(rowId) ||
    rowId === "1x2-home" ||
    rowId === "1x2-draw" ||
    rowId === "1x2-away"
  ) {
    return "ongoing";
  }

  if (/^shots-(over|under)-/.test(rowId) || /^sot-over-/.test(rowId)) {
    return "ongoing";
  }

  // Unknown row: stay ongoing while live rather than guessing.
  return "ongoing";
}

export function resolveTrackerStatus(input: TrackerStatusInput): TrackerStatus {
  if (input.status === "void") return "void";

  if (input.status === "settled") {
    if (input.hit === true) return "hit";
    if (input.hit === false) return "miss";
  }

  if (input.phase === "pre") return "pending";

  const home = input.homeScore;
  const away = input.awayScore;
  const hasScore =
    home != null && away != null && Number.isFinite(home) && Number.isFinite(away);

  if (input.phase === "finished") {
    if (!hasScore) return "ongoing";
    const settled = settleValueBoardRow(input.rowId, home, away);
    if (!settled) return "ongoing";
    if (settled.voided) return "void";
    return settled.hit ? "hit" : "miss";
  }

  // live
  if (!hasScore) return "ongoing";
  return liveDecidedFromScore(input.rowId, home, away) ?? "ongoing";
}

export function trackerStatusLabel(status: TrackerStatus): string {
  switch (status) {
    case "pending":
      return "Not started";
    case "ongoing":
      return "Ongoing";
    case "hit":
      return "Hit";
    case "miss":
      return "Miss";
    case "void":
      return "Void";
  }
}

/** Tailwind classes for the status circle fill. */
export function trackerCircleClass(status: TrackerStatus): string {
  switch (status) {
    case "pending":
      return "border border-slate-300 bg-white dark:border-slate-500 dark:bg-white";
    case "ongoing":
      return "bg-amber-400 dark:bg-amber-400";
    case "hit":
      return "bg-emerald-500";
    case "miss":
      return "bg-rose-500";
    case "void":
      return "bg-slate-400 dark:bg-slate-500";
  }
}

/** Chip / pill tone for detail lists. */
export function trackerToneClass(status: TrackerStatus): string {
  switch (status) {
    case "pending":
      return "bg-white text-slate-700 ring-slate-300 dark:bg-white/90 dark:text-slate-800 dark:ring-slate-400";
    case "ongoing":
      return "bg-amber-500/15 text-amber-800 ring-amber-500/30 dark:text-amber-200";
    case "hit":
      return "bg-emerald-500/15 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300";
    case "miss":
      return "bg-rose-500/15 text-rose-700 ring-rose-500/25 dark:text-rose-300";
    case "void":
      return "bg-slate-500/15 text-slate-600 ring-slate-500/25 dark:text-slate-300";
  }
}
