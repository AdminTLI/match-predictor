import { describe, expect, it } from "vitest";
import { buildBenchmarkAggregate } from "@/lib/benchmark/aggregate";

describe("buildBenchmarkAggregate", () => {
  it("computes hit rate and ROI on settled rows", () => {
    const agg = buildBenchmarkAggregate(
      [
        { status: "settled", hit: true, pnl: 0.8, stake: 1, book_odds: 1.8 },
        { status: "settled", hit: false, pnl: -1, stake: 1, book_odds: 2.2 },
        { status: "void", hit: null, pnl: 0, stake: 1, book_odds: 3 },
      ],
      3
    );

    expect(agg.settled).toBe(2);
    expect(agg.hits).toBe(1);
    expect(agg.hitRate).toBeCloseTo(0.5);
    expect(agg.settledStake).toBe(2);
    expect(agg.settledPnl).toBeCloseTo(-0.2);
    expect(agg.roi).toBeCloseTo(-0.1);
    expect(agg.openCount).toBe(3);
    expect(agg.avgOdds).toBeCloseTo(2.0);
  });

  it("averages odds across open + settled when oddsRows provided", () => {
    const settled = [
      { status: "settled" as const, hit: true, pnl: 1, stake: 1, book_odds: 2 },
    ];
    const agg = buildBenchmarkAggregate(settled, 1, [
      ...settled,
      { book_odds: 3 },
    ]);
    expect(agg.avgOdds).toBeCloseTo(2.5);
  });

  it("returns null rates when nothing settled", () => {
    const agg = buildBenchmarkAggregate([], 2);
    expect(agg.settled).toBe(0);
    expect(agg.hitRate).toBeNull();
    expect(agg.roi).toBeNull();
    expect(agg.avgOdds).toBeNull();
    expect(agg.openCount).toBe(2);
  });
});
