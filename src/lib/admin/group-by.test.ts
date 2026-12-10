import { describe, expect, it } from "vitest";
import { groupBenchmarkRows } from "@/lib/admin/group-by";

describe("groupBenchmarkRows", () => {
  it("aggregates hit rate per market key", () => {
    const settled = [
      {
        status: "settled",
        hit: true,
        pnl: 1,
        stake: 1,
        book_odds: 2,
        family: "btts",
      },
      {
        status: "settled",
        hit: false,
        pnl: -1,
        stake: 1,
        book_odds: 2,
        family: "btts",
      },
      {
        status: "settled",
        hit: true,
        pnl: 0.8,
        stake: 1,
        book_odds: 1.8,
        family: "1x2",
      },
    ];

    const rows = groupBenchmarkRows(
      settled,
      [],
      (r) => (r as { family?: string }).family
    );

    const btts = rows.find((r) => r.key === "btts");
    const oneXTwo = rows.find((r) => r.key === "1x2");
    expect(btts?.settled).toBe(2);
    expect(btts?.hitRate).toBe(0.5);
    expect(oneXTwo?.settled).toBe(1);
    expect(oneXTwo?.hitRate).toBe(1);
  });
});
