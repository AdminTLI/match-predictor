import finalRoundsData from "../../../data/world-cup-2026/final-rounds-fixtures.json";
import { normalizeNationalTeamName } from "@/lib/data/world-cup-2026-teams";
import type { QfFixtureRecord } from "@/lib/world-cup/qf-hub-fixtures";
import { R32_MATCH_ID_PREFIX, r32MatchId } from "@/lib/world-cup/r32-hub-fixtures";
import { resolveStadiumVenue } from "@/lib/world-cup/stadium-metadata";
import type { WcMatchRow } from "@/lib/world-cup/standings";

/** Semi-finals (101, 102), third place (103) and final (104). */
export type FinalRoundsFixtureRecord = QfFixtureRecord;

const ROUND_BY_MATCH_NUMBER: Record<number, string> = {
  101: "SF",
  102: "SF",
  103: "3P",
  104: "F",
};

export function loadFinalRoundsFixtures(): FinalRoundsFixtureRecord[] {
  const file = finalRoundsData as { fixtures?: FinalRoundsFixtureRecord[] };
  return [...(file.fixtures ?? [])].sort((a, b) => a.match_number - b.match_number);
}

function resolveTeamId(name: string, teamNames: Map<string, string>): string | null {
  const key = normalizeNationalTeamName(name);
  for (const [id, teamName] of teamNames) {
    if (normalizeNationalTeamName(teamName) === key) return id;
  }
  return null;
}

export function buildFinalRoundsHubMatchRows(
  teamNames: Map<string, string>
): Array<WcMatchRow & { home_team_name: string; away_team_name: string }> {
  return loadFinalRoundsFixtures().map((fx) => {
    const venueMeta = resolveStadiumVenue(fx.city) ?? resolveStadiumVenue(fx.stadium);
    return {
      id: r32MatchId(fx.match_number),
      date: fx.date,
      time: fx.kickoff_time,
      competition: "FIFA World Cup 2026",
      round: ROUND_BY_MATCH_NUMBER[fx.match_number] ?? null,
      group_code: null,
      status: fx.status ?? "scheduled",
      home_team_id: resolveTeamId(fx.home_team, teamNames),
      away_team_id: resolveTeamId(fx.away_team, teamNames),
      home_goals: fx.home_goals ?? null,
      away_goals: fx.away_goals ?? null,
      home_team_name: fx.home_team,
      away_team_name: fx.away_team,
      venue: fx.venue_raw,
      venue_city: fx.city,
      venue_label: fx.stadium,
      venue_altitude_meters: venueMeta?.altitude_meters ?? null,
    };
  });
}

export function isFinalRoundsHubMatchId(id: string | null | undefined): boolean {
  if (!id?.startsWith(R32_MATCH_ID_PREFIX)) return false;
  const num = Number(id.slice(R32_MATCH_ID_PREFIX.length));
  return num >= 101 && num <= 104;
}
