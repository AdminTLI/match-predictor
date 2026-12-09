import { PLATFORM_BENCHMARK_STAKE_EUROS } from "@/lib/benchmark/constants";
import { benchmarkServiceClient } from "@/lib/benchmark/db";
import { qualifiesForPlatformBenchmark } from "@/lib/benchmark/qualify";
import { PROPLINE_BOOK_TOTO } from "@/lib/propline/config";
import { loadValueBoardCached } from "@/lib/value-opportunities/board-load-cached";
import { valueRowIdToMarketKey } from "@/lib/value-opportunities/confidence-layer";

export type SyncPlatformBenchmarkResult = {
  scanned: number;
  qualifying: number;
  inserted: number;
  errors: string[];
};

/**
 * Scan the current Value Board and append-only insert new qualifying picks.
 * Existing (match_sm_id, row_id) rows are left frozen (ignore on conflict).
 * Uses the same cached board as /value so Open counts match the filtered board.
 */
export async function syncPlatformBenchmarkPicks(): Promise<SyncPlatformBenchmarkResult> {
  const client = benchmarkServiceClient();
  if (!client) {
    return {
      scanned: 0,
      qualifying: 0,
      inserted: 0,
      errors: ["no service client"],
    };
  }

  let board;
  try {
    board = await loadValueBoardCached({});
  } catch (err) {
    return {
      scanned: 0,
      qualifying: 0,
      inserted: 0,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }

  const qualifying = board.rows.filter(qualifiesForPlatformBenchmark);
  if (!qualifying.length) {
    return {
      scanned: board.rows.length,
      qualifying: 0,
      inserted: 0,
      errors: [],
    };
  }

  const now = new Date().toISOString();
  const inserts = qualifying.map((row) => ({
    match_sm_id: row.matchSmId,
    league_sm_id: row.leagueSmId,
    home_team_name: row.homeTeam,
    away_team_name: row.awayTeam,
    kickoff_at: row.kickoffAt,
    row_id: row.rowId,
    market_label: row.market,
    family: row.family,
    market_key: valueRowIdToMarketKey(row.rowId),
    bookmaker_key: PROPLINE_BOOK_TOTO,
    book_odds: row.bookOdds!,
    stake: PLATFORM_BENCHMARK_STAKE_EUROS,
    model_prob: row.modelProb,
    fair_odds: row.fairOdds,
    ovr_score: row.ovrScore!,
    reliability_score: row.reliabilityScore,
    qualified_at: now,
    status: "open" as const,
    source: "glpm",
    created_at: now,
    updated_at: now,
  }));

  // Append-only: ignore rows that already exist for (match_sm_id, row_id).
  const { data, error } = await client
    .from("platform_benchmark_picks")
    .upsert(inserts, {
      onConflict: "match_sm_id,row_id",
      ignoreDuplicates: true,
    })
    .select("id");

  if (error) {
    return {
      scanned: board.rows.length,
      qualifying: qualifying.length,
      inserted: 0,
      errors: [error.message],
    };
  }

  return {
    scanned: board.rows.length,
    qualifying: qualifying.length,
    inserted: (data ?? []).length,
    errors: [],
  };
}
