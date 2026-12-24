import { describe, expect, it } from "vitest";
import type { GlpmHubUpcomingMatch } from "@/lib/glpm/hub-types";
import { groupUpcomingMatchesByDay } from "@/lib/glpm/upcoming-match-days";

function match(
  partial: Pick<GlpmHubUpcomingMatch, "matchSmId" | "kickoffAt" | "date">
): GlpmHubUpcomingMatch {
  return {
    homeName: "Home",
    awayName: "Away",
    homeTeamSmId: 1,
    awayTeamSmId: 2,
    venue: null,
    gameweek: 5,
    prediction: null,
    predictionPriorSeason: null,
    predictionSeasonLabel: null,
    predictionPriorSeasonLabel: null,
    predictionSource: null,
    weather: null,
    ...partial,
  };
}

describe("groupUpcomingMatchesByDay", () => {
  it("keeps one group per local day and sorts matches inside the day", () => {
    const groups = groupUpcomingMatchesByDay([
      match({ matchSmId: 2, kickoffAt: null, date: "2026-12-27" }),
      match({ matchSmId: 1, kickoffAt: null, date: "2026-12-27" }),
      match({ matchSmId: 3, kickoffAt: null, date: "2026-12-30" }),
    ]);

    expect(groups.map((group) => group.day)).toEqual(["2026-12-27", "2026-12-30"]);
    expect(groups[0]?.matches.map((row) => row.matchSmId)).toEqual([1, 2]);
    expect(groups[1]?.matches.map((row) => row.matchSmId)).toEqual([3]);
  });

  it("places matches with no date after dated days", () => {
    const groups = groupUpcomingMatchesByDay([
      match({ matchSmId: 9, kickoffAt: null, date: null }),
      match({ matchSmId: 4, kickoffAt: "2027-01-02T15:00:00.000Z", date: "2027-01-02" }),
    ]);

    expect(groups.map((group) => group.day)).toEqual(["2027-01-02", null]);
    expect(groups[1]?.matches.map((row) => row.matchSmId)).toEqual([9]);
  });
});
