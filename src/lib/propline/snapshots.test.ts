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

  it("backfills AH/EH from an older wave when the latest warm omitted them", () => {
    const byMatchBook = new Map<
      number,
      Map<string, Record<string, LatestTotoPrice>>
    >();
    const base = {
      match_sm_id: 1,
      decimal_odds: 1.91,
      home_team: "Ajax",
      away_team: "PSV",
      commence_time: null,
      league_sm_id: 72,
      odds_event_id: "x",
      book: "pinnacle",
    };

    ingestLatestPriceRows(byMatchBook, [
      {
        ...base,
        selection: "ah-home--0.5",
        decimal_odds: 1.88,
        captured_at: "2026-12-13T20:00:00.000Z",
      },
      {
        ...base,
        selection: "1x2-home",
        decimal_odds: 1.7,
        captured_at: "2026-12-13T20:00:00.000Z",
      },
      {
        ...base,
        selection: "eh--1-h",
        decimal_odds: 3.11,
        captured_at: "2026-12-12T20:00:00.000Z",
      },
      {
        ...base,
        selection: "ah-home--0.5",
        decimal_odds: 1.95,
        captured_at: "2026-12-12T20:00:00.000Z",
      },
      {
        ...base,
        selection: "ou-over-1.5",
        decimal_odds: 1.51,
        captured_at: "2026-12-12T20:00:00.000Z",
      },
    ]);

    const pinnacle = byMatchBook.get(1)?.get("pinnacle") ?? {};
    expect(pinnacle["ah-home--0.5"]?.decimal_odds).toBe(1.88);
    expect(pinnacle["eh--1-h"]?.decimal_odds).toBe(3.11);
    expect(pinnacle["ou-over-1.5"]).toBeUndefined();
  });
});
