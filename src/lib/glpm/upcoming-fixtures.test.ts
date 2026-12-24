import { describe, expect, it } from "vitest";
import { formatMatchDateLabel, sortUpcomingFixtures } from "./upcoming-fixtures";

describe("sortUpcomingFixtures", () => {
  it("orders by kickoff, then match date", () => {
    const sorted = sortUpcomingFixtures([
      { id: 2, kickoffAt: "2026-12-28T15:00:00Z", matchDate: "2026-12-28" },
      { id: 1, kickoffAt: null, matchDate: "2026-12-26" },
      { id: 3, kickoffAt: "2026-12-27T12:00:00Z", matchDate: "2026-12-27" },
    ]);
    expect(sorted.map((row) => row.id)).toEqual([1, 3, 2]);
  });
});

describe("formatMatchDateLabel", () => {
  it("shows a date even when kickoff is missing", () => {
    const label = formatMatchDateLabel("2026-12-26", null);
    expect(label).not.toBe("-");
    expect(label.toLowerCase()).toMatch(/dec|26/);
  });
});
