import { describe, expect, it } from "vitest";
import { buildPortfolioSummary } from "@/lib/portfolio/summary";
import type { PortfolioPositionRow } from "@/lib/portfolio/db";

function row(
  partial: Partial<PortfolioPositionRow> & Pick<PortfolioPositionRow, "id" | "status">
): PortfolioPositionRow {
  return {
    user_id: "user-a",
    match_sm_id: 1,
    league_sm_id: 501,
    home_team_name: "Home",
    away_team_name: "Away",
    kickoff_at: null,
    row_id: "ou-over-1.5",
    market_label: "Over 1.5",
    family: "Goals O/U",
    market_key: "goals_over_under:over_1.5",
    bookmaker_key: "toto",
    book_odds: 1.5,
    stake: 100,
    model_prob: null,
    fair_odds: null,
    home_score: null,
    away_score: null,
    hit: null,
    pnl: null,
    settled_at: null,
    archived_at: null,
    anonymized_at: null,
    source: "glpm",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...partial,
  };
}

describe("buildPortfolioSummary", () => {
  it("aggregates owner rows only and computes hit rate / ROI", () => {
    const summary = buildPortfolioSummary([
      row({ id: "1", status: "open", stake: 50 }),
      row({
        id: "2",
        status: "settled",
        stake: 100,
        hit: true,
        pnl: 50,
        book_odds: 1.5,
      }),
      row({
        id: "3",
        status: "settled",
        stake: 100,
        hit: false,
        pnl: -100,
        book_odds: 2,
        family: "BTTS",
        bookmaker_key: "unibet",
        league_sm_id: 502,
      }),
      row({ id: "4", status: "archived", stake: 10 }),
    ]);

    expect(summary.counts.open).toBe(1);
    expect(summary.counts.settled).toBe(2);
    expect(summary.counts.archived).toBe(1);
    expect(summary.openStake).toBe(50);
    expect(summary.settledPnl).toBe(-50);
    expect(summary.hitRate).toBeCloseTo(0.5);
    expect(summary.byFamily.some((b) => b.key === "BTTS")).toBe(true);
    expect(summary.byBookmaker.some((b) => b.key === "unibet")).toBe(true);
    expect(summary.byBookmaker.find((b) => b.key === "unibet")?.label).toBe(
      "Unibet"
    );
    expect(summary.byLeague.every((b) => !/^\d+$/.test(b.label))).toBe(true);
  });
});
