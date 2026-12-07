import { describe, expect, it } from "vitest";
import { ingestLatestPriceRows, type LatestTotoPrice } from "@/lib/propline/snapshots";

describe("ingestLatestPriceRows", () => {
  it("ignores older-wave selections dropped from the latest warm", () => {
    const byMatchBook = new Map<
      number,
      Map<string, Record<string, LatestTotoPrice>>
    >();

    ingestLatestPriceRows(byMatchBook, [
      {
        match_sm_id: 1,
        selection: "ou-over-2.5",
        decimal_odds: 1.34,
        captured_at: "2026-12-07T12:20:43.028Z",
        home_team: "Jong PSV",
        away_team: "De Graafschap",
        commence_time: null,
        league_sm_id: 74,
        odds_event_id: "x",
        book: "pinnacle",
      },
      {
        match_sm_id: 1,
        selection: "ou-over-1.5",
        decimal_odds: 1.51,
        captured_at: "2026-12-07T12:19:49.161Z",
        home_team: "Jong PSV",
        away_team: "De Graafschap",
        commence_time: null,
        league_sm_id: 74,
        odds_event_id: "x",
        book: "pinnacle",
      },
      {
        match_sm_id: 1,
        selection: "ou-over-2.5",
        decimal_odds: 1.3,
        captured_at: "2026-12-07T12:19:49.161Z",
        home_team: "Jong PSV",
        away_team: "De Graafschap",
        commence_time: null,
        league_sm_id: 74,
        odds_event_id: "x",
        book: "pinnacle",
      },
    ]);

    const pinnacle = byMatchBook.get(1)?.get("pinnacle") ?? {};
    expect(pinnacle["ou-over-2.5"]?.decimal_odds).toBe(1.34);
    expect(pinnacle["ou-over-1.5"]).toBeUndefined();
  });
});
