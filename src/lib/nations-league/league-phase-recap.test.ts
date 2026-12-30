import { describe, expect, it } from "vitest";
import {
  compareNlGroups,
  comparePlaces,
  isLeaguePhaseComplete,
  nlGroupOutcome,
} from "@/lib/nations-league/league-phase-recap";
import { computeAllNlGroupStandings } from "@/lib/nations-league/standings";
import type { GroupStandingRow, WcMatchRow } from "@/lib/world-cup/standings";

const IDS = { Portugal: "4704", Norway: "4475", Denmark: "4476", Wales: "4702" };

function game(home: keyof typeof IDS, away: keyof typeof IDS, hg: number, ag: number): WcMatchRow {
  return {
    id: `${home}-${away}`,
    date: "2026-10-01",
    status: "finished",
    group_code: "A4",
    home_team_id: IDS[home],
    away_team_id: IDS[away],
    home_team_name: home,
    away_team_name: away,
    home_goals: hg,
    away_goals: ag,
  } as WcMatchRow;
}

/** The real 2026/27 Group A4 results. */
const GROUP_A4 = [
  game("Norway", "Denmark", 3, 2),
  game("Portugal", "Wales", 1, 0),
  game("Denmark", "Wales", 2, 0),
  game("Norway", "Portugal", 1, 2),
  game("Denmark", "Portugal", 2, 4),
  game("Wales", "Norway", 2, 1),
  game("Portugal", "Norway", 2, 1),
  game("Wales", "Denmark", 0, 1),
  game("Norway", "Wales", 3, 1),
  game("Portugal", "Denmark", 1, 4),
  game("Denmark", "Norway", 2, 3),
  game("Wales", "Portugal", 2, 3),
];

describe("Nations League group order", () => {
  it("puts head-to-head results ahead of goal difference", () => {
    const table = computeAllNlGroupStandings(GROUP_A4, new Map()).A4;
    expect(table.map((r) => r.teamName)).toEqual(["Portugal", "Norway", "Denmark", "Wales"]);
    const [, norway, denmark] = table;
    expect(norway.points).toBe(denmark.points);
    expect(norway.goalDifference).toBeLessThan(denmark.goalDifference);
  });

  it("falls back to group goal difference when head-to-head is level", () => {
    const table = computeAllNlGroupStandings(
      [
        game("Norway", "Denmark", 1, 1),
        game("Denmark", "Norway", 0, 0),
        game("Norway", "Wales", 1, 0),
        game("Denmark", "Wales", 4, 0),
      ],
      new Map()
    ).A4;
    expect(table[0].teamName).toBe("Denmark");
  });
});

function table(names: string[], played = 6): GroupStandingRow[] {
  return names.map((teamName, i) => ({
    teamId: teamName,
    teamName,
    rank: i + 1,
    played,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 0,
  }));
}

describe("league phase recap", () => {
  it("counts quarter-finalists in either order and exact places only in order", () => {
    const groups = compareNlGroups({ A3: table(["England", "Spain", "Croatia", "Czechia"]) });
    const places = comparePlaces(groups);
    expect(places[0]).toMatchObject({ correct: 2, places: 2 });
    expect(places.at(-1)).toMatchObject({ correct: 2, places: 4 });
  });

  it("knows when every group game has been played", () => {
    expect(isLeaguePhaseComplete({ D1: table(["Malta", "Andorra", "Gibraltar"], 4) })).toBe(true);
    expect(isLeaguePhaseComplete({ A3: table(["England", "Spain", "Croatia", "Czechia"], 5) })).toBe(
      false
    );
  });

  it("follows the 2026/27 promotion and relegation rules", () => {
    const [belgium, , , wales] = table(["Belgium", "France", "Italy", "Wales"]);
    expect(nlGroupOutcome(belgium, "A")).toBe("quarter-final");
    expect(nlGroupOutcome(wales, "A")).toBe("play-off");
    expect(nlGroupOutcome(table(["a", "b", "c", "Türkiye"])[3], "A")).toBe("relegated");
    expect(nlGroupOutcome(table(["a", "b", "c", "Latvia"])[3], "C")).toBeNull();
    expect(nlGroupOutcome(table(["a", "b", "Gibraltar"])[2], "D")).toBe("promoted");
  });
});
