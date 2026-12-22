import { getUserEntitlements } from "@/lib/billing/entitlements";
import { featuresForTest } from "@/lib/billing/entitlements-pure";
import type { UserEntitlements } from "@/lib/billing/types";
import { lookupAccountByUsername } from "@/lib/legal/acceptance";
import type { SessionPayload } from "@/lib/auth/session";

export async function entitlementsForSession(
  session: SessionPayload
): Promise<UserEntitlements | null> {
  if (session.role === "admin") {
    return {
      userId: session.sub,
      role: "admin",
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
      stripeCustomerId: null,
      ctaHint: "manage",
      features: featuresForTest("oracle"),
    };
  }

  const account = await lookupAccountByUsername(session.sub);
  if (!account) {
    return {
      userId: session.sub,
      role: session.role,
      effectiveTier: "free",
      planTier: null,
      billingInterval: null,
      subscriptionStatus: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      introOfferUsed: false,
      introActive: false,
      introEndsAt: null,
      introDaysLeft: null,
      needsPlanSelection: false,
      stripeCustomerId: null,
      ctaHint: "start_intro",
      features: featuresForTest("pulse"),
    };
  }

  return getUserEntitlements(account.id, { role: session.role });
}
