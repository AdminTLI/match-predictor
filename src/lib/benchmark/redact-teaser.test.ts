import { describe, expect, it } from "vitest";
import { redactPublicValueTeaser } from "./redact-teaser";

describe("redactPublicValueTeaser", () => {
  it("hides match identity, odds, and model scores on the public teaser", () => {
    const [row] = redactPublicValueTeaser([
      {
        matchSmId: 9,
        homeTeamName: "Ajax",
        awayTeamName: "PSV",
        kickoffAt: "2026-12-26T15:00:00Z",
        marketLabel: "Home win",
        family: "1X2",
        bookOdds: 2.05,
        ovrScore: 77,
        reliabilityScore: 66,
        combinedScore: 143,
        rowId: "1x2-home",
      },
    ]);
    expect(row?.homeTeamName).toBe("Home");
    expect(row?.awayTeamName).toBe("Away");
    expect(row?.bookOdds).toBe(1.9);
    expect(row?.marketLabel).toBe("Market");
    expect(row?.family).toBeNull();
    expect(row?.ovrScore).toBe(80);
    expect(row?.reliabilityScore).toBe(70);
    expect(row?.matchSmId).not.toBe(9);
  });
});
