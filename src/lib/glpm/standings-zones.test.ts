import { describe, expect, it } from "vitest";
import { SM_LEAGUE } from "@/lib/sportmonks/constants";
import {
  isRelegationRank,
  standingZoneForRank,
  standingZoneLabel,
  standingZonesForLeague,
} from "@/lib/glpm/standings-zones";

describe("standings-zones", () => {
  it("resolves zones by competition id or league name", () => {
    const byId = standingZonesForLeague({
      competitionId: SM_LEAGUE.EREDIVISIE,
    });
    expect(byId.relegationPlaces).toBe(2);
    expect(byId.championsLeague).toEqual({ from: 1, to: 2 });

    const byName = standingZonesForLeague({ leagueName: "Premier League" });
    expect(byName.relegationPlaces).toBe(3);
    expect(byName.championsLeague).toEqual({ from: 1, to: 4 });
  });

  it("maps Premier League ranks to Google-style zones", () => {
    const zones = standingZonesForLeague({
      competitionId: SM_LEAGUE.PREMIER_LEAGUE,
    });
    expect(standingZoneForRank(1, 20, zones)).toBe("champions_league");
    expect(standingZoneForRank(4, 20, zones)).toBe("champions_league");
    expect(standingZoneForRank(5, 20, zones)).toBe("europa_league");
    expect(standingZoneForRank(6, 20, zones)).toBe("conference_league");
    expect(standingZoneForRank(7, 20, zones)).toBeNull();
    expect(standingZoneForRank(17, 20, zones)).toBeNull();
    expect(standingZoneForRank(18, 20, zones)).toBe("relegation");
    expect(standingZoneForRank(20, 20, zones)).toBe("relegation");
  });

  it("flags only the bottom automatic relegation ranks", () => {
    expect(isRelegationRank(16, 18, 2)).toBe(false);
    expect(isRelegationRank(17, 18, 2)).toBe(true);
    expect(isRelegationRank(18, 18, 2)).toBe(true);
    expect(isRelegationRank(17, 20, 3)).toBe(false);
    expect(isRelegationRank(18, 20, 3)).toBe(true);
  });

  it("covers La Liga, Ekstraklasa, and Eerste Divisie zones", () => {
    const laLiga = standingZonesForLeague({ competitionId: SM_LEAGUE.LA_LIGA });
    expect(laLiga.championsLeague).toEqual({ from: 1, to: 4 });
    expect(laLiga.relegationPlaces).toBe(3);

    const ekstra = standingZonesForLeague({ leagueName: "Ekstraklasa" });
    expect(ekstra.championsLeague).toEqual({ from: 1, to: 1 });
    expect(ekstra.europaLeague).toEqual({ from: 2, to: 2 });

    const eerste = standingZonesForLeague({
      competitionId: SM_LEAGUE.EERSTE_DIVISIE,
    });
    expect(eerste.championsLeague).toBeNull();
    expect(eerste.promotion).toEqual({ from: 1, to: 1 });
    expect(eerste.promotionPlayoff).toEqual({ from: 2, to: 8 });
    expect(eerste.relegationPlaces).toBe(0);
  });

  it("highlights Championship promotion to Premier League", () => {
    const zones = standingZonesForLeague({ leagueName: "Championship" });
    expect(zones.promotion).toEqual({ from: 1, to: 2 });
    expect(zones.promotionPlayoff).toEqual({ from: 3, to: 6 });
    expect(standingZoneForRank(1, 24, zones)).toBe("promotion");
    expect(standingZoneForRank(2, 24, zones)).toBe("promotion");
    expect(standingZoneForRank(3, 24, zones)).toBe("promotion_playoff");
    expect(standingZoneForRank(6, 24, zones)).toBe("promotion_playoff");
    expect(standingZoneForRank(7, 24, zones)).toBeNull();
    expect(standingZoneForRank(22, 24, zones)).toBe("relegation");
  });

  it("highlights Eerste Divisie promotion to Eredivisie", () => {
    const zones = standingZonesForLeague({ leagueName: "Eerste Divisie" });
    expect(standingZoneForRank(1, 20, zones)).toBe("promotion");
    expect(standingZoneForRank(2, 20, zones)).toBe("promotion_playoff");
    expect(standingZoneForRank(8, 20, zones)).toBe("promotion_playoff");
    expect(standingZoneForRank(9, 20, zones)).toBeNull();
    expect(standingZoneLabel("promotion", "Championship")).toBe(
      "Promotion to Premier League"
    );
    expect(standingZoneLabel("promotion", "Eerste Divisie")).toBe(
      "Promotion to Eredivisie"
    );
  });
});
