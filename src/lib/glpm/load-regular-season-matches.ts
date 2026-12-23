import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { filterRegularSeasonMatches } from "@/lib/glpm/regular-season";

type Client = SupabaseClient<Database>;

export async function loadFinishedSeasonMatches(
  client: Client,
  seasonId: number,
  extraSelect = ""
): Promise<
  Array<{
    sm_id: number;
    home_team_sm_id: number;
    away_team_sm_id: number;
    home_score: number | null;
    away_score: number | null;
    match_date: string | null;
    kickoff_at: string | null;
    gameweek: number | null;
    stage_name: string | null;
    stage_type: string | null;
    payload: unknown;
  }>
> {
  const select =
    `sm_id,home_team_sm_id,away_team_sm_id,home_score,away_score,match_date,kickoff_at,gameweek,stage_name,stage_type${extraSelect ? `,${extraSelect}` : ""}`;
  const withStage = await client
    .from("glpm_matches")
    .select(select)
    .eq("season_id", seasonId)
    .not("home_score", "is", null)
    .not("away_score", "is", null)
    .limit(800);
  if (!withStage.error) {
    return filterRegularSeasonMatches(
      ((withStage.data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => ({
        sm_id: Number(row.sm_id),
        home_team_sm_id: Number(row.home_team_sm_id),
        away_team_sm_id: Number(row.away_team_sm_id),
        home_score: row.home_score == null ? null : Number(row.home_score),
        away_score: row.away_score == null ? null : Number(row.away_score),
        match_date: (row.match_date as string | null) ?? null,
        kickoff_at: (row.kickoff_at as string | null) ?? null,
        gameweek: row.gameweek == null ? null : Number(row.gameweek),
        stage_name: (row.stage_name as string | null) ?? null,
        stage_type: (row.stage_type as string | null) ?? null,
        payload: null,
      }))
    );
  }
  const fallback = await client
    .from("glpm_matches")
    .select(
      "sm_id,home_team_sm_id,away_team_sm_id,home_score,away_score,match_date,kickoff_at,gameweek,payload"
    )
    .eq("season_id", seasonId)
    .not("home_score", "is", null)
    .not("away_score", "is", null)
    .limit(800);
  return filterRegularSeasonMatches(
    ((fallback.data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => ({
      sm_id: Number(row.sm_id),
      home_team_sm_id: Number(row.home_team_sm_id),
      away_team_sm_id: Number(row.away_team_sm_id),
      home_score: row.home_score == null ? null : Number(row.home_score),
      away_score: row.away_score == null ? null : Number(row.away_score),
      match_date: (row.match_date as string | null) ?? null,
      kickoff_at: (row.kickoff_at as string | null) ?? null,
      gameweek: row.gameweek == null ? null : Number(row.gameweek),
      stage_name: null,
      stage_type: null,
      payload: row.payload,
    }))
  );
}

export async function loadRegularSeasonMatchIds(
  client: Client,
  seasonId: number | null,
  matchIds?: number[]
): Promise<Set<number>> {
  if (matchIds && matchIds.length === 0) return new Set();
  const ids = new Set<number>();
  const chunks = matchIds
    ? Array.from({ length: Math.ceil(matchIds.length / 200) }, (_, i) => matchIds.slice(i * 200, i * 200 + 200))
    : [null];
  for (const chunk of chunks) {
    let query = client
      .from("glpm_matches")
      .select("sm_id,stage_name,stage_type")
      .limit(800);
    if (seasonId != null) query = query.eq("season_id", seasonId);
    if (chunk) query = query.in("sm_id", chunk);
    const withStage = await query;
    if (!withStage.error) {
      for (const row of filterRegularSeasonMatches(withStage.data ?? [])) ids.add(row.sm_id);
      continue;
    }
    let fallbackQuery = client
      .from("glpm_matches")
      .select("sm_id,payload")
      .limit(800);
    if (seasonId != null) fallbackQuery = fallbackQuery.eq("season_id", seasonId);
    if (chunk) fallbackQuery = fallbackQuery.in("sm_id", chunk);
    const fallback = await fallbackQuery;
    for (const row of filterRegularSeasonMatches(fallback.data ?? [])) ids.add(row.sm_id);
  }
  return ids;
}
