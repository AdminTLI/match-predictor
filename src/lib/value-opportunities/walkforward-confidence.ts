/**
 * Expanding-window confidence for offline OVR/Safety backtests.
 * Confidence as-of date D uses only rows with matchDate < D (no same-day leakage).
 */

import {
  buildConfidenceCurves,
  lookupConfidence,
  type ConfidenceEvalRow,
  type ConfidenceLayerConfig,
  type ConfidenceLookup,
  EMPTY_CONFIDENCE_LAYER,
} from "@/lib/value-opportunities/confidence-layer";

export type BacktestEvalRow = ConfidenceEvalRow & {
  matchSmId: number;
  leagueSmId: number;
};

type MarketEvalDbRow = {
  match_sm_id?: number | null;
  matchSmId?: number | null;
  league_sm_id?: number | null;
  leagueSmId?: number | null;
  market_id?: string;
  marketId?: string;
  market_key?: string;
  marketKey?: string;
  predicted?: Record<string, unknown> | null;
  actual?: Record<string, unknown> | null;
  match_date?: string | null;
  matchDate?: string | null;
};

function asFraction(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n > 1 ? n / 100 : n;
}

function push(
  out: BacktestEvalRow[],
  base: { matchSmId: number; leagueSmId: number; matchDate: string | null },
  marketKey: string,
  prob: number | null,
  hit: boolean
) {
  if (prob == null || !Number.isFinite(prob)) return;
  out.push({
    ...base,
    marketKey,
    predictedProb: Math.max(0, Math.min(1, prob)),
    hit,
    matchDate: base.matchDate,
  });
}

/** Same market mapping as extractMarketConfidenceRows, plus match/league ids. */
export function extractBacktestEvalRows(rows: MarketEvalDbRow[]): BacktestEvalRow[] {
  const out: BacktestEvalRow[] = [];
  for (const row of rows) {
    const matchSmId = Number(row.match_sm_id ?? row.matchSmId);
    const leagueSmId = Number(row.league_sm_id ?? row.leagueSmId);
    if (!Number.isFinite(matchSmId) || !Number.isFinite(leagueSmId)) continue;

    const marketId = String(row.market_id ?? row.marketId ?? "");
    const marketKey = String(row.market_key ?? row.marketKey ?? "");
    const predicted = (row.predicted ?? {}) as Record<string, unknown>;
    const actual = (row.actual ?? {}) as Record<string, unknown>;
    const matchDate = row.match_date ?? row.matchDate ?? null;
    const base = { matchSmId, leagueSmId, matchDate };

    if (marketId === "win_probability") {
      const outcome = String(actual.outcome ?? "");
      push(out, base, "win_probability:home", asFraction(predicted.home), outcome === "home");
      push(out, base, "win_probability:draw", asFraction(predicted.draw), outcome === "draw");
      push(out, base, "win_probability:away", asFraction(predicted.away), outcome === "away");
      continue;
    }

    if (marketId === "btts") {
      const yes = Boolean(actual.yes);
      const pYes = asFraction(predicted.yesPct ?? predicted.prob);
      push(out, base, "btts:yes", pYes, yes);
      push(out, base, "btts:no", pYes == null ? null : 1 - pYes, !yes);
      continue;
    }

    if (marketId === "goals_over_under") {
      const line = predicted.line ?? marketKey;
      const over = Boolean(actual.over);
      const pOver = asFraction(predicted.overPct ?? predicted.prob);
      push(out, base, `goals_over_under:over_${line}`, pOver, over);
      push(out, base, `goals_over_under:under_${line}`, pOver == null ? null : 1 - pOver, !over);
      continue;
    }

    if (
      marketId === "double_chance" ||
      marketId === "goal_range_match" ||
      marketId === "goal_range_home" ||
      marketId === "goal_range_away" ||
      marketId === "european_handicap" ||
      marketId === "team_total" ||
      marketId === "asian_handicap" ||
      marketId === "shots_ou" ||
      marketId === "sot_over"
    ) {
      const prob = asFraction(predicted.prob ?? predicted.yesPct ?? predicted.overPct);
      const hit = Boolean(actual.hit ?? actual.yes ?? actual.over);
      push(out, base, `${marketId}:${marketKey}`, prob, hit);
    }
  }
  return out;
}

/** Market family prefix for report breakdowns (before first colon). */
export function marketFamilyFromKey(marketKey: string): string {
  const i = marketKey.indexOf(":");
  return i >= 0 ? marketKey.slice(0, i) : marketKey;
}

export function layerFromPriorRows(prior: ConfidenceEvalRow[]): ConfidenceLayerConfig {
  if (!prior.length) {
    return {
      ...EMPTY_CONFIDENCE_LAYER,
      version: "walkforward-empty",
      markets: {},
    };
  }
  return {
    version: `walkforward-${prior.length}`,
    computedAt: "",
    trainN: prior.length,
    holdoutN: 0,
    markets: buildConfidenceCurves(prior),
  };
}

export function lookupConfidenceAsOf(
  marketKey: string,
  modelProb: number,
  layer: ConfidenceLayerConfig
): ConfidenceLookup {
  return lookupConfidence(marketKey, modelProb, layer);
}

export type WalkForwardDayBucket = {
  matchDate: string;
  rows: BacktestEvalRow[];
  /** Confidence built from all earlier dates only. */
  layer: ConfidenceLayerConfig;
};

/**
 * Group rows by match_date (ascending). Each day gets a layer from prior days only.
 * Rows with null/empty matchDate are skipped (cannot order safely).
 */
export function buildWalkForwardDayBuckets(
  rows: BacktestEvalRow[]
): WalkForwardDayBucket[] {
  const dated = rows.filter((r) => r.matchDate != null && String(r.matchDate).trim() !== "");
  const byDate = new Map<string, BacktestEvalRow[]>();
  for (const row of dated) {
    const d = String(row.matchDate);
    const list = byDate.get(d) ?? [];
    list.push(row);
    byDate.set(d, list);
  }

  const dates = [...byDate.keys()].sort((a, b) => a.localeCompare(b));
  const prior: BacktestEvalRow[] = [];
  const out: WalkForwardDayBucket[] = [];

  for (const matchDate of dates) {
    const dayRows = byDate.get(matchDate) ?? [];
    out.push({
      matchDate,
      rows: dayRows,
      layer: layerFromPriorRows(prior),
    });
    prior.push(...dayRows);
  }

  return out;
}
