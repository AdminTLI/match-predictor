import { describe, expect, it } from "vitest";
import { featuresForTest, resolveEffectiveAccess } from "@/lib/billing/entitlements-pure";

describe("billing entitlements pure helpers", () => {
  it("maps intro to oracle features", () => {
    const access = resolveEffectiveAccess({
      introActive: true,
      introOfferUsed: true,
      hasActiveSub: false,
      planTier: null,
    });
    expect(access.effectiveTier).toBe("oracle");
    expect(access.needsPlanSelection).toBe(false);
    expect(featuresForTest("oracle").allowPortfolio).toBe(true);
  });

  it("requires plan selection after intro without subscription", () => {
    const access = resolveEffectiveAccess({
      introActive: false,
      introOfferUsed: true,
      hasActiveSub: false,
      planTier: null,
    });
    expect(access.needsPlanSelection).toBe(true);
    expect(access.effectiveTier).toBe("free");
  });

  it("locks overall/reliability for edge", () => {
    expect(featuresForTest("edge").allowOverallReliability).toBe(false);
    expect(featuresForTest("edge").allowPredictValueSection).toBe(true);
    expect(featuresForTest("pulse").allowPredictValueSection).toBe(false);
  });
});
