export type PlanTier = "free" | "pulse" | "edge" | "oracle";

export type PaidPlanTier = "pulse" | "edge" | "oracle";

export type BillingInterval = "monthly" | "annual";

export type BillingCtaHint =
  | "start_intro"
  | "choose_plan"
  | "manage"
  | "resubscribe";

export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired"
  | "paused"
  | null;

export type UserEntitlements = {
  userId: string;
  role: string;
  /** Effective tier for feature gates (trial maps to oracle). */
  effectiveTier: PlanTier;
  /** Paid plan if any; null during trial-only or free. */
  planTier: PaidPlanTier | null;
  billingInterval: BillingInterval | null;
  subscriptionStatus: SubscriptionStatus;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  introOfferUsed: boolean;
  introActive: boolean;
  introEndsAt: string | null;
  introDaysLeft: number | null;
  needsPlanSelection: boolean;
  /** Failed renewal is past the 72-hour grace window. */
  needsPayment: boolean;
  paymentGraceActive: boolean;
  paymentGraceEndsAt: string | null;
  showTrialWelcome: boolean;
  postTrialOfferEligible: boolean;
  saveOfferAvailable: boolean;
  stripeCustomerId: string | null;
  ctaHint: BillingCtaHint;
  features: EntitlementFeatures;
};

export type EntitlementFeatures = {
  allowHome: boolean;
  allowLiveUpcoming: boolean;
  allowTeams: boolean;
  allowPredictCore: boolean;
  allowPredictValueSection: boolean;
  allowXg: boolean;
  allowTournaments: boolean;
  /** Kickoff / Match / Selection on /value */
  allowValueBoardPartial: boolean;
  /** Model through Action columns (not Overall/Reliability) */
  allowValueBoardFull: boolean;
  allowOverallReliability: boolean;
  allowTrackMatches: boolean;
  allowPortfolio: boolean;
  allowHistory: boolean;
  allowHomeOraclePicks: boolean;
  allowAiChat: boolean;
  aiChatComingSoon: boolean;
};

export const PAID_PLAN_TIERS: readonly PaidPlanTier[] = [
  "pulse",
  "edge",
  "oracle",
] as const;

export function isPaidPlanTier(value: string | null | undefined): value is PaidPlanTier {
  return value === "pulse" || value === "edge" || value === "oracle";
}
