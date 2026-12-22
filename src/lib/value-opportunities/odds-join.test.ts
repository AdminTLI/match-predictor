import { describe, expect, it } from "vitest";
import {
  buildPreMatchOddsIndex,
  isPreferredBookForSelection,
  oddsAgreeWithModel,
  type OddsSnapshotRow,
  type MatchJoinTarget,
} from "@/lib/value-opportunities/odds-join";

const match: MatchJoinTarget = {
  sm_id: 1,
  home_name: "Ajax",
  away_name: "PSV",
  match_date: "2026-10-04",
  kickoff_at: "2026-10-04T12:00:00Z",
  season_id: 27958,
  league_sm_id: 72,
};

function snap(partial: Partial<OddsSnapshotRow>): OddsSnapshotRow {
  return {
    match_sm_id: 1,
    selection: "1x2-home",
    decimal_odds: 2.1,
    captured_at: "2026-10-03T12:00:00Z",
    home_team: "Ajax",
    away_team: "PSV",
    commence_time: "2026-10-04T12:00:00Z",
    league_sm_id: 72,
    book: "toto",
    source: "toto",
    ...partial,
  };
}

describe("odds join OddsPortal fallback", () => {
  it("treats OddsPortal books as preferred fillers", () => {
    expect(isPreferredBookForSelection("1x2-home", "oddsportal_eu_median", "oddsportal")).toBe(
      true
    );
    expect(isPreferredBookForSelection("1x2-home", "pinnacle")).toBe(false);
  });

  it("prefers Toto over OddsPortal when both exist", () => {
    const { index } = buildPreMatchOddsIndex(
      [
        snap({ book: "oddsportal_eu_median", source: "oddsportal", decimal_odds: 1.9 }),
        snap({ book: "toto", source: "toto", decimal_odds: 2.05 }),
      ],
      [match]
    );
    expect(index.get("1|win_probability:home")).toBe(2.05);
  });

  it("rejects inverted longshot prices on heavy favorites", () => {
    expect(oddsAgreeWithModel(0.98, 18)).toBe(false);
    expect(oddsAgreeWithModel(0.75, 1.45)).toBe(true);
    expect(oddsAgreeWithModel(0.683, 5.25, "asian_handicap:home_1.5")).toBe(false);
    expect(oddsAgreeWithModel(0.72, 1.55, "european_handicap:+1_home")).toBe(true);
  });

  it("uses OddsPortal when Toto is missing", () => {
    const { index, coverage } = buildPreMatchOddsIndex(
      [snap({ book: "oddsportal_eu_median", source: "oddsportal", decimal_odds: 1.95 })],
      [match]
    );
    expect(index.get("1|win_probability:home")).toBe(1.95);
    expect(coverage.matchesWithOdds).toBe(1);
  });
});
