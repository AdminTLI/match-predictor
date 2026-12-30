import originalForecastData from "../../../data/nations-league-2026/original-forecast.json";
import fixturesData from "../../../data/nations-league-2026/fixtures.json";
import { normalizeNationalTeamName } from "@/lib/data/world-cup-2026-teams";
import { leagueTierFromGroupCode, type NlLeagueTier } from "@/lib/nations-league/group-draw";
import type { GroupStandingRow } from "@/lib/world-cup/standings";
import { compareGroups, type GroupComparison } from "@/lib/world-cup/tournament-recap";

type GroupMatrix = Record<string, GroupStandingRow[]>;

/** Six games each, except the three-team League D groups with four. */
export function isLeaguePhaseComplete(groupMatrix: GroupMatrix): boolean {
  const tables = Object.values(groupMatrix);
  return (
    tables.length > 0 &&
    tables.every((rows) => rows.every((r) => r.played === (rows.length - 1) * 2))
  );
}

export function compareNlGroups(groupMatrix: GroupMatrix): GroupComparison[] {
  return compareGroups(groupMatrix, originalForecastData.groups);
}

export type PlacesComparison = { label: string; correct: number; places: number };

/** How many of the teams that earned something were in those places in our forecast. */
export function comparePlaces(groups: GroupComparison[]): PlacesComparison[] {
  const count = (label: string, tier: NlLeagueTier, topPlaces: number): PlacesComparison => {
    const inTier = groups.filter((g) => leagueTierFromGroupCode(g.groupCode) === tier);
    const correct = inTier.reduce((sum, g) => {
      const top = g.rows.slice(0, topPlaces);
      const forecast = new Set(top.map((r) => r.predicted));
      return sum + top.filter((r) => forecast.has(r.actual)).length;
    }, 0);
    return { label, correct, places: inTier.length * topPlaces };
  };
  return [
    count("Quarter-finalists (top two in League A)", "A", 2),
    count("League B group winners", "B", 1),
    count("League C group winners", "C", 1),
    count("League D group winners", "D", 1),
    {
      label: "Teams in their exact group position",
      correct: groups.reduce((sum, g) => sum + g.rows.filter((r) => r.correct).length, 0),
      places: groups.reduce((sum, g) => sum + g.rows.length, 0),
    },
  ];
}

const PLAYOFF_TEAMS = new Set(
  fixturesData.knockout
    .filter((f) => f.phase === "playoff")
    .flatMap((f) => [f.home, f.away].map(normalizeNationalTeamName))
);

export type NlGroupOutcome = "quarter-final" | "promoted" | "play-off" | "relegated" | null;

/**
 * What a final position led to in 2026/27, the season that moves to three leagues: all of
 * League D goes up, nobody drops out of League C, and only two League A teams go straight down.
 */
export function nlGroupOutcome(row: GroupStandingRow, tier: NlLeagueTier): NlGroupOutcome {
  if (tier === "D") return "promoted";
  if (tier === "A" && row.rank <= 2) return "quarter-final";
  if (tier !== "A" && row.rank === 1) return "promoted";
  if (PLAYOFF_TEAMS.has(normalizeNationalTeamName(row.teamName))) return "play-off";
  return tier === "A" && row.rank === 4 ? "relegated" : null;
}
