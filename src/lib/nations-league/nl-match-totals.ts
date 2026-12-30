import fs from "node:fs";
import { upsertNationalMatchProcessMetrics } from "@/lib/data/match-process-metrics";
import { NL_COMPETITION_LABEL } from "@/lib/nations-league/group-draw";
import { optaSyntheticEventId } from "@/lib/nations-league/ingest-nl-opta-match";
import { internationalMatchTierWeight } from "@/lib/world-cup/international-strength";
import { swapOptaParsedMatch } from "@/lib/world-cup/match-orientation";
import { buildWcMatchSummary, type WcMatchSummary } from "@/lib/world-cup/match-summary";
import type { OptaParsedMatch } from "@/lib/world-cup/opta-html-parser";
import type { ParsedOptaFixture } from "@/lib/world-cup/opta-player-stats-parser";
import { fillMissingTeamTotals } from "@/lib/world-cup/player-stats-team-totals";
import type { SupabaseClient } from "@supabase/supabase-js";

/** A match with everything an Opta article would supply left empty. */
function matchWithoutArticle(parsed: ParsedOptaFixture): OptaParsedMatch {
  return {
    homeTeamName: parsed.homeTeamName,
    awayTeamName: parsed.awayTeamName,
    homeTeamApiId: parsed.homeTeamApiId,
    awayTeamApiId: parsed.awayTeamApiId,
    homeGoals: parsed.homeGoals ?? 0,
    awayGoals: parsed.awayGoals ?? 0,
    halfTimeHome: null,
    halfTimeAway: null,
    matchDate: parsed.matchDate,
    venue: null,
    attendance: null,
    referee: null,
    homeFormation: null,
    awayFormation: null,
    homeXg: null,
    awayXg: null,
    homeShots: null,
    awayShots: null,
    homeShotsOnTarget: null,
    awayShotsOnTarget: null,
    homeCorners: null,
    awayCorners: null,
    homeFoulsConceded: null,
    awayFoulsConceded: null,
    widgetStats: null,
    articleText: "",
    optaFacts: [],
    narrativeFeatures: {
      setPieceGoal: false,
      setPieceGoalRateMentioned: null,
      redCardsHome: 0,
      redCardsAway: 0,
      yellowCardsHome: 0,
      yellowCardsAway: 0,
      comebackWin: false,
      dominantPossessionSide: null,
      possessionHomePct: null,
      possessionAwayPct: null,
    },
    warnings: [],
    sourcePath: "",
  };
}

/** Team totals for a match that has the three player pages but no Opta article. */
export function buildNlMatchTotals(
  parsed: ParsedOptaFixture,
  matchSummaryPath: string | null | undefined,
  swapToStoredOrder: boolean
): { match: OptaParsedMatch; summary: WcMatchSummary } {
  const timelineHtml = matchSummaryPath ? fs.readFileSync(matchSummaryPath, "utf8") : "";
  const filled = fillMissingTeamTotals(matchWithoutArticle(parsed), parsed, timelineHtml);
  const match = swapToStoredOrder ? swapOptaParsedMatch(filled) : filled;
  return { match, summary: buildWcMatchSummary(match) };
}

/** Feed team xG and shots to the rating model, unless a full article already did (same row id). */
export async function saveNlMatchProcessMetrics(
  supabase: SupabaseClient,
  matchId: string,
  match: OptaParsedMatch
): Promise<void> {
  if (match.homeXg == null || match.awayXg == null) return;
  const { data: article } = await supabase
    .from("nations_league_post_match_ingests")
    .select("id")
    .eq("match_id", matchId)
    .limit(1);
  if (article?.length) return;

  await upsertNationalMatchProcessMetrics(supabase, {
    event_id: optaSyntheticEventId(matchId),
    source: "opta_html",
    match_date: match.matchDate,
    home_team_id: match.homeTeamApiId,
    away_team_id: match.awayTeamApiId,
    home_xg: match.homeXg,
    away_xg: match.awayXg,
    home_shots: match.homeShots,
    away_shots: match.awayShots,
    home_sot: match.homeShotsOnTarget,
    away_sot: match.awayShotsOnTarget,
    competition_tier: internationalMatchTierWeight(NL_COMPETITION_LABEL),
    payload: { competition: NL_COMPETITION_LABEL, derived_from: "player_pages" },
  });
}
