import { describe, expect, it } from "vitest";
import {
  filterRegularSeasonMatches,
  isRegularSeasonMatch,
  isRegularSeasonStage,
} from "./regular-season";

describe("regular season filter", () => {
  it("keeps unknown stage rows", () => {
    expect(isRegularSeasonStage(null)).toBe(true);
    expect(isRegularSeasonMatch({})).toBe(true);
  });

  it("keeps Regular Season and drops play-offs", () => {
    expect(isRegularSeasonStage("Regular Season")).toBe(true);
    expect(isRegularSeasonStage("Championship Play-offs")).toBe(false);
    expect(isRegularSeasonStage("Promotion Playoffs")).toBe(false);
    expect(
      isRegularSeasonMatch({
        payload: { stage: { name: "Relegation Play-offs" } },
      })
    ).toBe(false);
  });

  it("filters mixed lists", () => {
    const rows = [
      { id: 1, stage_name: "Regular Season" },
      { id: 2, stage_name: "Play-offs" },
      { id: 3 },
    ];
    expect(filterRegularSeasonMatches(rows).map((r) => r.id)).toEqual([1, 3]);
  });
});
