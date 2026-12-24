/**
 * Latest current-version GLPM-CX markets for hub cards.
 * Home packs can lag behind CX writes; overlay keeps cards aligned with Predict.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { CX_MODEL_VERSION } from "@/lib/glpm-cx/apply-cx";
import {
  hubPredictionFromHistoryRow,
  type HubCardPrediction,
  type HubHistoryMarketRow,
} from "@/lib/glpm/hub-prediction-map";
import type { GlpmHubUpcomingMatch } from "@/lib/glpm/hub-types";
import { chunkIds } from "@/lib/sportmonks/constants";

type Client = SupabaseClient<Database>;

export type LatestCxMarketRow = HubHistoryMarketRow & {
  match_sm_id: number | string | null;
  executed_at?: string | null;
  model_version?: string | null;
};

const CX_MARKET_SELECT =
  "match_sm_id,home_win_pct,draw_pct,away_win_pct,home_xg,away_xg,btts_yes_pct,over_under,executed_at,model_version";

export function latestCxRowsByMatch(
  rows: LatestCxMarketRow[]
): Map<number, LatestCxMarketRow> {
  const latest = new Map<number, LatestCxMarketRow>();
  for (const row of rows) {
    const id = Number(row.match_sm_id);
    if (!Number.isFinite(id) || latest.has(id)) continue;
    if (row.model_version != null && row.model_version !== CX_MODEL_VERSION) {
      continue;
    }
    latest.set(id, row);
  }
  return latest;
}

export function overlayUpcomingMatchCx(
  match: GlpmHubUpcomingMatch,
  cxRow: HubHistoryMarketRow | null | undefined
): GlpmHubUpcomingMatch {
  if (!cxRow) return match;
  const prediction: HubCardPrediction = hubPredictionFromHistoryRow(cxRow);
  return {
    ...match,
    prediction,
    predictionSource: "cx",
  };
}

export function overlayUpcomingMatchesWithCx(
  matches: GlpmHubUpcomingMatch[],
  latestByMatch: Map<number, LatestCxMarketRow>
): GlpmHubUpcomingMatch[] {
  return matches.map((match) =>
    overlayUpcomingMatchCx(match, latestByMatch.get(match.matchSmId) ?? null)
  );
}

export async function loadLatestCxMarketsByMatch(
  client: Client,
  matchIds: number[]
): Promise<Map<number, LatestCxMarketRow>> {
  const ids = [...new Set(matchIds.filter((id) => Number.isFinite(id) && id > 0))];
  const latest = new Map<number, LatestCxMarketRow>();
  if (!ids.length) return latest;

  for (const chunk of chunkIds(ids, 80)) {
    const { data, error } = await client
      .from("glpm_cx_prediction_history")
      .select(CX_MARKET_SELECT)
      .in("match_sm_id", chunk)
      .eq("model_version", CX_MODEL_VERSION)
      .order("executed_at", { ascending: false });
    if (error) {
      console.warn("[glpm-hub] latest CX overlay load failed", error);
      continue;
    }
    for (const row of data ?? []) {
      const id = Number(row.match_sm_id);
      if (!Number.isFinite(id) || latest.has(id)) continue;
      latest.set(id, row);
    }
  }

  return latest;
}

export async function overlayHomeUpcomingWithLatestCx(
  client: Client,
  matches: GlpmHubUpcomingMatch[]
): Promise<GlpmHubUpcomingMatch[]> {
  if (!matches.length) return matches;
  const latest = await loadLatestCxMarketsByMatch(
    client,
    matches.map((match) => match.matchSmId)
  );
  return overlayUpcomingMatchesWithCx(matches, latest);
}
