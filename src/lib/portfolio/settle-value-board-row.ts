/**
 * Settle a Value Board rowId against a scoreline.
 * Self-contained so client UI (live chips) can reuse it without heavy server modules.
 */

export type SettleValueBoardResult = {
  hit: boolean;
  voided?: boolean;
};

const TEAM_TOTAL_LINES = [0.5, 1.5, 2.5] as const;
const EUROPEAN_HANDICAP_LINES = [-3, -2, -1, 1, 2, 3] as const;
const MATCH_GOAL_RANGE_BANDS = [
  { label: "0-1", lo: 0, hi: 1 },
  { label: "2-3", lo: 2, hi: 3 },
  { label: "4-5", lo: 4, hi: 5 },
  { label: "6+", lo: 6, hi: Number.POSITIVE_INFINITY },
] as const;
const TEAM_GOAL_RANGE_BANDS = [
  { label: "0", lo: 0, hi: 0 },
  { label: "1", lo: 1, hi: 1 },
  { label: "2", lo: 2, hi: 2 },
  { label: "3+", lo: 3, hi: Number.POSITIVE_INFINITY },
] as const;

function outcomeSide(home: number, away: number): "home" | "draw" | "away" {
  if (home > away) return "home";
  if (home < away) return "away";
  return "draw";
}

function inRange(goals: number, lo: number, hi: number): boolean {
  return goals >= lo && goals <= hi;
}

/** Half-line Asian handicap: home covers when (home - away) > -line. */
export function asianHomeCovered(homeGoals: number, awayGoals: number, line: number): boolean {
  return homeGoals - awayGoals > -line;
}

/**
 * Return whether the selection hit for the given score.
 * Returns null if the rowId is unsupported or needs stats we do not have (shots).
 */
export function settleValueBoardRow(
  rowId: string,
  homeGoals: number,
  awayGoals: number
): SettleValueBoardResult | null {
  if (!Number.isFinite(homeGoals) || !Number.isFinite(awayGoals)) return null;
  if (homeGoals < 0 || awayGoals < 0) return null;

  const total = homeGoals + awayGoals;
  const outcome = outcomeSide(homeGoals, awayGoals);

  if (rowId === "1x2-home") return { hit: outcome === "home" };
  if (rowId === "1x2-draw") return { hit: outcome === "draw" };
  if (rowId === "1x2-away") return { hit: outcome === "away" };

  if (rowId === "btts-yes") return { hit: homeGoals > 0 && awayGoals > 0 };
  if (rowId === "btts-no") return { hit: !(homeGoals > 0 && awayGoals > 0) };

  const ou = rowId.match(/^ou-(over|under)-(\d+(?:\.\d+)?)$/);
  if (ou) {
    const line = Number(ou[2]);
    const overHit = total > line;
    return { hit: ou[1] === "over" ? overHit : !overHit };
  }

  if (rowId === "dc-1x") return { hit: outcome === "home" || outcome === "draw" };
  if (rowId === "dc-12") return { hit: outcome === "home" || outcome === "away" };
  if (rowId === "dc-x2") return { hit: outcome === "draw" || outcome === "away" };

  const range = rowId.match(/^range-(match|home|away)-(.+)$/);
  if (range) {
    const kind = range[1];
    const label = range[2];
    const goals = kind === "match" ? total : kind === "home" ? homeGoals : awayGoals;
    const bands = kind === "match" ? MATCH_GOAL_RANGE_BANDS : TEAM_GOAL_RANGE_BANDS;
    const band = bands.find((b) => b.label === label);
    if (!band) return null;
    return { hit: inRange(goals, band.lo, band.hi) };
  }

  const eh = rowId.match(/^eh-(-?\d+)-([hda])$/);
  if (eh) {
    const line = Number(eh[1]);
    if (!EUROPEAN_HANDICAP_LINES.includes(line as (typeof EUROPEAN_HANDICAP_LINES)[number])) {
      // Still settle arbitrary integer EH lines with the same margin rule.
    }
    const side = eh[2] === "h" ? "home" : eh[2] === "d" ? "draw" : "away";
    const margin = homeGoals - awayGoals + line;
    const actual = margin > 0 ? "home" : margin === 0 ? "draw" : "away";
    return { hit: actual === side };
  }

  const tt = rowId.match(/^tt-(home|away)-(over|under)-(\d+(?:\.\d+)?)$/);
  if (tt) {
    const side = tt[1];
    const dir = tt[2];
    const line = Number(tt[3]);
    const goals = side === "home" ? homeGoals : awayGoals;
    const over = goals > line;
    const under = goals < line;
    return { hit: dir === "over" ? over : under };
  }

  const ah = rowId.match(/^ah-(home|away)-(-?\d+(?:\.\d+)?)$/);
  if (ah) {
    const side = ah[1];
    const line = Number(ah[2]);
    const homeHit = asianHomeCovered(homeGoals, awayGoals, line);
    return { hit: side === "home" ? homeHit : !homeHit };
  }

  if (/^shots-(over|under)-/.test(rowId) || /^sot-over-/.test(rowId)) {
    return null;
  }

  void TEAM_TOTAL_LINES;
  return null;
}

/** Portfolio P&L for a settled single. */
export function positionPnl(hit: boolean, stake: number, bookOdds: number): number {
  const s = Number(stake);
  const o = Number(bookOdds);
  if (!Number.isFinite(s) || !Number.isFinite(o) || s <= 0 || o <= 1) return 0;
  return hit ? s * (o - 1) : -s;
}

export function potentialReturn(stake: number, bookOdds: number): number {
  const s = Number(stake);
  const o = Number(bookOdds);
  if (!Number.isFinite(s) || !Number.isFinite(o) || s <= 0 || o <= 1) return 0;
  return s * o;
}
