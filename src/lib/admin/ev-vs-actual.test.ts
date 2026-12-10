import { describe, expect, it } from "vitest";
import {
  buildEvVsActualSeries,
  rowExpectedPnl,
} from "@/lib/admin/ev-vs-actual";

describe("rowExpectedPnl", () => {
  it("computes stake * (p * odds - 1)", () => {
    expect(
      rowExpectedPnl({ stake: 1, model_prob: 0.5, book_odds: 2.2 })
    ).toBeCloseTo(0.1, 6);
  });

  it("returns null for invalid inputs", () => {
    expect(
      rowExpectedPnl({ stake: 1, model_prob: null, book_odds: 2 })
    ).toBeNull();
    expect(
      rowExpectedPnl({ stake: 1, model_prob: 0.5, book_odds: 1 })
    ).toBeNull();
  });
});

describe("buildEvVsActualSeries", () => {
  it("accumulates expected and actual pnl by settle day", () => {
    const series = buildEvVsActualSeries([
      {
        settled_at: "2026-12-02T12:00:00.000Z",
        stake: 1,
        pnl: 1.2,
        model_prob: 0.5,
        book_odds: 2.2,
      },
      {
        settled_at: "2026-12-01T12:00:00.000Z",
        stake: 1,
        pnl: -1,
        model_prob: 0.6,
        book_odds: 2,
      },
    ]);

    expect(series).toHaveLength(2);
    expect(series[0]!.date).toBe("2026-12-01");
    expect(series[0]!.cumExpectedPnl).toBeCloseTo(0.2, 6);
    expect(series[0]!.cumActualPnl).toBe(-1);
    expect(series[1]!.date).toBe("2026-12-02");
    expect(series[1]!.cumExpectedPnl).toBeCloseTo(0.3, 6);
    expect(series[1]!.cumActualPnl).toBeCloseTo(0.2, 6);
    expect(series[1]!.n).toBe(2);
  });
});
