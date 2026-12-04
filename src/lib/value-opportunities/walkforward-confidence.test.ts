import { describe, expect, it } from "vitest";
import {
  buildWalkForwardDayBuckets,
  extractBacktestEvalRows,
  layerFromPriorRows,
  lookupConfidenceAsOf,
  marketFamilyFromKey,
} from "@/lib/value-opportunities/walkforward-confidence";

describe("extractBacktestEvalRows", () => {
  it("includes match and league ids for OU and 1X2", () => {
    const rows = extractBacktestEvalRows([
      {
        match_sm_id: 1,
        league_sm_id: 8,
        market_id: "goals_over_under",
        market_key: "2.5",
        predicted: { overPct: 0.55, line: "2.5" },
        actual: { over: true },
        match_date: "2025-08-01",
      },
      {
        match_sm_id: 1,
        league_sm_id: 8,
        market_id: "win_probability",
        market_key: "",
        predicted: { home: 0.4, draw: 0.3, away: 0.3 },
        actual: { outcome: "home" },
        match_date: "2025-08-01",
      },
    ]);
    expect(rows.some((r) => r.marketKey === "goals_over_under:over_2.5" && r.hit)).toBe(
      true
    );
    expect(rows.filter((r) => r.marketKey.startsWith("win_probability:")).length).toBe(3);
    expect(rows.every((r) => r.matchSmId === 1 && r.leagueSmId === 8)).toBe(true);
  });
});

describe("buildWalkForwardDayBuckets", () => {
  it("builds expanding layers without same-day leakage", () => {
    const rows = extractBacktestEvalRows([
      {
        match_sm_id: 1,
        league_sm_id: 8,
        market_id: "btts",
        market_key: "",
        predicted: { yesPct: 0.55 },
        actual: { yes: true },
        match_date: "2025-08-01",
      },
      {
        match_sm_id: 2,
        league_sm_id: 8,
        market_id: "btts",
        market_key: "",
        predicted: { yesPct: 0.62 },
        actual: { yes: false },
        match_date: "2025-08-08",
      },
    ]);

    const buckets = buildWalkForwardDayBuckets(rows);
    expect(buckets).toHaveLength(2);
    expect(buckets[0]!.layer.trainN).toBe(0);
    expect(Object.keys(buckets[0]!.layer.markets)).toHaveLength(0);
    expect(buckets[1]!.layer.trainN).toBeGreaterThan(0);
    expect(buckets[1]!.layer.markets["btts:yes"]?.n).toBe(1);
  });
});

describe("lookupConfidenceAsOf / marketFamilyFromKey", () => {
  it("returns none on empty layer and maps family", () => {
    const layer = layerFromPriorRows([]);
    const lookup = lookupConfidenceAsOf("btts:yes", 0.6, layer);
    expect(lookup.tier).toBe("none");
    expect(lookup.n).toBe(0);
    expect(marketFamilyFromKey("goals_over_under:over_2.5")).toBe("goals_over_under");
  });
});
