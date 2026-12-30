import resultsData from "../../../data/world-cup-2026/knockout-results.json";
import { R32_MATCH_ID_PREFIX } from "@/lib/world-cup/r32-hub-fixtures";
import type { ForecastMatchResult } from "@/lib/world-cup/tournament-simulation";

const FINAL_MATCH_NUMBER = 104;
const THIRD_PLACE_MATCH_NUMBER = 103;

export type KnockoutResult = {
  match_number: number;
  round: "R32" | "R16" | "QF" | "SF" | "3P" | "F";
  date: string;
  city: string;
  home_team: string;
  away_team: string;
  /** Score including extra time, excluding shootout kicks. */
  home_goals: number;
  away_goals: number;
  /** Score after normal time, which is what the match model predicts. */
  home_goals_90: number;
  away_goals_90: number;
  decided_by: "regulation" | "extra_time" | "penalties";
  home_pens: number | null;
  away_pens: number | null;
  winner: string;
};

export function loadKnockoutResults(): KnockoutResult[] {
  return (resultsData as { matches: KnockoutResult[] }).matches;
}

function resultByNumber(matchNumber: number): KnockoutResult | null {
  return loadKnockoutResults().find((m) => m.match_number === matchNumber) ?? null;
}

/** True once the final has a recorded winner. */
export function isWorldCupConcluded(): boolean {
  return Boolean(resultByNumber(FINAL_MATCH_NUMBER)?.winner);
}

export type WorldCupPodium = { champion: string; runnerUp: string; thirdPlace: string };

export function loserOf(m: KnockoutResult): string {
  return m.winner === m.home_team ? m.away_team : m.home_team;
}

export function getWorldCupPodium(): (WorldCupPodium & { finalScore: string }) | null {
  const final = resultByNumber(FINAL_MATCH_NUMBER);
  const third = resultByNumber(THIRD_PLACE_MATCH_NUMBER);
  if (!final || !third) return null;
  const [high, low] = [final.home_goals, final.away_goals].sort((a, b) => b - a);
  const suffix = {
    regulation: "",
    extra_time: " after extra time",
    penalties: " on penalties",
  }[final.decided_by];
  return {
    champion: final.winner,
    runnerUp: loserOf(final),
    thirdPlace: third.winner,
    finalScore: final.decided_by === "penalties" ? suffix.trim() : `${high}-${low}${suffix}`,
  };
}

/** The bracket as it was actually played, in the shape the bracket grid renders. */
export function buildActualBracketMatches(): ForecastMatchResult[] {
  return loadKnockoutResults().map((m) => {
    const home = { teamId: m.home_team, teamName: m.home_team };
    const away = { teamId: m.away_team, teamName: m.away_team };
    return {
      matchNumber: m.match_number,
      round: m.round,
      date: m.date,
      kickoffTime: null,
      city: m.city,
      homeTeam: home,
      awayTeam: away,
      homeGoals: m.home_goals,
      awayGoals: m.away_goals,
      winner: m.winner === m.home_team ? home : away,
      decidedBy: m.decided_by,
    };
  });
}

const ROUND_LABELS: Record<KnockoutResult["round"], string> = {
  R32: "Round of 32",
  R16: "Round of 16",
  QF: "Quarter-final",
  SF: "Semi-final",
  "3P": "Third place",
  F: "Final",
};

function resultByMatchId(matchId: string): KnockoutResult | null {
  if (!matchId.startsWith(R32_MATCH_ID_PREFIX)) return null;
  return resultByNumber(Number(matchId.slice(R32_MATCH_ID_PREFIX.length)));
}

export function knockoutRoundLabel(matchId: string): string | null {
  const m = resultByMatchId(matchId);
  return m ? ROUND_LABELS[m.round] : null;
}

/** "after extra time" or "Paraguay won 4-3 on penalties"; null when settled in normal time. */
export function knockoutResultNote(matchId: string): string | null {
  const m = resultByMatchId(matchId);
  if (!m || m.decided_by === "regulation") return null;
  if (m.decided_by === "extra_time") return "after extra time";
  const pens = [m.home_pens ?? 0, m.away_pens ?? 0].sort((a, b) => b - a);
  return `${m.winner} won ${pens[0]}-${pens[1]} on penalties`;
}

/** How a knockout game was settled, with the 90-minute score when it went further. */
export function knockoutResultFor(matchId: string): {
  decidedBy: KnockoutResult["decided_by"];
  score90: { home: number; away: number } | null;
} | null {
  const m = resultByMatchId(matchId);
  if (!m) return null;
  if (m.decided_by === "regulation") return { decidedBy: m.decided_by, score90: null };
  // Extra time only follows a level score, so the order of the teams does not matter here.
  return {
    decidedBy: m.decided_by,
    score90: { home: m.home_goals_90, away: m.away_goals_90 },
  };
}
