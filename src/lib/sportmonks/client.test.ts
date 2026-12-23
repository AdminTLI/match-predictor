import { describe, expect, it } from "vitest";
import { sanitizeFixtureInclude, sportmonksNextCursorToken } from "./client";

describe("sportmonksNextCursorToken", () => {
  it("passes through a raw cursor token", () => {
    expect(sportmonksNextCursorToken("WzEsNTAs")).toBe("WzEsNTAs");
  });

  it("extracts cursor from a next_cursor URL", () => {
    const url =
      "https://api.sportmonks.com/v3/football/fixtures/between/2026-09-13/2026-09-21?filters=fixtureLeagues:8&cursor=WzEsNTAsWyIyMDI2Il0&per_page=50";
    expect(sportmonksNextCursorToken(url)).toBe("WzEsNTAsWyIyMDI2Il0");
  });
});

describe("sanitizeFixtureInclude", () => {
  it("keeps nested sidelined, predicted lineups, metadata, and lineup xG", () => {
    const include = sanitizeFixtureInclude(
      "sidelined.sideline;sidelined.player;predictedLineups;metadata;lineups.xGLineup;unknownThing"
    );
    expect(include.split(";")).toEqual([
      "sidelined.sideline",
      "sidelined.player",
      "predictedLineups",
      "metadata",
      "lineups.xGLineup",
    ]);
  });
});
