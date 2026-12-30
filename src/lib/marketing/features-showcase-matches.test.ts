import { describe, expect, it } from "vitest";
import { FEATURES_SHOWCASE_MATCHES } from "@/lib/marketing/features-showcase-matches";

describe("FEATURES_SHOWCASE_MATCHES", () => {
  it("keeps the showcase fixtures and clubs fixed", () => {
    expect(
      FEATURES_SHOWCASE_MATCHES.map((item) => ({
        leagueName: item.leagueName,
        homeName: item.match.homeName,
        awayName: item.match.awayName,
        homeTeamSmId: item.match.homeTeamSmId,
        awayTeamSmId: item.match.awayTeamSmId,
      }))
    ).toEqual([
      {
        leagueName: "Eerste Divisie",
        homeName: "NAC Breda",
        awayName: "Heracles",
        homeTeamSmId: 637,
        awayTeamSmId: 1403,
      },
      {
        leagueName: "Premier League",
        homeName: "Manchester City",
        awayName: "Arsenal",
        homeTeamSmId: 9,
        awayTeamSmId: 19,
      },
      {
        leagueName: "La Liga",
        homeName: "Real Madrid",
        awayName: "FC Barcelona",
        homeTeamSmId: 3468,
        awayTeamSmId: 83,
      },
      {
        leagueName: "Eredivisie",
        homeName: "Ajax",
        awayName: "PSV",
        homeTeamSmId: 629,
        awayTeamSmId: 682,
      },
    ]);
  });
});
