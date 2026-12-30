import { describe, expect, it } from "vitest";
import { loadKnockoutResults } from "@/lib/world-cup/tournament-conclusion";
import {
  buildModelFacts,
  compareGroups,
  compareRounds,
  computeModelRecord,
  loadOriginalForecast,
  loadPredictionRecord,
} from "@/lib/world-cup/tournament-recap";

const FINAL_TABLES: Record<string, string[]> = {
  A: ["Mexico", "South Africa", "Korea Republic", "Czechia"],
  B: ["Switzerland", "Canada", "Bosnia & Herzegovina", "Qatar"],
  C: ["Brazil", "Morocco", "Scotland", "Haiti"],
  D: ["USA", "Australia", "Paraguay", "Türkiye"],
  E: ["Germany", "Côte d'Ivoire", "Ecuador", "Curaçao"],
  F: ["Netherlands", "Japan", "Sweden", "Tunisia"],
  G: ["Belgium", "Egypt", "IR Iran", "New Zealand"],
  H: ["Spain", "Cabo Verde", "Uruguay", "Saudi Arabia"],
  I: ["France", "Norway", "Senegal", "Iraq"],
  J: ["Argentina", "Austria", "Algeria", "Jordan"],
  K: ["Colombia", "Portugal", "Congo DR", "Uzbekistan"],
  L: ["England", "Croatia", "Ghana", "Panama"],
};
const groupMatrix = Object.fromEntries(
  Object.entries(FINAL_TABLES).map(([code, teams]) => [code, teams.map((teamName) => ({ teamName }))])
);

describe("tournament recap", () => {
  it("compares every knockout round with the forecast", () => {
    const hits = Object.fromEntries(
      compareRounds().map((r) => [r.round, [r.correct.length, r.places]])
    );
    expect(hits).toEqual({ R32: [24, 32], R16: [10, 16], QF: [5, 8], SF: [4, 4], F: [1, 2] });
    for (const r of compareRounds()) expect(r.missed).toHaveLength(r.wrong.length);
  });

  it("matches group teams across spellings", () => {
    const groups = compareGroups(groupMatrix);
    expect(groups).toHaveLength(12);
    expect(groups.filter((g) => !g.winnerCorrect).map((g) => g.groupCode)).toEqual(["K"]);
    expect(groups.filter((g) => g.exactOrder).map((g) => g.groupCode)).toEqual(["B", "C", "F", "J"]);
  });

  it("feeds each forecast winner into the next round", () => {
    const { knockout, champion } = loadOriginalForecast();
    for (const round of ["R16", "QF", "SF", "F"]) {
      const earlier = { R16: "R32", QF: "R16", SF: "QF", F: "SF" }[round];
      const winners = knockout.filter((m) => m.round === earlier).map((m) => m.winner).sort();
      const teams = knockout
        .filter((m) => m.round === round)
        .flatMap((m) => [m.home_team, m.away_team])
        .sort();
      expect(teams).toEqual(winners);
    }
    expect(knockout.find((m) => m.round === "F")?.winner).toBe(champion);
  });

  it("summarises the prediction record", () => {
    const r = computeModelRecord();
    expect(r.matches).toBe(97);
    expect(r.decidedGroupGames).toEqual({ hits: 45, total: 51 });
    expect(r.knockoutTies).toEqual({ hits: 21, total: 26 });
    expect(r.strongFavourites).toEqual({ total: 27, won: 19, drew: 8, lost: 0 });
    expect(r.exactScores).toHaveLength(14);
    expect(r.brier).toBeCloseTo(0.529, 3);
    expect(r.goalsPerMatch.predicted).toBeCloseTo(2.92, 2);
    expect(r.goalsPerMatch.actual).toBeCloseTo(2.84, 2);
  });

  it("grades knockout predictions against the official results", () => {
    const results = new Map(loadKnockoutResults().map((m) => [`wc2026-ko-${m.match_number}`, m]));
    for (const p of loadPredictionRecord().filter((x) => x.stage === "knockout")) {
      const m = results.get(p.match_id)!;
      expect([p.home_team, p.away_team]).toEqual([m.home_team, m.away_team]);
      expect([p.home_goals_90, p.away_goals_90]).toEqual([m.home_goals_90, m.away_goals_90]);
      expect(p.advanced === "h" ? m.home_team : m.away_team).toBe(m.winner);
    }
  });

  it("writes facts without long dashes", () => {
    const facts = buildModelFacts(compareGroups(groupMatrix));
    expect(facts).toHaveLength(8);
    expect(JSON.stringify(facts)).not.toMatch(/[\u2013\u2014]|NaN|undefined/);
  });
});
