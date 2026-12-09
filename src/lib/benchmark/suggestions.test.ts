import { describe, expect, it } from "vitest";
import { buildBenchmarkSuggestions } from "@/lib/benchmark/suggestions";

const emptyAgg = {
  settled: 0,
  hits: 0,
  hitRate: null,
  settledStake: 0,
  settledPnl: 0,
  roi: null,
  openCount: 0,
  avgOdds: null,
};

describe("buildBenchmarkSuggestions", () => {
  it("never mentions OVR or Reliability thresholds", () => {
    const tips = buildBenchmarkSuggestions({
      platform: {
        ...emptyAgg,
        settled: 20,
        hits: 12,
        hitRate: 0.6,
        settledStake: 20,
        settledPnl: 4,
        roi: 0.2,
        avgOdds: 1.9,
        openCount: 5,
      },
      you: {
        ...emptyAgg,
        settled: 12,
        hits: 4,
        hitRate: 0.33,
        settledStake: 120,
        settledPnl: -20,
        roi: -0.17,
        avgOdds: 2.8,
        openCount: 3,
      },
      byFamily: [
        {
          key: "BTTS",
          label: "BTTS",
          count: 8,
          pnl: -40,
          hitRate: 0.2,
        },
      ],
    });

    const blob = tips.map((t) => `${t.title} ${t.detail}`).join(" ");
    expect(blob).not.toMatch(/OVR/i);
    expect(blob).not.toMatch(/Reliability/i);
    expect(blob).not.toMatch(/≥\s*70|>=\s*70|>\s*70/);
    expect(blob).not.toMatch(/≥\s*60|>=\s*60/);
    expect(tips.length).toBeGreaterThan(0);
  });
});
