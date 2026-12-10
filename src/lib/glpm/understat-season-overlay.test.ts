import { describe, expect, it } from "vitest";
import {
  seasonRatingOverlayAvailable,
  smXgSeasonOverlayAvailable,
  standingsSeasonOverlayAvailable,
  understatSeasonOverlayAvailable,
  UNDERSTAT_SEASON_OVERLAY_IDS,
  STANDINGS_SEASON_OVERLAY_IDS,
  SM_XG_SEASON_OVERLAY_IDS,
} from "./understat-season-overlay";
import { SM_SEASON_2025_26, SM_SEASON_2026_27 } from "@/lib/sportmonks/constants";

describe("season rating overlays", () => {
  it("demotes Understat for A/D/FR routing", () => {
    expect(UNDERSTAT_SEASON_OVERLAY_IDS.size).toBe(0);
    expect(understatSeasonOverlayAvailable(SM_SEASON_2026_27.PREMIER_LEAGUE)).toBe(
      false
    );
    expect(understatSeasonOverlayAvailable(SM_SEASON_2025_26.PREMIER_LEAGUE)).toBe(
      false
    );
  });

  it("covers SM provider xG overlays for all 26/27 product leagues", () => {
    for (const seasonId of Object.values(SM_SEASON_2026_27)) {
      expect(SM_XG_SEASON_OVERLAY_IDS.has(seasonId)).toBe(true);
      expect(smXgSeasonOverlayAvailable(seasonId)).toBe(true);
    }
    expect(smXgSeasonOverlayAvailable(SM_SEASON_2025_26.CHAMPIONSHIP)).toBe(false);
  });

  it("covers standings fallback for all 26/27 product leagues plus prior Champ/Ere", () => {
    for (const seasonId of Object.values(SM_SEASON_2026_27)) {
      expect(STANDINGS_SEASON_OVERLAY_IDS.has(seasonId)).toBe(true);
      expect(standingsSeasonOverlayAvailable(seasonId)).toBe(true);
    }
    expect(STANDINGS_SEASON_OVERLAY_IDS.has(SM_SEASON_2025_26.CHAMPIONSHIP)).toBe(
      true
    );
    expect(STANDINGS_SEASON_OVERLAY_IDS.has(SM_SEASON_2025_26.EREDIVISIE)).toBe(
      true
    );
  });

  it("routes seasonRatingOverlayAvailable via SM-xG / standings", () => {
    expect(seasonRatingOverlayAvailable(SM_SEASON_2026_27.PREMIER_LEAGUE)).toBe(true);
    expect(seasonRatingOverlayAvailable(SM_SEASON_2026_27.LA_LIGA)).toBe(true);
    expect(seasonRatingOverlayAvailable(SM_SEASON_2026_27.EKSTRAKLASA)).toBe(true);
    expect(seasonRatingOverlayAvailable(SM_SEASON_2026_27.EERSTE_DIVISIE)).toBe(
      true
    );
    expect(seasonRatingOverlayAvailable(SM_SEASON_2025_26.EREDIVISIE)).toBe(true);
    expect(seasonRatingOverlayAvailable(99999)).toBe(false);
  });
});
