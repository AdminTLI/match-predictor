import { describe, expect, it } from "vitest";
import { CX_MODEL_VERSION } from "@/lib/glpm-cx/apply-cx";
import {
  latestCxRowsByMatch,
  overlayUpcomingMatchCx,
  overlayUpcomingMatchesWithCx,
} from "@/lib/glpm/latest-cx-markets";
import type { GlpmHubUpcomingMatch } from "@/lib/glpm/hub-types";

function match(
  matchSmId: number,
  homeWin: number
): GlpmHubUpcomingMatch {
  return {
    matchSmId,
    homeName: "Home",
    awayName: "Away",
    homeTeamSmId: 1,
    awayTeamSmId: 2,
    date: "2026-12-26",
    kickoffAt: "2026-12-26T15:00:00Z",
    venue: null,
    gameweek: 17,
    prediction: {
      homeWin,
      draw: 0.26,
      awayWin: 0.39,
      homeXg: 1.47,
      awayXg: 1.53,
      over25: 0.57,
      bttsYes: 0.56,
    },
    predictionPriorSeason: null,
    predictionSeasonLabel: null,
    predictionPriorSeasonLabel: null,
    predictionSource: "cx",
    weather: null,
  };
}

describe("latest CX overlay", () => {
  it("keeps the first current-version row per match", () => {
    const latest = latestCxRowsByMatch([
      {
        match_sm_id: 10,
        model_version: CX_MODEL_VERSION,
        home_win_pct: 0.262,
        draw_pct: 0.261,
        away_win_pct: 0.477,
        home_xg: 0.918,
        away_xg: 1.325,
      },
      {
        match_sm_id: 10,
        model_version: "glpm_cx_v1.2",
        home_win_pct: 0.353,
        draw_pct: 0.265,
        away_win_pct: 0.381,
        home_xg: 1.47,
        away_xg: 1.53,
      },
      {
        match_sm_id: 10,
        model_version: CX_MODEL_VERSION,
        home_win_pct: 0.38,
        draw_pct: 0.236,
        away_win_pct: 0.383,
        home_xg: 1.32,
        away_xg: 1.33,
      },
    ]);
    expect(latest.get(10)?.home_win_pct).toBe(0.262);
  });

  it("replaces stale pack markets with the latest CX row", () => {
    const overlaid = overlayUpcomingMatchCx(match(10, 0.353), {
      home_win_pct: 0.262,
      draw_pct: 0.261,
      away_win_pct: 0.477,
      home_xg: 0.918,
      away_xg: 1.3254,
      btts_yes_pct: 0.398,
      over_under: { "2.5": { over: 0.386 } },
    });
    expect(overlaid.prediction?.homeWin).toBeCloseTo(0.262);
    expect(overlaid.prediction?.awayWin).toBeCloseTo(0.477);
    expect(overlaid.prediction?.homeXg).toBeCloseTo(0.918);
    expect(overlaid.predictionSource).toBe("cx");
  });

  it("leaves a card unchanged when no current CX row exists", () => {
    const original = match(11, 0.4);
    const [kept] = overlayUpcomingMatchesWithCx([original], new Map());
    expect(kept?.prediction?.homeWin).toBe(0.4);
  });
});
