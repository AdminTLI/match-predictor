import type {
  BillingCtaHint,
  EntitlementFeatures,
  PaidPlanTier,
  PlanTier,
} from "@/lib/billing/types";

const LOCKED_FEATURES: EntitlementFeatures = {
  allowHome: false,
  allowLiveUpcoming: false,
  allowTeams: false,
  allowPredictCore: false,
  allowPredictValueSection: false,
  allowXg: false,
  allowTournaments: false,
  allowValueBoardPartial: false,
  allowValueBoardFull: false,
  allowOverallReliability: false,
  allowTrackMatches: false,
  allowPortfolio: false,
  allowHistory: false,
  allowHomeOraclePicks: false,
  allowAiChat: false,
  aiChatComingSoon: false,
};

const PULSE_FEATURES: EntitlementFeatures = {
  ...LOCKED_FEATURES,
  allowHome: true,
  allowLiveUpcoming: true,
  allowTeams: true,
  allowPredictCore: true,
  allowPredictValueSection: false,
  allowXg: true,
  allowTournaments: true,
};

export function featuresForTest(tier: PlanTier): EntitlementFeatures {
  if (tier === "oracle") {
    return {
      allowHome: true,
      allowLiveUpcoming: true,
      allowTeams: true,
      allowPredictCore: true,
      allowPredictValueSection: true,
      allowXg: true,
      allowTournaments: true,
      allowValueBoardPartial: true,
      allowValueBoardFull: true,
      allowOverallReliability: true,
      allowTrackMatches: true,
      allowPortfolio: true,
      allowHistory: true,
      allowHomeOraclePicks: true,
      allowAiChat: false,
      aiChatComingSoon: true,
    };
  }
  if (tier === "edge") {
    return {
      ...PULSE_FEATURES,
      allowPredictValueSection: true,
    };
  }
  if (tier === "pulse") {
    return { ...PULSE_FEATURES };
  }
  // Signed-in users without a plan keep Home after trial expiry.
  return {
    ...LOCKED_FEATURES,
    allowHome: true,
    allowLiveUpcoming: true,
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
