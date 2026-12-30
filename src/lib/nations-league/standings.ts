import type { WcMatchRow, GroupStandingRow } from "@/lib/world-cup/standings";
import { findNationsLeagueTeamByName } from "@/lib/data/nations-league-2026-teams";
import { loadNlGroupDraw, leagueTierFromGroupCode } from "@/lib/nations-league/group-draw";

export type { WcMatchRow as NlMatchRow, GroupStandingRow };

function applyResult(
  table: Map<string, GroupStandingRow>,
  homeId: string,
  awayId: string,
  homeGoals: number,
  awayGoals: number,
  names: Map<string, string>
) {
  const home = table.get(homeId);
  const away = table.get(awayId);
  if (!home || !away) return;

  home.played += 1;
  away.played += 1;
  home.goalsFor += homeGoals;
  home.goalsAgainst += awayGoals;
  away.goalsFor += awayGoals;
  away.goalsAgainst += homeGoals;

  if (homeGoals > awayGoals) {
    home.won += 1;
    home.points += 3;
    away.lost += 1;
  } else if (homeGoals < awayGoals) {
    away.won += 1;
    away.points += 3;
    home.lost += 1;
  } else {
    home.drawn += 1;
    away.drawn += 1;
    home.points += 1;
    away.points += 1;
  }

  home.goalDifference = home.goalsFor - home.goalsAgainst;
  away.goalDifference = away.goalsFor - away.goalsAgainst;
  home.teamName = names.get(homeId) ?? home.teamName;
  away.teamName = names.get(awayId) ?? away.teamName;
}

type Criterion = (row: GroupStandingRow) => number;

/** Split a sorted run of teams into groups that are still level on every criterion. */
function splitLevel(rows: GroupStandingRow[], criteria: Criterion[]): GroupStandingRow[][] {
  const compare = (a: GroupStandingRow, b: GroupStandingRow) => {
    for (const value of criteria) {
      const diff = value(b) - value(a);
      if (diff !== 0) return diff;
    }
    return 0;
  };
  const groups: GroupStandingRow[][] = [];
  for (const row of [...rows].sort(compare)) {
    const last = groups[groups.length - 1];
    if (last && compare(last[0], row) === 0) last.push(row);
    else groups.push([row]);
  }
  return groups;
}

/**
 * UEFA order for teams level on points: results between those teams first (points, goal
 * difference, goals), restarted for any teams still level, and only then the whole group.
 * Disciplinary points and access-list position are not stored, so name order is the last resort.
 */
function breakTie(tied: GroupStandingRow[], matches: WcMatchRow[]): GroupStandingRow[] {
  if (tied.length < 2) return tied;

  const mini = new Map(tied.map((r) => [r.teamId, emptyRow(r.teamId, r.teamName)]));
  for (const m of matches) {
    if (!m.home_team_id || !m.away_team_id || m.home_goals == null || m.away_goals == null) continue;
    applyResult(mini, m.home_team_id, m.away_team_id, m.home_goals, m.away_goals, new Map());
  }
  const headToHead = (r: GroupStandingRow) => mini.get(r.teamId)!;
  const groups = splitLevel(tied, [
    (r) => headToHead(r).points,
    (r) => headToHead(r).goalDifference,
    (r) => headToHead(r).goalsFor,
  ]);
  if (groups.length > 1) return groups.flatMap((g) => breakTie(g, matches));

  const awayGoals = (r: GroupStandingRow) =>
    matches.reduce((sum, m) => sum + (m.away_team_id === r.teamId ? (m.away_goals ?? 0) : 0), 0);
  const awayWins = (r: GroupStandingRow) =>
    matches.filter(
      (m) => m.away_team_id === r.teamId && (m.away_goals ?? 0) > (m.home_goals ?? 0)
    ).length;
  return splitLevel(tied, [
    (r) => r.goalDifference,
    (r) => r.goalsFor,
    awayGoals,
    (r) => r.won,
    awayWins,
  ]).flatMap((g) => g.sort((a, b) => a.teamName.localeCompare(b.teamName)));
}

function rankTable(rows: GroupStandingRow[], matches: WcMatchRow[]): GroupStandingRow[] {
  return splitLevel(rows, [(r) => r.points])
    .flatMap((tied) => breakTie(tied, matches))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

function emptyRow(teamId: string, teamName: string): GroupStandingRow {
  return {
    teamId,
    teamName,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 0,
    rank: 0,
  };
}

/**
 * Compute standings for every NL mini-group (A1 to D2) from finished matches.
 */
export function computeAllNlGroupStandings(
  matches: WcMatchRow[],
  teamNames: Map<string, string>
): Record<string, GroupStandingRow[]> {
  const draw = loadNlGroupDraw();
  const result: Record<string, GroupStandingRow[]> = {};

  for (const [groupCode, names] of Object.entries(draw)) {
    const table = new Map<string, GroupStandingRow>();
    for (const name of names) {
      // The catalog id is the one matches use; a name lookup could hit a team's other stored id.
      const teamId = findNationsLeagueTeamByName(name)?.id;
      const id = teamId != null ? String(teamId) : `name:${name}`;
      table.set(id, emptyRow(id, name));
      teamNames.set(id, name);
    }

    const counted: WcMatchRow[] = [];
    for (const m of matches) {
      if (m.status !== "finished") continue;
      if ((m.group_code ?? "").toUpperCase() !== groupCode.toUpperCase()) continue;
      if (m.home_team_id == null || m.away_team_id == null) continue;
      if (m.home_goals == null || m.away_goals == null) continue;
      if (!table.has(m.home_team_id)) {
        table.set(
          m.home_team_id,
          emptyRow(m.home_team_id, teamNames.get(m.home_team_id) ?? m.home_team_name ?? "Home")
        );
      }
      if (!table.has(m.away_team_id)) {
        table.set(
          m.away_team_id,
          emptyRow(m.away_team_id, teamNames.get(m.away_team_id) ?? m.away_team_name ?? "Away")
        );
      }
      counted.push(m);
      applyResult(
        table,
        m.home_team_id,
        m.away_team_id,
        m.home_goals,
        m.away_goals,
        teamNames
      );
    }

    result[groupCode] = rankTable([...table.values()], counted);
  }

  return result;
}

export function groupStandingsByLeagueTier(
  all: Record<string, GroupStandingRow[]>
): Record<string, Record<string, GroupStandingRow[]>> {
  const out: Record<string, Record<string, GroupStandingRow[]>> = {
    A: {},
    B: {},
    C: {},
    D: {},
  };
  for (const [code, rows] of Object.entries(all)) {
    const tier = leagueTierFromGroupCode(code);
    if (!tier) continue;
    out[tier][code] = rows;
  }
  return out;
}
