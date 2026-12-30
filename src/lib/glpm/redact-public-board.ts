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

