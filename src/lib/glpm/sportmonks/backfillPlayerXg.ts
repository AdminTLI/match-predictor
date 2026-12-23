/**
 * Paced SportMonks /expected/lineups backfill for player xG (type 5304).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { filterRegularSeasonMatches } from "@/lib/glpm/regular-season";
import { persistFixturePlayerXg } from "@/lib/glpm/sportmonks/persistIdentityExtras";
import { createSportmonksClient, type SportmonksClient } from "@/lib/sportmonks/client";
import { chunkIds, DEFAULT_GLPM_SEASON_IDS_2026_27 } from "@/lib/sportmonks/constants";
import type { SmFixture } from "@/lib/sportmonks/types";

type Client = SupabaseClient<Database>;

export async function backfillPlayerMatchXg(opts: {
  supabase: Client;
  client?: SportmonksClient;
  seasonIds?: number[];
  limit?: number;
  dryRun?: boolean;
}): Promise<{ attempted: number; stored: number; notes: string[] }> {
  const notes: string[] = [];
  const seasonIds = opts.seasonIds?.length ? opts.seasonIds : DEFAULT_GLPM_SEASON_IDS_2026_27;
  const limit = opts.limit ?? 40;
  const sm = opts.client ?? createSportmonksClient();
  let attempted = 0;
  let stored = 0;

  for (const seasonId of seasonIds) {
    const { data: matches } = await opts.supabase
      .from("glpm_matches")
      .select("sm_id,season_id,league_sm_id,stage_name,stage_type")
      .eq("season_id", seasonId)
      .not("home_score", "is", null)
      .not("away_score", "is", null)
      .order("kickoff_at", { ascending: false })
      .limit(400);

    const regular = filterRegularSeasonMatches(matches ?? []);
    const matchIds = regular.map((m) => m.sm_id);
    if (!matchIds.length) continue;

    const have = new Set<number>();
    const lookupIds = matchIds.slice(0, 400);
    for (let from = 0; from < 20000; from += 1000) {
      const { data: existing } = await opts.supabase
        .from("glpm_player_match_xg")
        .select("match_sm_id")
        .in("match_sm_id", lookupIds)
        .range(from, from + 999);
      for (const row of existing ?? []) have.add(row.match_sm_id);
      if (!existing || existing.length < 1000) break;
    }
    const missing = matchIds.filter((id) => !have.has(id)).slice(0, limit);
    attempted += missing.length;
    if (!missing.length || opts.dryRun) {
      await writeCoverage(opts.supabase, seasonId, regular[0]?.league_sm_id ?? null, matchIds);
      continue;
    }

    try {
      // fixtureIds filters on /expected/lineups are unreliable on this plan.
      // Fixture includes return lineups.xglineup for the requested matches.
      const pulled: SmFixture[] = [];
      for (const chunk of chunkIds(missing, 20)) {
        const res = await sm.getFixturesMulti(chunk, "lineups;lineups.details.type;lineups.xGLineup");
        pulled.push(...(Array.isArray(res.data) ? res.data : []));
      }
      const before = await countMatchXg(opts.supabase, missing);
      for (const fixture of pulled) {
        await persistFixturePlayerXg(opts.supabase, fixture);
      }
      const after = await countMatchXg(opts.supabase, missing);
      stored += Math.max(0, after - before);
    } catch (err) {
      notes.push(
        `season ${seasonId} player xG backfill failed: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    await writeCoverage(opts.supabase, seasonId, regular[0]?.league_sm_id ?? null, matchIds);
  }

  return { attempted, stored, notes };
}

async function countMatchXg(supabase: Client, matchIds: number[]): Promise<number> {
  const have = new Set<number>();
  for (let from = 0; from < 20000; from += 1000) {
    const { data } = await supabase
      .from("glpm_player_match_xg")
      .select("match_sm_id")
      .in("match_sm_id", matchIds)
      .range(from, from + 999);
    for (const row of data ?? []) have.add(row.match_sm_id);
    if (!data || data.length < 1000) break;
  }
  return have.size;
}

async function writeCoverage(
  supabase: Client,
  seasonId: number,
  competitionId: number | null,
  matchIds: number[]
): Promise<void> {
  try {
    const withXgIds = new Set<number>();
    const ids = matchIds.slice(0, 400);
    for (let from = 0; from < 20000; from += 1000) {
      const { data } = await supabase
        .from("glpm_player_match_xg")
        .select("match_sm_id")
        .in("match_sm_id", ids)
        .range(from, from + 999);
      for (const row of data ?? []) withXgIds.add(row.match_sm_id);
      if (!data || data.length < 1000) break;
    }
    const withXg = withXgIds.size;
    const finished = matchIds.length;
    const coverage = finished > 0 ? withXg / finished : 0;
    await supabase.from("glpm_player_xg_coverage").upsert({
      season_id: seasonId,
      competition_id: competitionId,
      finished_regular_matches: finished,
      matches_with_player_xg: withXg,
      coverage,
      checked_at: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("[player-xg-coverage]", err instanceof Error ? err.message : err);
  }
}
