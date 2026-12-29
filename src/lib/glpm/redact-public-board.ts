import type { HomeFixturesLeague } from "@/components/glpm/HomeLeagueFixturesPanel";
import type { LiveScoreMatch, LiveScoresBoardPayload } from "@/lib/glpm/live-scores/types";

function redactLiveMatch(match: LiveScoreMatch): LiveScoreMatch {
  return {
    ...match,
    prediction: null,
    predictionSource: null,
    predictedHomeStats: null,
    predictedAwayStats: null,
    interactions: null,
  };
}

/** Strip model picks from a live-score board before it reaches anonymous visitors. */
export function redactPublicLiveScoresBoard(
  board: LiveScoresBoardPayload
): LiveScoresBoardPayload {
  return {
    ...board,
    matches: board.matches.map(redactLiveMatch),
    finishedToday: board.finishedToday.map(redactLiveMatch),
    yesterday: board.yesterday.map(redactLiveMatch),
  };
}

/** Keep fixture identity for marketing cards, drop paid model markets. */
export function redactPublicFixtureLeagues(
  leagues: HomeFixturesLeague[]
): HomeFixturesLeague[] {
  return leagues.map((league) => ({
    ...league,
    matches: league.matches.map((match) => ({
      ...match,
      prediction: null,
      predictionPriorSeason: null,
      predictionSeasonLabel: null,
      predictionPriorSeasonLabel: null,
      predictionSource: null,
    })),
  }));
}
