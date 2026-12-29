import { canonicalizePublicOrigin } from "@/lib/brand";
import type { BillingInterval, PaidPlanTier } from "@/lib/billing/types";

/** Free trial window after profile verification. */
export const INTRO_ACCESS_DAYS = 14;
export const TRIAL_ACCESS_DAYS = INTRO_ACCESS_DAYS;
export const POST_TRIAL_DISCOUNT_PERCENT = 50;
export const POST_TRIAL_DISCOUNT_MONTHS = 3;

/**
 * Beta stays open until BILLING_LAUNCH_AT. After that instant, trials and plans apply.
 * An unset or invalid date keeps beta access open so a deploy cannot lock users out.
 */
export function isBetaProductAccessOpen(now = new Date()): boolean {
  const raw = process.env.BILLING_LAUNCH_AT?.trim();
  if (!raw) return true;
  const launch = Date.parse(raw);
  if (!Number.isFinite(launch)) return true;
  return now.getTime() < launch;
}

/** @deprecated Use isBetaProductAccessOpen(). Kept so older imports fail loudly if misread as a constant. */
export const BETA_PRODUCT_ACCESS_OPEN = false;

/** Show pre-expiry banner within this many days of intro end. */
export const INTRO_EXPIRY_BANNER_DAYS = 2;

/** Hours of continued access after a failed renewal. */
export const PAYMENT_GRACE_HOURS = 72;

export const SAVE_DISCOUNT_PERCENT = 25;
export const SAVE_MONTHLY_MONTHS = 3;

/** Statuses that can grant paid access. past_due is limited by the grace window. */
export const ACTIVE_SUBSCRIPTION_STATUSES = new Set([
  "active",
  "trialing",
  "past_due",
]);

export type StripePriceEnvKey =
  | "STRIPE_PRICE_INTRO_EUR"
  | "STRIPE_COUPON_POST_TRIAL_50"
  | "STRIPE_COUPON_SAVE_MONTHLY_25"
  | "STRIPE_COUPON_SAVE_ANNUAL_25"
  | "STRIPE_PRICE_PULSE_MONTHLY"
  | "STRIPE_PRICE_PULSE_ANNUAL"
  | "STRIPE_PRICE_EDGE_MONTHLY"
  | "STRIPE_PRICE_EDGE_ANNUAL"
  | "STRIPE_PRICE_ORACLE_MONTHLY"
  | "STRIPE_PRICE_ORACLE_ANNUAL";

function readEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

export function getStripeSecretKey(): string | null {
  return readEnv("STRIPE_SECRET_KEY");
}

export function getStripeWebhookSecret(): string | null {
  return readEnv("STRIPE_WEBHOOK_SECRET");
}

export function getStripePublishableKey(): string | null {
  return readEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
}

/** Salt for hashing intro attempt IPs (abuse velocity). */
export function getBillingAbuseSalt(): string {
  const dedicated = readEnv("BILLING_ABUSE_SALT");
  if (dedicated) return dedicated;
  if (process.env.NODE_ENV === "production") {
    throw new Error("BILLING_ABUSE_SALT is required in production");
  }
  return readEnv("AUTH_SECRET") || "beyondxg-billing-abuse-dev";
}

export function isStripeTaxEnabled(): boolean {
  const raw = readEnv("STRIPE_TAX_ENABLED");
  return raw === "1" || raw === "true" || raw === "yes";
}

export function getIntroPriceId(): string | null {
  return readEnv("STRIPE_PRICE_INTRO_EUR");
}

export function getPostTrialCouponId(): string | null {
  return readEnv("STRIPE_COUPON_POST_TRIAL_50");
}

export function getSaveMonthlyCouponId(): string | null {
  return readEnv("STRIPE_COUPON_SAVE_MONTHLY_25");
}

export function getSaveAnnualCouponId(): string | null {
  return readEnv("STRIPE_COUPON_SAVE_ANNUAL_25");
}

export function getPlanPriceId(
  plan: PaidPlanTier,
  interval: BillingInterval
): string | null {
  const key =
    interval === "monthly"
      ? (`STRIPE_PRICE_${plan.toUpperCase()}_MONTHLY` as StripePriceEnvKey)
      : (`STRIPE_PRICE_${plan.toUpperCase()}_ANNUAL` as StripePriceEnvKey);
  return readEnv(key);
}

export function resolvePlanFromPriceId(
  priceId: string | null | undefined
): { plan: PaidPlanTier; interval: BillingInterval } | null {
  if (!priceId) return null;
  const pairs: Array<{ plan: PaidPlanTier; interval: BillingInterval }> = [
    { plan: "pulse", interval: "monthly" },
    { plan: "pulse", interval: "annual" },
    { plan: "edge", interval: "monthly" },
    { plan: "edge", interval: "annual" },
    { plan: "oracle", interval: "monthly" },
    { plan: "oracle", interval: "annual" },
  ];
  for (const pair of pairs) {
    if (getPlanPriceId(pair.plan, pair.interval) === priceId) return pair;
  }
  return null;
}

export function getAppOrigin(): string {
  const site =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim();
  if (site) return canonicalizePublicOrigin(site);
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/$/, "")}`;
  }
  return "http://localhost:3000";
}

export function assertStripeConfigured(): {
  secretKey: string;
} {
  const secretKey = getStripeSecretKey();
  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }
  return { secretKey };
}
