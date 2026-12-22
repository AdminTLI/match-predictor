/**
 * Pre-match book odds join for walk-forward / P&L backtests.
 * Prefers Toto for core lines; Pinnacle fills AH/EH/DC. Resolves null match_sm_id
 * via fuzzy team+kickoff match (same threshold as PropLine warm).
 */

import { findMatchingEvent } from "@/lib/odds-api/match-teams";
import {
  PROPLINE_BOOK_PINNACLE,
  PROPLINE_BOOK_TOTO,
} from "@/lib/propline/config";
import { isHandicapBoardRowId } from "@/lib/propline/map-toto-to-vo";
import { valueRowIdToMarketKey } from "@/lib/value-opportunities/confidence-layer";

export type OddsSnapshotRow = {
  match_sm_id: number | null;
  selection: string;
  decimal_odds: number;
  captured_at: string;
  home_team: string | null;
  away_team: string | null;
  commence_time: string | null;
  league_sm_id: number;
  book: string;
  source?: string | null;
};

export type MatchJoinTarget = {
  sm_id: number;
  home_name: string;
  away_name: string;
  kickoff_at?: string | null;
  match_date?: string | null;
  season_id?: number;
  league_sm_id?: number;
};

export type OddsJoinCoverage = {
  snapshotRows: number;
  distinctEvents: number;
  linkedById: number;
  linkedByFuzzy: number;
  unresolvedEvents: number;
  indexEntries: number;
  matchesWithOdds: number;
  bySeason: Record<string, { matches: number; selections: number }>;
};

type Cand = {
  odds: number;
  capturedAt: string;
  book: string;
  matchSmId: number;
};

function captureDay(iso: string): string {
  return iso.slice(0, 10);
}

function matchDay(m: MatchJoinTarget): string | null {
  if (m.match_date) return String(m.match_date).slice(0, 10);
  if (m.kickoff_at) return String(m.kickoff_at).slice(0, 10);
  return null;
}

function eventKey(row: OddsSnapshotRow): string {
  return [
    row.league_sm_id,
    row.home_team ?? "",
    row.away_team ?? "",
    row.commence_time ?? "",
  ].join("|");
}

function isOddsPortalBook(book: string, source?: string | null): boolean {
  const b = book.toLowerCase();
  const s = String(source ?? "").toLowerCase();
  return (
    s === "oddsportal" ||
    b.includes("oddsportal") ||
    b === "bet365" ||
    b.startsWith("op_")
  );
}

/** Prefer Toto; allow Pinnacle only for handicap board selections. OddsPortal fills gaps. */
export function isPreferredBookForSelection(
  selection: string,
  book: string,
  source?: string | null
): boolean {
  const b = book.toLowerCase();
  if (b === PROPLINE_BOOK_TOTO || b === "unibet_nl" || b === "upload") {
    return true;
  }
  if (b === PROPLINE_BOOK_PINNACLE) {
    return isHandicapBoardRowId(selection);
  }
  return isOddsPortalBook(book, source);
}

function bookRank(selection: string, book: string, source?: string | null): number {
  const b = book.toLowerCase();
  if (b === PROPLINE_BOOK_TOTO) return 4;
  if (b === "unibet_nl" || b === "upload") return 3;
  if (b === PROPLINE_BOOK_PINNACLE && isHandicapBoardRowId(selection)) return 2;
  if (isOddsPortalBook(book, source)) return 1;
  return 0;
}

/**
 * Resolve snapshot → match_sm_id (id first, then fuzzy ≥0.55).
 */
export function resolveSnapshotMatchIds(
  snapshots: OddsSnapshotRow[],
  matches: MatchJoinTarget[]
): {
  resolved: Array<OddsSnapshotRow & { match_sm_id: number }>;
  coverage: Pick<
    OddsJoinCoverage,
    | "snapshotRows"
    | "distinctEvents"
    | "linkedById"
    | "linkedByFuzzy"
    | "unresolvedEvents"
  >;
} {
  const pool = matches
    .filter((m) => m.home_name && m.away_name)
    .map((m) => ({
      home_team: m.home_name,
      away_team: m.away_name,
      commence_time: m.kickoff_at ?? undefined,
      sm_id: m.sm_id,
    }));

  const byEvent = new Map<string, OddsSnapshotRow[]>();
  for (const row of snapshots) {
    const k = eventKey(row);
    const list = byEvent.get(k) ?? [];
    list.push(row);
    byEvent.set(k, list);
  }

  let linkedById = 0;
  let linkedByFuzzy = 0;
  let unresolvedEvents = 0;
  const resolved: Array<OddsSnapshotRow & { match_sm_id: number }> = [];

  for (const rows of byEvent.values()) {
    const sample = rows[0]!;
    let matchSmId: number | null = null;
    if (sample.match_sm_id != null && Number.isFinite(sample.match_sm_id)) {
      matchSmId = Number(sample.match_sm_id);
      linkedById += 1;
    } else if (pool.length) {
      const hit = findMatchingEvent(
        pool,
        sample.home_team ?? "",
        sample.away_team ?? "",
        sample.commence_time
      );
      if (hit && hit.score >= 0.55) {
        matchSmId = hit.event.sm_id;
        linkedByFuzzy += 1;
      }
    }
    if (matchSmId == null) {
      unresolvedEvents += 1;
      continue;
    }
    for (const row of rows) {
      resolved.push({ ...row, match_sm_id: matchSmId });
    }
  }

  return {
    resolved,
    coverage: {
      snapshotRows: snapshots.length,
      distinctEvents: byEvent.size,
      linkedById,
      linkedByFuzzy,
      unresolvedEvents,
    },
  };
}

/**
 * Latest pre-match decimal odds per match × confidence market key.
 * Key: `${matchSmId}|${marketKey}` (e.g. `123|win_probability:home`).
 */
export function buildPreMatchOddsIndex(
  snapshots: OddsSnapshotRow[],
  matches: MatchJoinTarget[]
): {
  index: Map<string, number>;
  coverage: OddsJoinCoverage;
} {
  const matchById = new Map(matches.map((m) => [m.sm_id, m]));
  const { resolved, coverage: base } = resolveSnapshotMatchIds(
    snapshots,
    matches
  );

  const best = new Map<string, Cand>();
  for (const row of resolved) {
    if (!isPreferredBookForSelection(row.selection, row.book, row.source)) continue;
    const marketKey = valueRowIdToMarketKey(String(row.selection ?? ""));
    if (!marketKey) continue;
    const odds = Number(row.decimal_odds);
    if (!Number.isFinite(odds) || odds <= 1) continue;
    const capturedAt = String(row.captured_at ?? "");
    if (!capturedAt) continue;

    const match = matchById.get(row.match_sm_id);
    const day = match ? matchDay(match) : null;
    if (day) {
      const capDay = captureDay(capturedAt);
      if (capDay > day) continue;
    }

    const key = `${row.match_sm_id}|${marketKey}`;
    const prev = best.get(key);
    const rank = bookRank(row.selection, row.book, row.source);
    const prevRank = prev ? bookRank("", prev.book) : -1;
    // Prefer better book; within same book prefer latest capture.
    if (
      !prev ||
      rank > prevRank ||
      (rank === prevRank && capturedAt > prev.capturedAt)
    ) {
      best.set(key, {
        odds,
        capturedAt,
        book: row.book,
        matchSmId: row.match_sm_id,
      });
    }
  }

  const index = new Map<string, number>();
  const matchesWith = new Set<number>();
  const bySeason: OddsJoinCoverage["bySeason"] = {};
  for (const [key, cand] of best) {
    index.set(key, cand.odds);
    matchesWith.add(cand.matchSmId);
    const m = matchById.get(cand.matchSmId);
    const seasonKey = m?.season_id != null ? String(m.season_id) : "unknown";
    const bucket = bySeason[seasonKey] ?? { matches: 0, selections: 0 };
    bucket.selections += 1;
    bySeason[seasonKey] = bucket;
  }
  for (const id of matchesWith) {
    const m = matchById.get(id);
    const seasonKey = m?.season_id != null ? String(m.season_id) : "unknown";
    const bucket = bySeason[seasonKey] ?? { matches: 0, selections: 0 };
    bucket.matches += 1;
    bySeason[seasonKey] = bucket;
  }

  return {
    index,
    coverage: {
      ...base,
      indexEntries: index.size,
      matchesWithOdds: matchesWith.size,
      bySeason,
    },
  };
}

export function lookupBookOdds(
  index: Map<string, number>,
  matchSmId: number,
  marketKey: string
): number | null {
  return index.get(`${matchSmId}|${marketKey}`) ?? null;
}

/**
 * Drop inverted OddsPortal/EH joins: a 90% model side cannot be 18.0 in a
 * liquid football market. Used after the book is attached to a model prob.
 */
export function oddsAgreeWithModel(
  modelProb: number,
  bookOdds: number,
  marketKey?: string
): boolean {
  if (!(bookOdds > 1) || !(modelProb > 0 && modelProb < 1)) return false;
  const implied = 1 / bookOdds;
  if (modelProb >= 0.7 && implied <= 0.4) return false;
  if (modelProb <= 0.3 && implied >= 0.6) return false;
  if (bookOdds >= 12 && modelProb >= 0.55) return false;
  const edge = modelProb * bookOdds - 1;
  const handicap = Boolean(marketKey?.includes("handicap"));
  if (handicap && edge > 0.3) return false;
  if (edge > 0.5) return false;
  if (Math.abs(modelProb - implied) > 0.35) return false;
  return true;
}
