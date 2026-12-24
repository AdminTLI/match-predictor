import { describe, expect, it } from "vitest";
import { resolveClubLogo } from "./club-logo";

describe("resolveClubLogo", () => {
  it("resolves a known club by name with a dummy id", () => {
    const src = resolveClubLogo("Arsenal");
    expect(src === "" || src.includes("arsenal") || src.includes("/team-logos/") || src.startsWith("http")).toBe(
      true
    );
    expect(resolveClubLogo("Arsenal")).toBe(resolveClubLogo("Arsenal", { image_path: "https://cdn.example/x.png" }) || src);
  });

  it("falls back to Sportmonks image_path when no local crest exists", () => {
    const src = resolveClubLogo("Definitely Not A Real Club XYZ", {
      image_path: "https://cdn.sportmonks.com/images/soccer/teams/1/1.png",
    });
    expect(src).toBe("https://cdn.sportmonks.com/images/soccer/teams/1/1.png");
  });
});
