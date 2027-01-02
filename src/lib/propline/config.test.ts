import { describe, expect, it } from "vitest";
import { SM_LEAGUE } from "@/lib/sportmonks/constants";
import {
  PROPLINE_BOARD_MARKETS,
  PROPLINE_FILL_BOOKS,
  PROPLINE_SPORT_BY_LEAGUE_SM_ID,
  proplineSportForLeagueSmId,
} from "@/lib/propline/config";

describe("propline config leagues", () => {
  it("maps La Liga and Eerste Divisie, but not Ekstraklasa", () => {
    expect(proplineSportForLeagueSmId(SM_LEAGUE.LA_LIGA)).toBe("soccer_la_liga");
    expect(proplineSportForLeagueSmId(SM_LEAGUE.EERSTE_DIVISIE)).toBe(
      "soccer_netherlands_eerste_divisie"
    );
    expect(proplineSportForLeagueSmId(SM_LEAGUE.EKSTRAKLASA)).toBeNull();
    expect(Object.keys(PROPLINE_SPORT_BY_LEAGUE_SM_ID)).toHaveLength(7);
  });

  it("requests a curated fill-book set and VO markets", () => {
    expect(PROPLINE_FILL_BOOKS[0]).toBe("toto");
    expect(PROPLINE_FILL_BOOKS).toContain("pinnacle");
    expect(PROPLINE_FILL_BOOKS).toContain("hardrock");
    expect(PROPLINE_BOARD_MARKETS).toContain("total_shots");
    expect(PROPLINE_BOARD_MARKETS).not.toContain("team_shots");
  });
});
