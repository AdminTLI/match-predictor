import { describe, expect, it } from "vitest";
import { featuresForTest } from "@/lib/billing/entitlements-pure";
import type { ValueBoardPayload, ValueBoardRow } from "./board-load";
import { redactValueBoardPayload } from "./redact-board";

function sampleRow(): ValueBoardRow {
  return {
    matchSmId: 1,
    leagueSmId: 8,
    leagueName: "Premier League",
    homeTeamSmId: 10,
    awayTeamSmId: 20,
    homeTeam: "Home FC",
    awayTeam: "Away FC",
    kickoffAt: "2026-12-26T15:00:00Z",
    rowId: "1x2-home",
    market: "Home win",
    family: "1X2",
    modelProb: 0.61,
    fairOdds: 1.64,
    bookOdds: 1.8,
    marketProb: 0.55,
    priorBookOdds: 1.85,
    oddsDelta: -0.05,
    oddsHistory: [],
    modelEdgePct: 10.9,
    histEdgePct: 3.2,
    ovrScore: 72,
    reliabilityScore: 64,
    confidence: null,
    kelly: null,
    action: null,
    oddsCapturedAt: "2026-12-23T10:00:00Z",
  };
}

function payload(row: ValueBoardRow): ValueBoardPayload {
  return {
    generatedAt: "2026-12-23T10:00:00Z",
    oddsUpdatedAt: "2026-12-23T10:00:00Z",
    windowHours: 168,
    matchCount: 1,
    rowCount: 1,
    rows: [row],
  };
}

describe("redactValueBoardPayload", () => {
  it("locks the Value board for Pulse and Edge", () => {
    for (const tier of ["pulse", "edge"] as const) {
      const out = redactValueBoardPayload(payload(sampleRow()), featuresForTest(tier));
      expect(out.rows[0]?.homeTeam).toBe("Home FC");
      expect(out.rows[0]?.market).toBe("Market");
      expect(out.rows[0]?.modelEdgePct).toBe(4.2);
      expect(out.rows[0]?.fairOdds).toBe(1.92);
      expect(out.rows[0]?.ovrScore).toBe(61);
      expect(out.rows[0]?.kelly).toBeNull();
    }
  });

  it("returns the full row for Oracle", () => {
    const out = redactValueBoardPayload(payload(sampleRow()), featuresForTest("oracle"));
    expect(out.rows[0]?.modelEdgePct).toBe(10.9);
    expect(out.rows[0]?.ovrScore).toBe(72);
    expect(out.rows[0]?.reliabilityScore).toBe(64);
  });
});
