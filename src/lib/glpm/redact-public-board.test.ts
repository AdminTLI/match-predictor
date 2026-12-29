import { describe, expect, it } from "vitest";
import type { HomeFixturesLeague } from "@/components/glpm/HomeLeagueFixturesPanel";
import type { LiveScoreMatch, LiveScoresBoardPayload } from "@/lib/glpm/live-scores/types";
import {
  redactPublicFixtureLeagues,
  redactPublicLiveScoresBoard,
} from "./redact-public-board";

describe("public board redaction", () => {
  it("drops live-score model markets", () => {
    const match = {
      matchSmId: 1,
      leagueName: "Premier League",
      countryIso: "GB",
      countryName: "England",
      stadiumName: "Stadium",
      gameweek: 1,
      roundLabel: "Matchweek 1",
      homeTeamName: "Home",
      awayTeamName: "Away",
      homeTeamSmId: 1,
      awayTeamSmId: 2,
      homeLogoUrl: null,
      awayLogoUrl: null,
      homeScore: 1,
      awayScore: 0,
      statusLabel: "2nd Half",
      minute: 70,
      durationMinutes: 90,
      kickoffAt: null,
      timeline: [],
      homeMetrics: {
        possessionPct: 55,
        shots: 8,
        shotsOnTarget: 3,
        corners: 4,
        xg: 1.2,
      },
      awayMetrics: {
        possessionPct: 45,
        shots: 3,
        shotsOnTarget: 1,
        corners: 2,
        xg: 0.4,
      },
      prediction: {
        homeWin: 0.5,
        draw: 0.3,
        awayWin: 0.2,
        homeXg: 1.4,
        awayXg: 0.9,
        over25: 0.55,
        bttsYes: 0.48,
      },
      predictionSource: "stored",
      predictedHomeStats: {
        corners: 5,
        yellowCards: 2,
        redCards: 0,
        shots: 12,
        shotsOnTarget: 4,
        possession: 54,
      },
    } as LiveScoreMatch;

    const board = redactPublicLiveScoresBoard({
      matches: [match],
      finishedToday: [],
      yesterday: [],
      todayDate: "2026-12-29",
      yesterdayDate: "2026-12-28",
      syncedAt: null,
      source: "live",
    } satisfies LiveScoresBoardPayload);

    expect(board.matches[0]?.prediction).toBeNull();
    expect(board.matches[0]?.predictedHomeStats).toBeNull();
    expect(board.matches[0]?.interactions).toBeNull();
    expect(board.matches[0]?.homeScore).toBe(1);
  });

  it("drops upcoming fixture predictions", () => {
    const leagues: HomeFixturesLeague[] = [
      {
        leagueName: "Premier League",
        competitionId: 8,
        seasonId: 1,
        matches: [
          {
            matchSmId: 9,
            homeName: "Home",
            awayName: "Away",
            homeTeamSmId: 1,
            awayTeamSmId: 2,
            date: null,
            kickoffAt: null,
            venue: null,
            gameweek: 1,
            prediction: {
              homeWin: 0.6,
              draw: 0.2,
              awayWin: 0.2,
              homeXg: 1.8,
              awayXg: 0.7,
              over25: 0.6,
              bttsYes: 0.5,
            },
            predictionPriorSeason: null,
            predictionSeasonLabel: "2026/27",
            predictionPriorSeasonLabel: null,
            predictionSource: "cx",
            weather: null,
          },
        ],
      },
    ];
    const [league] = redactPublicFixtureLeagues(leagues);
    expect(league?.matches[0]?.prediction).toBeNull();
    expect(league?.matches[0]?.homeName).toBe("Home");
  });
});
