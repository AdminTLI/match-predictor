import { describe, expect, it } from "vitest";
import { redactPublicValueTeaser } from "./redact-teaser";

describe("redactPublicValueTeaser", () => {
  const [row] = redactPublicValueTeaser([
    {
      matchSmId: 9,
      homeTeamName: "Ajax",
      awayTeamName: "PSV",
      kickoffAt: "2026-12-26T15:00:00Z",
      marketLabel: "Over 2.5",
      family: "Goals O/U",
      bookOdds: 2.05,
      ovrScore: 77,
      reliabilityScore: 66,
      combinedScore: 143,
      rowId: "ou-over-2.5",
    },
  ]);

  it("shows teams, kickoff, and odds", () => {
    expect(row?.homeTeamName).toBe("Ajax");
    expect(row?.awayTeamName).toBe("PSV");
    expect(row?.kickoffAt).toBe("2026-12-26T15:00:00Z");
    expect(row?.bookOdds).toBe(2.05);
  });

  it("never exposes the market, selection, model scores, or ids", () => {
    expect(row?.family).toBeNull();
    expect(row?.marketLabel).toBe("Market selection");
    expect(row?.ovrScore).toBe(80);
    expect(row?.reliabilityScore).toBe(70);
    expect(row?.combinedScore).toBe(150);
    expect(row?.matchSmId).toBe(1);
    expect(row?.rowId).toBe("placeholder-1");
  });
});
