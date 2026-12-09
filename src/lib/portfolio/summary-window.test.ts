import { describe, expect, it } from "vitest";
import type { PortfolioPositionRow } from "@/lib/portfolio/db";
import {
  buildPortfolioSummary,
  filterPortfolioRowsForSettledWindow,
} from "@/lib/portfolio/summary";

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

describe("filterPortfolioRowsForSettledWindow", () => {
  it("keeps opens and only settled rows inside the window", () => {
    const filtered = filterPortfolioRowsForSettledWindow(
      [
        row({ id: "open", status: "open" }),
        row({
          id: "in",
          status: "settled",
          settled_at: "2026-06-10T00:00:00.000Z",
          hit: true,
          pnl: 50,
        }),
        row({
          id: "out",
          status: "settled",
          settled_at: "2026-05-01T00:00:00.000Z",
          hit: false,
          pnl: -100,
        }),
      ],
      {
        settledFromIso: "2026-06-01T00:00:00.000Z",
        settledToIso: "2026-06-15T00:00:00.000Z",
      }
    );

    expect(filtered.map((r) => r.id)).toEqual(["open", "in"]);
    const summary = buildPortfolioSummary(filtered);
    expect(summary.counts.open).toBe(1);
    expect(summary.counts.settled).toBe(1);
    expect(summary.hitRate).toBe(1);
  });

  it("never mixes another owner's user_id into aggregation inputs", () => {
    // Compare / summary routes must pass only owner-scoped rows. This guards
    // the pure filter/summary path: mixed user_ids in one call would be a
    // caller bug - aggregation itself does not re-scope by user.
    const ownerOnly = [
      row({ id: "a", status: "settled", user_id: "owner-a", hit: true, pnl: 10, settled_at: "2026-06-10T00:00:00.000Z" }),
    ];
    const leaked = [
      ...ownerOnly,
      row({
        id: "b",
        status: "settled",
        user_id: "owner-b",
        hit: false,
        pnl: -100,
        settled_at: "2026-06-10T00:00:00.000Z",
      }),
    ];

    const ownerSummary = buildPortfolioSummary(ownerOnly);
    const leakedSummary = buildPortfolioSummary(leaked);
    expect(ownerSummary.counts.settled).toBe(1);
    expect(leakedSummary.counts.settled).toBe(2);
    // Documents that API layer must filter by session user_id before this call.
    expect(leakedSummary.hitRate).not.toBe(ownerSummary.hitRate);
  });
});
