import type { BillingInterval, PaidPlanTier } from "@/lib/billing/types";

/** Free trial window after profile verification. */
export const INTRO_ACCESS_DAYS = 14;
export const TRIAL_ACCESS_DAYS = INTRO_ACCESS_DAYS;
export const POST_TRIAL_DISCOUNT_PERCENT = 50;
export const POST_TRIAL_DISCOUNT_MONTHS = 3;

/** During beta, accepted accounts can use the product without a paid plan. */
export const BETA_PRODUCT_ACCESS_OPEN = true;

/** Show pre-expiry banner within this many days of intro end. */
export const INTRO_EXPIRY_BANNER_DAYS = 2;

/** Soft grace: past_due still grants access. */
export const ACTIVE_SUBSCRIPTION_STATUSES = new Set([
  "active",
  "trialing",
  "past_due",
]);

export type StripePriceEnvKey =
  | "STRIPE_PRICE_INTRO_EUR"
  | "STRIPE_COUPON_POST_TRIAL_50"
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
  return (
    readEnv("BILLING_ABUSE_SALT") ||
    readEnv("AUTH_SECRET") ||
    "beyondxg-billing-abuse-dev"
  );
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
  if (site) return site.replace(/\/$/, "");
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
