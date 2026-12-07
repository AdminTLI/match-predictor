/**
 * Pure helpers for the League xG table (xG Score, Diff, xPTS, per-game rates).
 */

import { poissonPmf } from "@/lib/glpm/engine/predictions";

export type GlpmXgSource = "provider" | "proxy" | "mixed" | "none";

export type GlpmXgTableRow = {
  teamSmId: number;
  teamName: string;
  played: number;
  xgf: number;
  xga: number;
  gf: number;
  ga: number;
  xgScore: number;
  diff: number;
  /** Match-summed (or season-approx) expected points from xG. */
  xpts: number;
  /** Actual league points. */
  pts: number;
  /** PTS - xPTS (positive = overperforming expected points). */
  ptsDiff: number;
  tablePos: number | null;
  xgSource: GlpmXgSource;
};

const XPTS_MAX_GOALS = 12;

/** xG Score = xGF - xGA */
export function xgScoreFromTotals(xgf: number, xga: number): number {
  return xgf - xga;
}

/** Diff = (GF - GA) - (xGF - xGA) */
export function xgDiffFromTotals(input: {
  gf: number;
  ga: number;
  xgf: number;
  xga: number;
}): number {
  return input.gf - input.ga - xgScoreFromTotals(input.xgf, input.xga);
}

/**
 * Expected points from one match's independent Poisson scorelines.
 * xPTS = 3*P(win) + 1*P(draw); goals truncated at 12.
 */
export function expectedPointsFromXg(
  xgf: number,
  xga: number,
  maxGoals = XPTS_MAX_GOALS
): number {
  const lf = Number.isFinite(xgf) && xgf > 0 ? xgf : 0;
  const la = Number.isFinite(xga) && xga > 0 ? xga : 0;
  const pf: number[] = [];
  const pa: number[] = [];
  let sf = 0;
  let sa = 0;
  for (let i = 0; i <= maxGoals; i += 1) {
    const pF = poissonPmf(i, lf);
    const pA = poissonPmf(i, la);
    pf.push(pF);
    pa.push(pA);
    sf += pF;
    sa += pA;
  }
  // Fold truncated tail into the max-goals bin.
  if (sf < 1) pf[maxGoals] = (pf[maxGoals] ?? 0) + (1 - sf);
  if (sa < 1) pa[maxGoals] = (pa[maxGoals] ?? 0) + (1 - sa);

  let xpts = 0;
  for (let i = 0; i <= maxGoals; i += 1) {
    for (let j = 0; j <= maxGoals; j += 1) {
      const p = (pf[i] ?? 0) * (pa[j] ?? 0);
      if (i > j) xpts += 3 * p;
      else if (i === j) xpts += p;
    }
  }
  return xpts;
}

/**
 * Approximate season xPTS from season totals when match pairs are unavailable
 * (e.g. Understat season JSON): MP * Poisson(xGF/MP, xGA/MP).
 */
export function approximateSeasonXpts(
  xgf: number,
  xga: number,
  matches: number
): number {
  if (!Number.isFinite(matches) || matches <= 0) return 0;
  if (!Number.isFinite(xgf) || !Number.isFinite(xga)) return 0;
  return matches * expectedPointsFromXg(xgf / matches, xga / matches);
}

/** Per-game rate; null when no matches played. */
export function perGame(total: number, played: number): number | null {
  if (!Number.isFinite(played) || played <= 0) return null;
  if (!Number.isFinite(total)) return null;
  return total / played;
}

export function classifyXgSource(providerN: number, proxyN: number): GlpmXgSource {
  if (providerN <= 0 && proxyN <= 0) return "none";
  if (providerN > 0 && proxyN > 0) return "mixed";
  if (providerN > 0) return "provider";
  return "proxy";
}

export type SeasonXgAgg = {
  teamSmId: number;
  xgf: number;
  xga: number;
  /** Summed match-level (or approximated) expected points. */
  xpts: number;
  providerN: number;
  proxyN: number;
};

export type StandingJoinInput = {
  teamSmId: number;
  teamName: string;
  played: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  rank: number;
};

/** Merge standings (Pos / GF / GA / P / PTS) with season xG aggregates; rank by xG Score desc. */
export function buildXgTableRows(
  standings: StandingJoinInput[],
  xgByTeam: Map<number, SeasonXgAgg>
): GlpmXgTableRow[] {
  const rows: GlpmXgTableRow[] = standings.map((s) => {
    const agg = xgByTeam.get(s.teamSmId);
    const xgf = agg?.xgf ?? 0;
    const xga = agg?.xga ?? 0;
    const providerN = agg?.providerN ?? 0;
    const proxyN = agg?.proxyN ?? 0;
    const xgSource = classifyXgSource(providerN, proxyN);
    const score = xgScoreFromTotals(xgf, xga);
    const xpts =
      agg?.xpts != null && Number.isFinite(agg.xpts)
        ? agg.xpts
        : xgSource === "none"
          ? 0
          : approximateSeasonXpts(xgf, xga, s.played);
    const pts = Number.isFinite(s.points) ? s.points : 0;
    return {
      teamSmId: s.teamSmId,
      teamName: s.teamName,
      played: s.played,
      xgf,
      xga,
      gf: s.goalsFor,
      ga: s.goalsAgainst,
      xgScore: score,
      diff: xgDiffFromTotals({
        gf: s.goalsFor,
        ga: s.goalsAgainst,
        xgf,
        xga,
      }),
      xpts,
      pts,
      ptsDiff: pts - xpts,
      tablePos: s.rank,
      xgSource,
    };
  });

  rows.sort((a, b) => {
    if (b.xgScore !== a.xgScore) return b.xgScore - a.xgScore;
    if (b.xgf !== a.xgf) return b.xgf - a.xgf;
    return a.teamName.localeCompare(b.teamName);
  });

  return rows;
}

/** True when a clear majority of teams with xG data are proxy-only. */
export function leagueIsMostlyProxy(rows: GlpmXgTableRow[]): boolean {
  const withXg = rows.filter((r) => r.xgSource !== "none");
  if (!withXg.length) return false;
  const proxyOnly = withXg.filter((r) => r.xgSource === "proxy").length;
  return proxyOnly / withXg.length >= 0.6;
}
