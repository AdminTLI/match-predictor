import { describe, expect, it } from "vitest";
import { SM_LEAGUE } from "@/lib/sportmonks/constants";
import {
  EKSTRAKLASA_UPLOAD_SPORT_KEY,
  isUploadBackedOddsLeague,
  mergeLatestByCapturedAt,
  snapshotsFromUploadedOdds,
  UPLOAD_ODDS_BOOK,
  UPLOAD_ODDS_SOURCE,
} from "@/lib/value-opportunities/upload-odds-snapshots";

describe("upload-odds-snapshots", () => {
  it("marks only Ekstraklasa as upload-backed", () => {
    expect(isUploadBackedOddsLeague(SM_LEAGUE.EKSTRAKLASA)).toBe(true);
    expect(isUploadBackedOddsLeague(SM_LEAGUE.LA_LIGA)).toBe(false);
    expect(isUploadBackedOddsLeague(null)).toBe(false);
  });

  it("maps parsed VO rows into snapshot inserts", () => {
    const rows = snapshotsFromUploadedOdds({
      matchSmId: 12345,
      leagueSmId: SM_LEAGUE.EKSTRAKLASA,
      homeTeam: "Legia Warszawa",
      awayTeam: "Lech Poznań",
      kickoffIso: "2026-12-05T19:00:00Z",
      capturedAt: "2026-12-04T12:00:00.000Z",
      odds: [
        { rowId: "1x2-home", price: 2.1 },
        { rowId: "ou-over-2.5", price: 1.85 },
        { rowId: "bad", price: 0.9 },
      ],
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      match_sm_id: 12345,
      league_sm_id: SM_LEAGUE.EKSTRAKLASA,
      sport_key: EKSTRAKLASA_UPLOAD_SPORT_KEY,
      odds_event_id: "12345",
      book: UPLOAD_ODDS_BOOK,
      source: UPLOAD_ODDS_SOURCE,
      selection: "1x2-home",
      market_key: "1x2",
      decimal_odds: 2.1,
    });
    expect(rows[1]?.selection).toBe("ou-over-2.5");
    expect(rows[1]?.line).toBe(2.5);
  });

  it("prefers newer captured_at when merging prices", () => {
    const older = {
      "1x2-home": {
        selection: "1x2-home",
        decimal_odds: 2.0,
        captured_at: "2026-12-01T10:00:00.000Z",
        book: "toto",
      },
    };
    const newer = {
      "1x2-home": {
        selection: "1x2-home",
        decimal_odds: 2.25,
        captured_at: "2026-12-04T10:00:00.000Z",
        book: UPLOAD_ODDS_BOOK,
      },
      "btts-yes": {
        selection: "btts-yes",
        decimal_odds: 1.9,
        captured_at: "2026-12-04T10:00:00.000Z",
        book: UPLOAD_ODDS_BOOK,
      },
    };

    const merged = mergeLatestByCapturedAt(older, newer);
    expect(merged["1x2-home"]?.decimal_odds).toBe(2.25);
    expect(merged["1x2-home"]?.book).toBe(UPLOAD_ODDS_BOOK);
    expect(merged["btts-yes"]?.decimal_odds).toBe(1.9);

    const keepOlder = mergeLatestByCapturedAt(newer, older);
    expect(keepOlder["1x2-home"]?.decimal_odds).toBe(2.25);
  });
});
