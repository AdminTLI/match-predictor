import { beforeEach, describe, expect, it, vi } from "vitest";

const { eq, from } = vi.hoisted(() => ({ eq: vi.fn(), from: vi.fn() }));

vi.mock("@/lib/portfolio/db", () => ({
  portfolioServiceClient: () => ({ from }),
}));
vi.mock("@/lib/benchmark/top-value-picks", () => ({
  loadTopValuePicksCached: async () => [{ rowId: "pick" }],
}));
vi.mock("@/lib/billing/entitlements", () => ({
  getUserEntitlements: async () => ({
    features: { allowHomeOraclePicks: false },
  }),
}));

import { loadPortfolioPerformance } from "@/lib/portfolio/performance";

const rows = [
  { status: "settled", hit: true, pnl: 10, stake: 10, book_odds: 2, settled_at: "2026-12-28T20:00:00.000Z" },
  { status: "settled", hit: false, pnl: -10, stake: 10, book_odds: 3, settled_at: "2026-12-29T20:00:00.000Z" },
  // Outside the 1w window.
  { status: "settled", hit: true, pnl: 50, stake: 10, book_odds: 6, settled_at: "2026-11-01T20:00:00.000Z" },
  { status: "open", hit: null, pnl: null, stake: 10, book_odds: 4, settled_at: null },
];

describe("loadPortfolioPerformance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const query = {
      select: () => query,
      eq: eq.mockImplementation(() => query),
      is: () => query,
      in: async () => ({ data: rows, error: null }),
    };
    from.mockReturnValue(query);
  });

  const load = () =>
    loadPortfolioPerformance({
      userId: "user-1",
      window: "1w",
      now: new Date("2026-12-30T12:00:00.000Z"),
    });

  it("reports only the user's own bets in the window", async () => {
    const result = await load();
    expect(from.mock.calls).toEqual([["user_portfolio_positions"]]);
    expect(eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(result.you).toMatchObject({
      settled: 2,
      hitRate: 0.5,
      roi: 0,
      openCount: 1,
      avgOdds: 3,
    });
    expect(result.series).toEqual([
      { date: "2026-12-28", cumRoi: 1 },
      { date: "2026-12-29", cumRoi: 0 },
    ]);
  });

  it("never returns platform performance or locked value picks", async () => {
    const result = await load();
    expect(Object.keys(result).sort()).toEqual(
      ["from", "series", "to", "topValuePicks", "valueUnlocked", "window", "you"]
    );
    expect(result.topValuePicks).toEqual([]);
  });
});
