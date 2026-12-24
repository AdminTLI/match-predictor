import { describe, expect, it } from "vitest";
import {
  assignClubSlugs,
  clubTeamPageHref,
  isNumericTeamSlug,
  resolveClubSlug,
  teamNameSlug,
} from "./team-slug";

const teams = [
  { smId: 19, name: "Arsenal", officialName: "Arsenal FC" },
  { smId: 9, name: "Manchester City", officialName: "Manchester City FC" },
  { smId: 503, name: "Bayern München", officialName: "FC Bayern München" },
];

describe("teamNameSlug", () => {
  it("lowercases, strips accents, and hyphenates", () => {
    expect(teamNameSlug("Arsenal")).toBe("arsenal");
    expect(teamNameSlug("Manchester City")).toBe("manchester-city");
    expect(teamNameSlug("Bayern München")).toBe("bayern-munchen");
  });
});

describe("assignClubSlugs", () => {
  it("keeps unique clubs name-only", () => {
    const slugs = assignClubSlugs(teams);
    expect(slugs.get(19)).toBe("arsenal");
    expect(slugs.get(9)).toBe("manchester-city");
  });

  it("disambiguates only colliding clubs", () => {
    const slugs = assignClubSlugs([
      { smId: 1, name: "United", officialName: "Alpha United" },
      { smId: 2, name: "United", officialName: "Beta United" },
      { smId: 19, name: "Arsenal" },
    ]);
    expect(slugs.get(19)).toBe("arsenal");
    expect(slugs.get(1)).not.toBe(slugs.get(2));
    expect(slugs.get(1)?.startsWith("united-")).toBe(true);
  });
});

describe("resolveClubSlug", () => {
  it("resolves name slugs and official aliases", () => {
    expect(resolveClubSlug("arsenal", teams)?.smId).toBe(19);
    expect(resolveClubSlug("ARSENAL", teams)?.slug).toBe("arsenal");
  });

  it("flags numeric ids for redirect", () => {
    expect(isNumericTeamSlug("19")).toBe(true);
    const resolved = resolveClubSlug("19", teams);
    expect(resolved).toMatchObject({
      smId: 19,
      slug: "arsenal",
      numericRedirect: true,
    });
  });

  it("returns null for unknown slugs", () => {
    expect(resolveClubSlug("not-a-club", teams)).toBeNull();
  });
});

describe("clubTeamPageHref", () => {
  it("keeps season as query state", () => {
    expect(clubTeamPageHref("arsenal", 28083, 8)).toBe(
      "/teams/arsenal?seasonId=28083&competitionId=8"
    );
  });
});
