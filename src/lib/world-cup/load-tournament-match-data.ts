import { unstable_cache } from "next/cache";
import { cacheAgeLimitKey } from "@/lib/cache-age-limit";
import type { HubCardPrediction } from "@/lib/glpm/hub-prediction-map";
import { NL_HUB_CACHE_TAG } from "@/lib/nations-league/hub-load-cached";
import { tryCreateServiceClient } from "@/lib/supabase";
import type { TournamentMatchDetail } from "@/lib/world-cup/opta-match-detail";

/** Predictions saved before October 2026 have no both-teams-to-score chance. */
export type TournamentPrediction = Omit<HubCardPrediction, "bttsYes"> & { bttsYes: number | null };

export type TournamentMatchData = {
  detail: TournamentMatchDetail;
  prediction: TournamentPrediction | null;
};

const TABLES = {
  "world-cup": {
    ingests: "world_cup_player_stats_ingests",
    predictions: "world_cup_predictions",
    cacheTags: [] as string[],
  },
  "nations-league": {
    ingests: "nations_league_player_stats_ingests",
    predictions: "nations_league_predictions",
    // Expires together with the hub after new results are ingested.
    cacheTags: [NL_HUB_CACHE_TAG],
  },
};

export type Tournament = keyof typeof TABLES;

/** Only the snapshot fields the card needs; whole snapshots are several KB each. */
const PREDICTION_COLUMNS = [
  "match_id, home_win_pct, draw_pct, away_win_pct, over_2_5_pct",
  "lambda:snapshot->lambda",
  "mu:snapshot->mu",
  "btts:snapshot->btts_pct",
].join(", ");

export function toMatchPrediction(row: Record<string, unknown>): TournamentPrediction | null {
  const homeXg = Number(row.lambda ?? NaN);
  const awayXg = Number(row.mu ?? NaN);
  const [homeWin, draw, awayWin, over25] = [
    row.home_win_pct,
    row.draw_pct,
    row.away_win_pct,
    row.over_2_5_pct,
  ].map((v) => Number(v ?? NaN));
  const values = [homeXg, awayXg, homeWin!, draw!, awayWin!, over25!];
  if (!values.every(Number.isFinite)) return null;
  return {
    homeWin: homeWin!,
    draw: draw!,
    awayWin: awayWin!,
    homeXg,
    awayXg,
    over25: over25!,
    bttsYes: row.btts == null ? null : Number(row.btts) / 100,
  };
}

async function load(
  tournament: Tournament,
  matchIds: string[]
): Promise<Record<string, TournamentMatchData>> {
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Match data is unavailable");
  const tables = TABLES[tournament];
  const [ingests, predictions] = await Promise.all([
    supabase.from(tables.ingests).select("match_id, detail:parsed_summary->detail"),
    supabase.from(tables.predictions).select(PREDICTION_COLUMNS),
  ]);
  if (ingests.error) throw new Error(ingests.error.message);
  if (predictions.error) throw new Error(predictions.error.message);

  const wanted = new Set(matchIds);
  const predictionById = new Map(
    (predictions.data as unknown as Array<Record<string, unknown>>).map((p) => [
      String(p.match_id),
      toMatchPrediction(p),
    ])
  );
  const byMatch: Record<string, TournamentMatchData> = {};
  const ingestRows = (ingests.data ?? []) as unknown as Array<{
    match_id: string;
    detail: TournamentMatchDetail | null;
  }>;
  for (const row of ingestRows) {
    const id = String(row.match_id);
    if (!row.detail || !wanted.has(id)) continue;
    byMatch[id] = {
      detail: row.detail,
      prediction: predictionById.get(id) ?? null,
    };
  }
  return byMatch;
}

/** Timeline, team stats and pre-match prediction for each finished game. */
export async function loadTournamentMatchData(
  tournament: Tournament,
  matchIds: string[]
): Promise<Record<string, TournamentMatchData>> {
  try {
    return await unstable_cache(
      () => load(tournament, matchIds),
      ["tournament-match-data-v3", tournament, matchIds.join(","), cacheAgeLimitKey(1800)],
      { revalidate: 300, tags: TABLES[tournament].cacheTags }
    )();
  } catch (err) {
    console.error(`[${tournament}] match details failed to load`, err);
    return {};
  }
}
