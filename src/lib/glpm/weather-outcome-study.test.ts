import { describe, expect, it } from "vitest";
import {
  chronologicalSplit,
  recommendWeatherWeight,
  scoreWeatherStudy,
  studyWeatherMultiplier,
  type WeatherStudyMatch,
} from "./weather-outcome-study";

const sample = (partial: Partial<WeatherStudyMatch>): WeatherStudyMatch => ({
  matchSmId: 1,
  leagueSmId: 8,
  kickoffAt: "2026-08-01T15:00:00Z",
  homeXgActual: 1.2,
  awayXgActual: 0.9,
  homeGoals: 1,
  awayGoals: 0,
  predHomeXg: 1.3,
  predAwayXg: 1.0,
  predHomeWin: 0.45,
  predDraw: 0.27,
  predAwayWin: 0.28,
  precipMm: 0,
  windKph: 10,
  tempC: 16,
  weatherSource: "snapshot",
  ...partial,
});

describe("weather outcome study", () => {
  it("uses a time-based split", () => {
    const rows = [
      sample({ matchSmId: 1, kickoffAt: "2026-08-01T12:00:00Z" }),
      sample({ matchSmId: 2, kickoffAt: "2026-09-01T12:00:00Z" }),
      sample({ matchSmId: 3, kickoffAt: "2026-10-01T12:00:00Z" }),
    ];
    const split = chronologicalSplit(rows, 0.67);
    expect(split.train.map((r) => r.matchSmId)).toEqual([1, 2]);
    expect(split.test.map((r) => r.matchSmId)).toEqual([3]);
  });

  it("scores base and current weather without changing live config", () => {
    const metrics = scoreWeatherStudy([sample({ precipMm: 3, windKph: 40 })], "current");
    expect(metrics.n).toBe(1);
    expect(metrics.logLoss1x2).toBeGreaterThan(0);
  });

  it("does not recommend increasing weather weight", () => {
    const rec = recommendWeatherWeight(
      { n: 10, xgMae: 0.8, xgRmse: 1, logLoss1x2: 1.01, brier1x2: 0.6 },
      { n: 10, xgMae: 0.8, xgRmse: 1, logLoss1x2: 1.02, brier1x2: 0.61 }
    );
    expect(rec.toLowerCase()).toContain("do not increase weather weight");
  });

  it("keeps the retired multiplier tiers for offline scoring", () => {
    expect(studyWeatherMultiplier({ precipitationMm: 0.2, windSpeedKph: 10 })).toBe(1);
    expect(studyWeatherMultiplier({ precipitationMm: 0.6, windSpeedKph: 10 })).toBeCloseTo(0.99, 5);
    expect(studyWeatherMultiplier({ precipitationMm: 3, windSpeedKph: 40 })).toBeCloseTo(0.96 * 0.97, 5);
  });
});
