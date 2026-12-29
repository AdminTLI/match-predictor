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

export function paymentGraceEndsAt(
  pastDueSince: string | null | undefined,
  graceHours: number
): string | null {
  if (!pastDueSince) return null;
  const start = new Date(pastDueSince).getTime();
  if (!Number.isFinite(start)) return null;
  return new Date(start + graceHours * 60 * 60 * 1000).toISOString();
}

export function subscriptionGrantsAccess(input: {
  status: string | null;
  accessRevokedAt: string | null;
  pastDueSince: string | null;
  now: Date;
  graceHours: number;
}): { grantsAccess: boolean; graceActive: boolean; needsPayment: boolean; graceEndsAt: string | null } {
  if (input.accessRevokedAt) {
    return { grantsAccess: false, graceActive: false, needsPayment: false, graceEndsAt: null };
  }
  if (input.status === "active" || input.status === "trialing") {
    return { grantsAccess: true, graceActive: false, needsPayment: false, graceEndsAt: null };
  }
  if (input.status === "past_due" || input.status === "unpaid") {
    const graceEndsAt = paymentGraceEndsAt(input.pastDueSince, input.graceHours);
    const graceActive = Boolean(graceEndsAt) && new Date(graceEndsAt as string).getTime() > input.now.getTime();
    return {
      grantsAccess: graceActive,
      graceActive,
      needsPayment: !graceActive,
      graceEndsAt,
    };
  }
  return { grantsAccess: false, graceActive: false, needsPayment: false, graceEndsAt: null };
}

export function resolveEffectiveAccess(input: {
  introActive: boolean;
  introOfferUsed: boolean;
  hasActiveSub: boolean;
  planTier: PaidPlanTier | null;
  needsPayment?: boolean;
}): {
  effectiveTier: PlanTier;
  needsPlanSelection: boolean;
  ctaHint: BillingCtaHint;
} {
  const needsPlanSelection =
    input.introOfferUsed && !input.introActive && !input.hasActiveSub && !input.needsPayment;

  let effectiveTier: PlanTier = "free";
  if (input.planTier && input.hasActiveSub) effectiveTier = input.planTier;
  else if (input.introActive) effectiveTier = "oracle";

  let ctaHint: BillingCtaHint = "resubscribe";
  if (input.needsPayment) ctaHint = "manage";
  else if (needsPlanSelection) ctaHint = "choose_plan";
  else if (input.hasActiveSub) ctaHint = "manage";
  else if (input.introActive) ctaHint = "choose_plan";
  else if (!input.introOfferUsed) ctaHint = "start_intro";

  return { effectiveTier, needsPlanSelection, ctaHint };
}
