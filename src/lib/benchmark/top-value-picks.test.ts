import { describe, expect, it } from "vitest";
import {
  isOraclePlanAccess,
  selectTopValuePicksFromBoardRows,
  type TopValueBoardRow,
} from "@/lib/benchmark/top-value-picks";

function row(
  partial: Partial<TopValueBoardRow> &
    Pick<TopValueBoardRow, "matchSmId" | "rowId" | "homeTeam" | "awayTeam">
): TopValueBoardRow {
  return {
    kickoffAt: "2026-12-26T15:00:00+00:00",
    market: "Home win",
    family: "1X2",
    bookOdds: 2.1,
    ovrScore: 50,
    reliabilityScore: 40,
    ...partial,
  };
}

describe("isOraclePlanAccess", () => {
  it("unlocks oracle plan and admins", () => {
    expect(isOraclePlanAccess({ plan: "oracle", role: "user" })).toBe(true);
    expect(isOraclePlanAccess({ plan: "Oracle", role: "user" })).toBe(true);
    expect(isOraclePlanAccess({ plan: "edge", role: "admin" })).toBe(true);
  });

  it("locks pulse/edge/null for normal users", () => {
    expect(isOraclePlanAccess({ plan: "edge", role: "user" })).toBe(false);
    expect(isOraclePlanAccess({ plan: "pulse", role: "user" })).toBe(false);
    expect(isOraclePlanAccess({ plan: null, role: "user" })).toBe(false);
  });
});

describe("selectTopValuePicksFromBoardRows", () => {
  it("prefers qualifying OVR/Rel rows when any exist", () => {
    const picks = selectTopValuePicksFromBoardRows(
      [
        row({
          matchSmId: 1,
          rowId: "1x2-home",
          homeTeam: "Alpha",
          awayTeam: "Beta",
          ovrScore: 88,
          reliabilityScore: 34,
        }),
        row({
          matchSmId: 2,
          rowId: "ou-over-0.5",
          homeTeam: "Gamma",
          awayTeam: "Delta",
          market: "Over 0.5",
          family: "Goals O/U",
          ovrScore: 73,
          reliabilityScore: 81,
          bookOdds: 1.22,
        }),
      ],
      5
    );

    expect(picks).toHaveLength(1);
    expect(picks[0]?.homeTeamName).toBe("Gamma");
    expect(picks[0]?.marketLabel).toBe("Over 0.5");
  });

  it("falls back to high-OVR priced rows when nothing qualifies", () => {
    const picks = selectTopValuePicksFromBoardRows(
      [
        row({
          matchSmId: 1,
          rowId: "1x2-away",
          homeTeam: "Aston Villa",
          awayTeam: "Leeds United",
          market: "Away win",
          ovrScore: 83,
          reliabilityScore: 14,
          bookOdds: 3.15,
        }),
        row({
          matchSmId: 2,
          rowId: "1x2-home",
          homeTeam: "Bolton Wanderers",
          awayTeam: "Burnley",
          ovrScore: 87,
          reliabilityScore: 34,
          bookOdds: 2.25,
        }),
        row({
          matchSmId: 3,
          rowId: "ou-over-1.5",
          homeTeam: "Everton",
          awayTeam: "Sunderland",
          market: "Over 1.5",
          ovrScore: 0,
          reliabilityScore: 72,
          bookOdds: 1.28,
        }),
      ],
      5
    );

    expect(picks.map((p) => p.homeTeamName)).toEqual([
      "Bolton Wanderers",
      "Aston Villa",
    ]);
    expect(picks[0]?.ovrScore).toBe(87);
  });
});
