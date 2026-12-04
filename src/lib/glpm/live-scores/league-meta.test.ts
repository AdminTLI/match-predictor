import { describe, expect, it } from "vitest";
import { SM_LEAGUE } from "@/lib/sportmonks/constants";
import { GLPM_LEAGUE_META, leagueMetaFromPayload } from "./league-meta";

describe("leagueMetaFromPayload", () => {
  it("keeps known GLPM league names", () => {
    expect(leagueMetaFromPayload(8, { league: { name: "Other" } }).name).toBe("Premier League");
  });

  it("includes La Liga, Eerste Divisie, and Ekstraklasa metadata", () => {
    expect(GLPM_LEAGUE_META[SM_LEAGUE.LA_LIGA]?.name).toBe("La Liga");
    expect(GLPM_LEAGUE_META[SM_LEAGUE.EERSTE_DIVISIE]?.countryIso).toBe("nl");
    expect(GLPM_LEAGUE_META[SM_LEAGUE.EKSTRAKLASA]?.countryIso).toBe("pl");
  });

  it("falls back to payload.league for unknown competitions", () => {
    expect(leagueMetaFromPayload(2, { league: { name: "Champions League" } })).toEqual({
      name: "Champions League",
      countryName: "",
      countryIso: "",
    });
  });
});
