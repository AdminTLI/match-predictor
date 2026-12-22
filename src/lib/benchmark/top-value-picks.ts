import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { PLATFORM_BENCHMARK_OVR_MIN } from "@/lib/benchmark/constants";
import {
  benchmarkServiceClient,
  type PlatformBenchmarkPickRow,
} from "@/lib/benchmark/db";
import { qualifiesForPlatformBenchmark } from "@/lib/benchmark/qualify";
import {
  invalidateValueBoardProcessCache,
  loadValueBoardCached,
} from "@/lib/value-opportunities/board-load-cached";
import type { ValueBoardRow } from "@/lib/value-opportunities/board-load";

export type PlatformTopValuePick = {
  matchSmId: number;
  homeTeamName: string;
  awayTeamName: string;
  kickoffAt: string | null;
  marketLabel: string;
  family: string | null;
  bookOdds: number;
  ovrScore: number;
  reliabilityScore: number;
  combinedScore: number;
  rowId: string;
};

export const VALUE_TOP_PICKS_CACHE_TAG = "value-top-picks";

/** Top open platform ledger picks by OVR + Reliability (fallback / ledger views). */
export async function loadTopPlatformValuePicks(
  limit = 5
): Promise<PlatformTopValuePick[]> {
  const client = benchmarkServiceClient();
  if (!client) return [];

  const { data, error } = await client
    .from("platform_benchmark_picks")
    .select(
      "match_sm_id,home_team_name,away_team_name,kickoff_at,market_label,family,book_odds,ovr_score,reliability_score,row_id"
    )
    .eq("status", "open")
    .limit(80);

  if (error || !data?.length) return [];

  const rows = data as Array<
    Pick<
      PlatformBenchmarkPickRow,
      | "match_sm_id"
      | "home_team_name"
      | "away_team_name"
      | "kickoff_at"
      | "market_label"
      | "family"
      | "book_odds"
      | "ovr_score"
      | "reliability_score"
      | "row_id"
    >
  >;

  return rankTopValuePicks(
    rows.map((row) => {
      const ovr = Number(row.ovr_score) || 0;
      const rel = Number(row.reliability_score) || 0;
      return {
        matchSmId: row.match_sm_id,
        homeTeamName: row.home_team_name ?? "Home",
        awayTeamName: row.away_team_name ?? "Away",
        kickoffAt: row.kickoff_at,
        marketLabel: row.market_label,
        family: row.family,
        bookOdds: Number(row.book_odds) || 0,
        ovrScore: ovr,
        reliabilityScore: rel,
        combinedScore: ovr + rel,
        rowId: row.row_id,
      };
    }),
    limit
  );
}

export type TopValueBoardRow = Pick<
  ValueBoardRow,
  | "matchSmId"
  | "homeTeam"
  | "awayTeam"
  | "kickoffAt"
  | "market"
  | "family"
  | "bookOdds"
  | "ovrScore"
  | "reliabilityScore"
  | "rowId"
>;

function boardRowToTopPick(row: TopValueBoardRow): PlatformTopValuePick {
  const ovr = row.ovrScore ?? 0;
  const rel = row.reliabilityScore ?? 0;
  return {
    matchSmId: row.matchSmId,
    homeTeamName: row.homeTeam,
    awayTeamName: row.awayTeam,
    kickoffAt: row.kickoffAt,
    marketLabel: row.market,
    family: row.family,
    bookOdds: row.bookOdds ?? 0,
    ovrScore: ovr,
    reliabilityScore: rel,
    combinedScore: ovr + rel,
    rowId: row.rowId,
  };
}

function isPricedBoardRow(row: TopValueBoardRow): boolean {
  return (
    row.bookOdds != null && Number.isFinite(row.bookOdds) && row.bookOdds > 1
  );
}

/**
 * Rank live board rows for the home / marketing teaser.
 * Prefer platform-qualifying picks (OVR ≥ 70, Rel ≥ 60). When none qualify,
 * still surface the strongest priced rows so the teaser is not blank.
 */
export function selectTopValuePicksFromBoardRows(
  rows: TopValueBoardRow[],
  limit = 5
): PlatformTopValuePick[] {
  const priced = rows.filter(isPricedBoardRow);
  const qualifying = priced.filter(qualifiesForPlatformBenchmark);
  const highOvr = priced.filter(
    (row) => (row.ovrScore ?? 0) >= PLATFORM_BENCHMARK_OVR_MIN
  );
  const pool = qualifying.length
    ? qualifying
    : highOvr.length
      ? highOvr
      : priced;
  return rankTopValuePicks(pool.map(boardRowToTopPick), limit);
}

/**
 * Top rows from the live Value Board, ranked by OVR + Reliability.
 * Used to build the home / marketing teaser after odds warm crons.
 */
export async function loadTopValuePicksFromBoard(
  limit = 5
): Promise<PlatformTopValuePick[]> {
  const board = await loadValueBoardCached({});
  const ranked = selectTopValuePicksFromBoardRows(board.rows, limit);
  if (ranked.length) return ranked;
  return loadTopPlatformValuePicks(limit);
}

/**
 * Cached top-5 for `/` and `/home`. Stale-while-revalidate until PropLine warm
 * (or night refresh) calls `revalidateValueTopPicksCaches`.
 */
export function loadTopValuePicksCached(limit = 5): Promise<PlatformTopValuePick[]> {
  const safeLimit = Math.max(1, Math.min(limit, 10));
  return unstable_cache(
    async () => loadTopValuePicksFromBoard(safeLimit),
    ["value-top-picks-v2", String(safeLimit)],
    {
      revalidate: 6 * 60 * 60,
      tags: [VALUE_TOP_PICKS_CACHE_TAG, "value-board"],
    }
  )();
}

/**
 * After odds / prediction crons: refresh Next data cache for home/marketing
 * top-5 and /value. Set clearProcess=false when the process board cache was
 * just rebuilt (e.g. right after syncPlatformBenchmarkPicks).
 */
export function revalidateValueTopPicksCaches(opts?: {
  clearProcess?: boolean;
}): void {
  if (opts?.clearProcess !== false) {
    invalidateValueBoardProcessCache();
  }
  try {
    revalidateTag(VALUE_TOP_PICKS_CACHE_TAG, "max");
    revalidateTag("value-board", "max");
    revalidatePath("/");
    revalidatePath("/home");
    revalidatePath("/value");
  } catch {
    // CLI / non-Next contexts
  }
}

export function isOraclePlanAccess(input: {
  plan: string | null | undefined;
  role: string | null | undefined;
  /** Prefer billing effective tier when available (intro maps to oracle). */
  effectiveTier?: string | null | undefined;
}): boolean {
  if (input.role === "admin") return true;
  const tier = String(input.effectiveTier ?? input.plan ?? "").toLowerCase();
  return tier === "oracle";
}

function rankTopValuePicks(
  picks: PlatformTopValuePick[],
  limit: number
): PlatformTopValuePick[] {
  return [...picks]
    .sort((a, b) => {
      if (b.combinedScore !== a.combinedScore) {
        return b.combinedScore - a.combinedScore;
      }
      if (b.ovrScore !== a.ovrScore) return b.ovrScore - a.ovrScore;
      return b.reliabilityScore - a.reliabilityScore;
    })
    .slice(0, Math.max(1, limit));
}
