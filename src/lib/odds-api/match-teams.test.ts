import { describe, expect, it } from "vitest";
import {
  findMatchingEvent,
  normalizeTeamName,
  oddsCommenceAlignsWithKickoff,
} from "@/lib/odds-api/match-teams";

describe("normalizeTeamName aliases", () => {
  it("maps bare Vallecano onto Rayo", () => {
    expect(normalizeTeamName("Rayo Vallecano")).toBe("rayo");
    expect(normalizeTeamName("Vallecano")).toBe("rayo");
  });
});

describe("findMatchingEvent kickoff guard", () => {
  const events = [
    {
      home_team: "FC Twente",
      away_team: "Sparta Rotterdam",
      commence_time: "2026-12-12T15:00:00Z",
    },
  ];

  it("matches when kickoff is the same day", () => {
    const hit = findMatchingEvent(
      events,
      "FC Twente",
      "Sparta Rotterdam",
      "2026-12-12T00:00:00Z"
    );
    expect(hit?.event.commence_time).toBe("2026-12-12T15:00:00Z");
  });

  it("rejects postponed kickoffs far from book commence", () => {
    const hit = findMatchingEvent(
      events,
      "FC Twente",
      "Sparta Rotterdam",
      "2027-02-06T00:00:00Z"
    );
    expect(hit).toBeNull();
  });
});

describe("oddsCommenceAlignsWithKickoff", () => {
  it("allows same-day TBD midnight vs afternoon commence", () => {
    expect(
      oddsCommenceAlignsWithKickoff(
        "2026-12-12T00:00:00Z",
        "2026-12-12T15:00:00Z"
      )
    ).toBe(true);
  });

  it("rejects multi-week commence drift after postponement", () => {
    expect(
      oddsCommenceAlignsWithKickoff(
        "2027-02-06T00:00:00Z",
        "2026-12-12T15:00:00Z"
      )
    ).toBe(false);
  });
});
