import type {
  BillingCtaHint,
  EntitlementFeatures,
  PaidPlanTier,
  PlanTier,
} from "@/lib/billing/types";

export function featuresForTest(tier: PlanTier): EntitlementFeatures {
  if (tier === "oracle") {
    return {
      allowLiveUpcoming: true,
      allowPredictCore: true,
      allowPredictValueSection: true,
      allowValueBoardPartial: true,
      allowValueBoardFull: true,
      allowOverallReliability: true,
      allowTrackMatches: true,
      allowPortfolio: true,
      allowAiChat: false,
      aiChatComingSoon: true,
    };
  }
  if (tier === "edge") {
    return {
      allowLiveUpcoming: true,
      allowPredictCore: true,
      allowPredictValueSection: true,
      allowValueBoardPartial: true,
      allowValueBoardFull: true,
      allowOverallReliability: false,
      allowTrackMatches: true,
      allowPortfolio: false,
      allowAiChat: false,
      aiChatComingSoon: false,
    };
  }
  if (tier === "pulse") {
    return {
      allowLiveUpcoming: true,
      allowPredictCore: true,
      allowPredictValueSection: false,
      allowValueBoardPartial: true,
      allowValueBoardFull: false,
      allowOverallReliability: false,
      allowTrackMatches: false,
      allowPortfolio: false,
      allowAiChat: false,
      aiChatComingSoon: false,
    };
  }
  return {
    allowLiveUpcoming: false,
    allowPredictCore: false,
    allowPredictValueSection: false,
    allowValueBoardPartial: false,
    allowValueBoardFull: false,
    allowOverallReliability: false,
    allowTrackMatches: false,
    allowPortfolio: false,
    allowAiChat: false,
    aiChatComingSoon: false,
  };
}

export function resolveEffectiveAccess(input: {
  introActive: boolean;
  introOfferUsed: boolean;
  hasActiveSub: boolean;
  planTier: PaidPlanTier | null;
}): {
  effectiveTier: PlanTier;
  needsPlanSelection: boolean;
  ctaHint: BillingCtaHint;
} {
  const needsPlanSelection =
    input.introOfferUsed && !input.introActive && !input.hasActiveSub;

  let effectiveTier: PlanTier = "free";
  if (input.introActive) effectiveTier = "oracle";
  else if (input.planTier) effectiveTier = input.planTier;

  let ctaHint: BillingCtaHint = "resubscribe";
  if (input.introActive) ctaHint = "manage";
  else if (needsPlanSelection) ctaHint = "choose_plan";
  else if (input.hasActiveSub) ctaHint = "manage";
  else if (!input.introOfferUsed) ctaHint = "start_intro";

  return { effectiveTier, needsPlanSelection, ctaHint };
}
