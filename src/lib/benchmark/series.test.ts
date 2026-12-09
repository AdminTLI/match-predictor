import { describe, expect, it } from "vitest";
import { buildBenchmarkCompareSeries } from "@/lib/benchmark/series";

describe("buildBenchmarkCompareSeries", () => {
  it("builds cumulative ROI by day for both sides", () => {
    const series = buildBenchmarkCompareSeries(
      [
        {
          settled_at: "2026-06-10T18:00:00.000Z",
          hit: true,
          pnl: 1,
          stake: 1,
        },
        {
          settled_at: "2026-06-11T18:00:00.000Z",
          hit: false,
          pnl: -1,
          stake: 1,
        },
      ],
      [
        {
          settled_at: "2026-06-10T20:00:00.000Z",
          hit: false,
          pnl: -50,
          stake: 50,
        },
      ]
    );

    expect(series).toHaveLength(2);
    expect(series[0]!.date).toBe("2026-06-10");
    expect(series[0]!.platformCumRoi).toBeCloseTo(1);
    expect(series[0]!.youCumRoi).toBeCloseTo(-1);
    expect(series[1]!.platformCumRoi).toBeCloseTo(0);
    expect(series[1]!.youCumRoi).toBeCloseTo(-1);
  });
});
