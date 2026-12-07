import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { NATIONS_LEAGUE_2026_TEAMS } from "@/lib/data/nations-league-2026-teams";
import { TEAM_LOGO_ID_TO_NAME } from "@/lib/data/team-logo-manifest";
import {
  isSquareNationalFlag,
  resolveLogoIdForTeam,
  resolveNationalFlagUrl,
  resolveTeamLogo,
} from "@/lib/data/team-logos";

describe("team-logos", () => {
  it("resolves promoted 26/27 clubs via EXTRA aliases to local SportMonks PNGs", () => {
    const cases = [
      { name: "Cardiff City", id: 9000069 },
      { name: "Bolton Wanderers", id: 9000016 },
      { name: "SC Cambuur", id: 9001435 },
      { name: "Willem II", id: 9000669 },
      { name: "ADO Den Haag", id: 9001128 },
      { name: "Lincoln City", id: 9000305 },
      { name: "FC Dordrecht", id: 9000822 },
      { name: "Vitesse", id: 9000094 },
      { name: "Jong AZ", id: 9003115 },
      { name: "Śląsk Wrocław", id: 9003962 },
      { name: "Wisła Płock", id: 9002778 },
      { name: "Wisła Kraków", id: 9000331 },
      { name: "Wieczysta Kraków", id: 9253056 },
      { name: "Raków Częstochowa", id: 9003270 },
      { name: "Wolverhampton Wanderers", id: 9000029 },
      { name: "Atlético de Madrid", id: 9007980 },
      { name: "Jong Ajax", id: 9002783 },
    ] as const;
    for (const c of cases) {
      const logo = resolveTeamLogo({ id: 1, name: c.name });
      expect(logo).toBe(`/team-logos/${c.id}.png`);
      const file = path.join(process.cwd(), "public", logo.replace(/^\//, ""));
      expect(fs.existsSync(file)).toBe(true);
    }
  });

  it("resolves Brighton with SportMonks id and ampersand display name", () => {
    expect(
      resolveTeamLogo({ id: 78, name: "Brighton & Hove Albion" })
    ).toBe("/team-logos/30.png");
  });

  it("does not keep a mismatched SofaScore crest when SportMonks id collides", () => {
    expect(
      resolveLogoIdForTeam({ id: 29, name: "Wolverhampton Wanderers" })
    ).toBe(9000029);
  });

  it("detects legally square national flags", () => {
    expect(isSquareNationalFlag("Switzerland")).toBe(true);
    expect(isSquareNationalFlag("Brazil")).toBe(false);
    expect(isSquareNationalFlag("England")).toBe(false);
  });

  it("resolves World Cup and Nations League flags via flagcdn", () => {
    expect(resolveNationalFlagUrl("England")).toBe("https://flagcdn.com/w160/gb-eng.png");
    expect(resolveNationalFlagUrl("Poland")).toBe("https://flagcdn.com/w160/pl.png");
    expect(resolveNationalFlagUrl("Italy")).toBe("https://flagcdn.com/w160/it.png");
    expect(resolveNationalFlagUrl("Kosovo")).toBe("https://flagcdn.com/w160/xk.png");
    expect(resolveNationalFlagUrl("Northern Ireland")).toBe(
      "https://flagcdn.com/w160/gb-nir.png"
    );
    expect(resolveNationalFlagUrl("Republic of Ireland")).toBe(
      "https://flagcdn.com/w160/ie.png"
    );
    expect(resolveNationalFlagUrl("North Macedonia")).toBe(
      "https://flagcdn.com/w160/mk.png"
    );
    expect(resolveNationalFlagUrl("Faroe Islands")).toBe(
      "https://flagcdn.com/w160/fo.png"
    );
    expect(resolveNationalFlagUrl("Türkiye")).toBe("https://flagcdn.com/w160/tr.png");
    expect(resolveNationalFlagUrl("Turkey")).toBe("https://flagcdn.com/w160/tr.png");
    expect(resolveNationalFlagUrl("Czech Republic")).toBe(
      "https://flagcdn.com/w160/cz.png"
    );
    expect(resolveNationalFlagUrl("Korea Republic")).toBe(
      "https://flagcdn.com/w160/kr.png"
    );
  });

  it("covers every Nations League nation with a flag URL", () => {
    for (const team of NATIONS_LEAGUE_2026_TEAMS) {
      expect(
        resolveNationalFlagUrl(team.name),
        `missing flag for ${team.name}`
      ).toMatch(/^https:\/\/flagcdn\.com\/w160\/[a-z0-9-]+\.png$/);
    }
  });

  it("uses flagcdn for national team badges even without entityType", () => {
    expect(resolveTeamLogo({ id: 4703, name: "Poland" })).toBe(
      "https://flagcdn.com/w160/pl.png"
    );
    expect(resolveTeamLogo({ id: 4707, name: "Italy" }, "national")).toBe(
      "https://flagcdn.com/w160/it.png"
    );
  });

  it("resolves by canonical team id when the label matches", () => {
    expect(resolveLogoIdForTeam({ id: 33, name: "Tottenham Hotspur" })).toBe(33);
  });

  it("ignores mismatched crest ids when the display name does not match", () => {
    expect(resolveLogoIdForTeam({ id: 33, name: "Wrong Label" })).toBeNull();
  });

  it("resolves common nicknames via extra aliases", () => {
    expect(resolveLogoIdForTeam({ id: 99999, name: "Spurs" })).toBe(33);
  });

  it("prefers name over mismatched upstream id (Ajax vs Saudi club id)", () => {
    expect(
      resolveLogoIdForTeam({ id: 34315, name: "AFC Ajax", shortName: "Ajax" })
    ).toBe(2953);
    expect(resolveLogoIdForTeam({ id: 2953, name: "AFC Ajax" })).toBe(2953);
  });

  it("maps known manifest ids to an existing local badge or flag", () => {
    const sampleIds = [33, 17, 35, 1644];
    for (const id of sampleIds) {
      if (!TEAM_LOGO_ID_TO_NAME[id]) continue;
      const logo = resolveTeamLogo({ id, name: TEAM_LOGO_ID_TO_NAME[id] });
      if (logo.startsWith("http")) {
        expect(logo).toMatch(/^https:\/\//);
      } else {
        const file = path.join(process.cwd(), "public", logo.replace(/^\//, ""));
        expect(fs.existsSync(file), `missing ${file}`).toBe(true);
      }
    }
  });
});
