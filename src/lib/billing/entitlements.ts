import type { SupabaseClient } from "@supabase/supabase-js";
import {
  INTRO_ACCESS_DAYS,
  PAYMENT_GRACE_HOURS,
  isBetaProductAccessOpen,
} from "@/lib/billing/config";
import {
  featuresForTest,
  resolveEffectiveAccess,
  subscriptionGrantsAccess,
} from "@/lib/billing/entitlements-pure";
import type {
  BillingInterval,
  PaidPlanTier,
  SubscriptionStatus,
  UserEntitlements,
} from "@/lib/billing/types";
import { isPaidPlanTier } from "@/lib/billing/types";
import { startFreeTrial } from "@/lib/billing/customers";
import { discountAlreadyUsed } from "@/lib/billing/discounts";
import { tryCreateServiceClient } from "@/lib/supabase";

function daysLeftUntil(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const end = new Date(iso).getTime();
  if (!Number.isFinite(end)) return null;
  return Math.max(0, Math.ceil((end - now.getTime()) / (24 * 60 * 60 * 1000)));
}

type CustomerRow = {
  stripe_customer_id: string | null;
  intro_offer_used: boolean | null;
  intro_started_at: string | null;
  intro_ends_at: string | null;
  trial_welcome_seen_at: string | null;
  post_trial_discount_used_at: string | null;
  save_offer_used_at: string | null;
};

type SubscriptionRow = {
  status: string | null;
  plan_tier: string | null;
  billing_interval: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  past_due_since: string | null;
  access_revoked_at: string | null;
};

export function openAccessEntitlements(
  userId: string,
  role: string
): UserEntitlements {
  return {
    userId,
    role,
    effectiveTier: "oracle",
    planTier: "oracle",
    billingInterval: null,
    subscriptionStatus: "active",
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    introOfferUsed: true,
    introActive: false,
    introEndsAt: null,
    introDaysLeft: null,
    needsPlanSelection: false,
    needsPayment: false,
    paymentGraceActive: false,
    paymentGraceEndsAt: null,
    showTrialWelcome: false,
    postTrialOfferEligible: false,
    saveOfferAvailable: false,
    stripeCustomerId: null,
    ctaHint: "manage",
    features: featuresForTest("oracle"),
  };
}

export async function getUserEntitlements(
  userId: string,
  opts?: { role?: string; now?: Date; client?: SupabaseClient }
): Promise<UserEntitlements | null> {
  const client = opts?.client ?? tryCreateServiceClient();
  if (!client) return null;

  const now = opts?.now ?? new Date();
  const role = opts?.role ?? "user";

  if (role === "admin") {
    return openAccessEntitlements(userId, role);
  }

  if (isBetaProductAccessOpen(now)) {
    return openAccessEntitlements(userId, role);
  }

  await ensureFreeTrialStarted(client, userId, now);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = client as any;

  const { data: customer } = (await db
    .from("billing_customers")
    .select(
      "stripe_customer_id,intro_offer_used,intro_started_at,intro_ends_at,trial_welcome_seen_at,post_trial_discount_used_at,save_offer_used_at"
    )
    .eq("user_id", userId)
    .maybeSingle()) as { data: CustomerRow | null };

  const { data: subscription } = (await db
    .from("billing_subscriptions")
    .select(
      "status,plan_tier,billing_interval,current_period_end,cancel_at_period_end,past_due_since,access_revoked_at"
    )
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle()) as { data: SubscriptionRow | null };

  const introEndsAt = customer?.intro_ends_at ?? null;
  const introOfferUsed = Boolean(customer?.intro_offer_used);
  const introWindowOpen =
    Boolean(introEndsAt) && new Date(introEndsAt as string).getTime() > now.getTime();

  const subStatus = (subscription?.status ?? null) as SubscriptionStatus;
  const paid = subscriptionGrantsAccess({
    status: subscription?.status ?? null,
    accessRevokedAt: subscription?.access_revoked_at ?? null,
    pastDueSince: subscription?.past_due_since ?? null,
    now,
    graceHours: PAYMENT_GRACE_HOURS,
  });
  const hasActiveSub = paid.grantsAccess;
  const introActive = introWindowOpen && !hasActiveSub;
  const planTier: PaidPlanTier | null =
    hasActiveSub && isPaidPlanTier(subscription?.plan_tier)
      ? subscription!.plan_tier
      : null;
  const billingInterval =
    (hasActiveSub || paid.needsPayment) &&
    (subscription?.billing_interval === "monthly" ||
      subscription?.billing_interval === "annual")
      ? (subscription.billing_interval as BillingInterval)
      : null;

  const access = resolveEffectiveAccess({
    introActive,
    introOfferUsed,
    hasActiveSub,
    planTier,
    needsPayment: paid.needsPayment,
  });

  const { data: account } = (await db
    .from("beta_access")
    .select("email")
    .eq("id", userId)
    .maybeSingle()) as { data: { email: string | null } | null };
  const discountUsed = access.needsPlanSelection
    ? await discountAlreadyUsed(client, {
        kind: "post_trial_50",
        userId,
        email: account?.email ?? "",
      })
    : false;
  const postTrialOfferEligible =
    access.needsPlanSelection &&
    !customer?.post_trial_discount_used_at &&
    !discountUsed;

  return {
    userId,
    role,
    effectiveTier: access.effectiveTier,
    planTier: paid.needsPayment && isPaidPlanTier(subscription?.plan_tier)
      ? subscription!.plan_tier
      : planTier,
    billingInterval,
    subscriptionStatus: subStatus,
    currentPeriodEnd: subscription?.current_period_end ?? null,
    cancelAtPeriodEnd: Boolean(subscription?.cancel_at_period_end),
    introOfferUsed,
    introActive,
    introEndsAt,
    introDaysLeft: daysLeftUntil(introEndsAt, now),
    needsPlanSelection: access.needsPlanSelection,
    needsPayment: paid.needsPayment,
    paymentGraceActive: paid.graceActive,
    paymentGraceEndsAt: paid.graceEndsAt,
    showTrialWelcome: introActive && !customer?.trial_welcome_seen_at,
    postTrialOfferEligible,
    saveOfferAvailable:
      hasActiveSub &&
      !subscription?.cancel_at_period_end &&
      !customer?.save_offer_used_at,
    stripeCustomerId: customer?.stripe_customer_id ?? null,
    ctaHint: access.ctaHint,
    features: featuresForTest(access.effectiveTier),
  };
}

export function introEndsAtFromNow(now = new Date()): string {
  const end = new Date(now.getTime() + INTRO_ACCESS_DAYS * 24 * 60 * 60 * 1000);
  return end.toISOString();
}

async function ensureFreeTrialStarted(
  client: SupabaseClient,
  userId: string,
  now: Date
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = client as any;
  const { data: customer } = (await db
    .from("billing_customers")
    .select("intro_offer_used,intro_started_at,launch_trial_granted_at")
    .eq("user_id", userId)
    .maybeSingle()) as {
    data: {
      intro_offer_used: boolean | null;
      intro_started_at: string | null;
      launch_trial_granted_at: string | null;
    } | null;
  };

  const { data: account } = (await db
    .from("beta_access")
    .select("email,status,email_verified_at,role")
    .eq("id", userId)
    .maybeSingle()) as {
    data: {
      email: string | null;
      status: string | null;
      email_verified_at: string | null;
      role: string | null;
    } | null;
  };
  if (!account || account.status !== "accepted" || account.role === "admin") return;

  const launchTrial = !customer?.launch_trial_granted_at;
  const alreadyStarted = Boolean(customer?.intro_started_at || customer?.intro_offer_used);
  if (!launchTrial && alreadyStarted) return;
  if (!launchTrial && !account.email_verified_at) return;

  const startedAt = launchTrial
    ? now.toISOString()
    : account.email_verified_at ?? now.toISOString();

  try {
    await startFreeTrial(client, {
      userId,
      email: account.email,
      startedAt,
      introEndsAt: introEndsAtFromNow(new Date(startedAt)),
      launchTrial,
    });
  } catch (err) {
    console.error("[billing] free trial start failed", err);
  }
}
