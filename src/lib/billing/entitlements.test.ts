import { describe, expect, it } from "vitest";
import { featuresForTest, resolveEffectiveAccess } from "@/lib/billing/entitlements-pure";

describe("billing entitlements pure helpers", () => {
  it("maps trial to oracle features", () => {
    const access = resolveEffectiveAccess({
      introActive: true,
      introOfferUsed: true,
      hasActiveSub: false,
      planTier: null,
    });
    expect(access.effectiveTier).toBe("oracle");
    expect(access.needsPlanSelection).toBe(false);
    expect(access.ctaHint).toBe("choose_plan");
    expect(featuresForTest("oracle").allowPortfolio).toBe(true);
    expect(featuresForTest("oracle").allowValueBoardFull).toBe(true);
  });

  it("uses the paid plan when a subscription starts during trial", () => {
    const access = resolveEffectiveAccess({
      introActive: true,
      introOfferUsed: true,
      hasActiveSub: true,
      planTier: "pulse",
    });
    expect(access.effectiveTier).toBe("pulse");
    expect(access.needsPlanSelection).toBe(false);
    expect(access.ctaHint).toBe("manage");
  });

  it("requires plan selection after trial without subscription", () => {
    const access = resolveEffectiveAccess({
      introActive: false,
      introOfferUsed: true,
      hasActiveSub: false,
      planTier: null,
    });
    expect(access.needsPlanSelection).toBe(true);
    expect(access.effectiveTier).toBe("free");
    expect(featuresForTest("free").allowHome).toBe(true);
    expect(featuresForTest("free").allowPredictCore).toBe(false);
  });

  it("maps Pulse, Edge, and Oracle page access", () => {
    expect(featuresForTest("pulse").allowTeams).toBe(true);
    expect(featuresForTest("pulse").allowPredictCore).toBe(true);
    expect(featuresForTest("pulse").allowXg).toBe(true);
    expect(featuresForTest("pulse").allowTournaments).toBe(true);
    expect(featuresForTest("pulse").allowPredictValueSection).toBe(false);
    expect(featuresForTest("pulse").allowValueBoardFull).toBe(false);
    expect(featuresForTest("pulse").allowPortfolio).toBe(false);

    expect(featuresForTest("edge").allowPredictValueSection).toBe(true);
    expect(featuresForTest("edge").allowValueBoardFull).toBe(false);
    expect(featuresForTest("edge").allowPortfolio).toBe(false);

    expect(featuresForTest("oracle").allowHistory).toBe(true);
    expect(featuresForTest("oracle").allowHomeOraclePicks).toBe(true);
    expect(featuresForTest("oracle").allowOverallReliability).toBe(true);
  });
});
