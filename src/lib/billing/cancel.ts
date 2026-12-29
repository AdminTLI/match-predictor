import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import {
  getSaveAnnualCouponId,
  getSaveMonthlyCouponId,
} from "@/lib/billing/config";
import { getBillingCustomer } from "@/lib/billing/customers";
import { recordDiscountUse } from "@/lib/billing/discounts";
import { getStripe } from "@/lib/billing/stripe";
import {
  subscriptionPeriodEnd,
  subscriptionPeriodStart,
} from "@/lib/billing/stripe-fields";

export const CANCEL_REASONS = [
  "too_expensive",
  "not_using",
  "missing_feature",
  "switching",
  "other",
] as const;

export type CancelReason = (typeof CANCEL_REASONS)[number];

export function isCancelReason(value: string): value is CancelReason {
  return (CANCEL_REASONS as readonly string[]).includes(value);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db(client: SupabaseClient): any {
  return client;
}

async function latestSubscription(
  client: SupabaseClient,
  userId: string
): Promise<{
  id: string;
  plan_tier: string | null;
  billing_interval: string | null;
  stripe_created_at: string | null;
} | null> {
  const { data } = await db(client)
    .from("billing_subscriptions")
    .select("id,plan_tier,billing_interval,stripe_created_at,status")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || !["active", "trialing", "past_due"].includes(data.status)) return null;
  return data;
}

export async function previewCancellation(
  client: SupabaseClient,
  userId: string
): Promise<
  | {
      ok: true;
      subscriptionId: string;
      planTier: string | null;
      billingInterval: string | null;
      saveOfferAvailable: boolean;
      annualRefundEligible: boolean;
    }
  | { ok: false; error: string; status: number }
> {
  const row = await latestSubscription(client, userId);
  if (!row) return { ok: false, error: "No active subscription to cancel.", status: 409 };
  const customer = await getBillingCustomer(client, userId);
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(row.id);
  return {
    ok: true,
    subscriptionId: row.id,
    planTier: row.plan_tier,
    billingInterval: row.billing_interval,
    saveOfferAvailable: !customer?.save_offer_used_at && !sub.cancel_at_period_end,
    annualRefundEligible: isPastFirstAnnualYear(sub, row.billing_interval),
  };
}

async function paymentIntentIdFromInvoice(
  stripe: Stripe,
  invoice: Stripe.Invoice | string
): Promise<string | null> {
  const full =
    typeof invoice === "string"
      ? await stripe.invoices.retrieve(invoice, { expand: ["payments"] })
      : invoice.payments
        ? invoice
        : invoice.id
          ? await stripe.invoices.retrieve(invoice.id, { expand: ["payments"] })
          : invoice;
  const legacy = (
    full as Stripe.Invoice & {
      payment_intent?: string | { id: string } | null;
    }
  ).payment_intent;
  if (typeof legacy === "string" && legacy) return legacy;
  if (legacy && typeof legacy === "object" && legacy.id) return legacy.id;
  for (const payment of full.payments?.data ?? []) {
    const intent = payment.payment?.payment_intent;
    if (typeof intent === "string" && intent) return intent;
    if (intent && typeof intent === "object" && intent.id) return intent.id;
  }
  return null;
}

function isPastFirstAnnualYear(
  sub: Stripe.Subscription,
  interval: string | null
): boolean {
  if (interval !== "annual") return false;
  const created = sub.created * 1000;
  return Date.now() - created >= 365 * 24 * 60 * 60 * 1000;
}

export async function acceptSaveOffer(
  client: SupabaseClient,
  input: { userId: string; reason: CancelReason; note: string | null }
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const preview = await previewCancellation(client, input.userId);
  if (!preview.ok) return preview;
  if (!preview.saveOfferAvailable) {
    return { ok: false, error: "This offer is no longer available.", status: 409 };
  }
  const couponId =
    preview.billingInterval === "annual"
      ? getSaveAnnualCouponId()
      : getSaveMonthlyCouponId();
  if (!couponId) {
    return { ok: false, error: "The save offer is not configured.", status: 503 };
  }

  const stripe = getStripe();
  await stripe.subscriptions.update(preview.subscriptionId, {
    discounts: [{ coupon: couponId }],
    cancel_at_period_end: false,
  });

  const now = new Date().toISOString();
  const { error } = await db(client).from("billing_cancellations").insert({
    user_id: input.userId,
    subscription_id: preview.subscriptionId,
    plan_tier: preview.planTier,
    billing_interval: preview.billingInterval,
    reason: input.reason,
    note: input.note,
    save_offer_shown: true,
    save_offer_accepted: true,
  });
  if (error) return { ok: false, error: "Unable to save this choice.", status: 500 };

  await db(client)
    .from("billing_customers")
    .update({ save_offer_used_at: now, updated_at: now })
    .eq("user_id", input.userId);

  const { data: account } = await db(client)
    .from("beta_access")
    .select("email")
    .eq("id", input.userId)
    .maybeSingle();
  await recordDiscountUse(client, {
    kind: preview.billingInterval === "annual" ? "save_annual_25" : "save_monthly_25",
    userId: input.userId,
    email: String(account?.email ?? ""),
    fingerprint: null,
  });

  return { ok: true };
}

export async function confirmCancellation(
  client: SupabaseClient,
  input: { userId: string; reason: CancelReason; note: string | null }
): Promise<
  | { ok: true; refundCents: number; cancelAtPeriodEnd: boolean }
  | { ok: false; error: string; status: number }
> {
  const preview = await previewCancellation(client, input.userId);
  if (!preview.ok) return preview;

  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(preview.subscriptionId);
  let refundCents = 0;
  let cancelAtPeriodEnd = true;
  let latestInvoice: Stripe.Invoice | null = null;

  if (preview.annualRefundEligible) {
    const start = subscriptionPeriodStart(sub);
    const end = subscriptionPeriodEnd(sub);
    latestInvoice =
      typeof sub.latest_invoice === "string"
        ? await stripe.invoices.retrieve(sub.latest_invoice)
        : sub.latest_invoice ?? null;
    const paid = latestInvoice?.amount_paid ?? 0;
    if (start && end && end > start && paid > 0) {
      const remaining = Math.max(0, end - Math.floor(Date.now() / 1000));
      refundCents = Math.round((paid * remaining) / (end - start));
    }
    await stripe.subscriptions.cancel(preview.subscriptionId);
    cancelAtPeriodEnd = false;
  } else {
    await stripe.subscriptions.update(preview.subscriptionId, {
      cancel_at_period_end: true,
    });
  }

  const { error } = await db(client).from("billing_cancellations").insert({
    user_id: input.userId,
    subscription_id: preview.subscriptionId,
    plan_tier: preview.planTier,
    billing_interval: preview.billingInterval,
    reason: input.reason,
    note: input.note,
    save_offer_shown: preview.saveOfferAvailable,
    save_offer_accepted: false,
    refund_cents: refundCents || null,
  });
  if (error) return { ok: false, error: "Cancellation saved, but the reason was not recorded.", status: 500 };

  await db(client)
    .from("billing_subscriptions")
    .update({
      cancel_reason: input.reason,
      cancel_at_period_end: cancelAtPeriodEnd,
      updated_at: new Date().toISOString(),
    })
    .eq("id", preview.subscriptionId);

  if (refundCents > 0 && latestInvoice) {
    const paymentIntentId = await paymentIntentIdFromInvoice(stripe, latestInvoice);
    if (!paymentIntentId) {
      return {
        ok: false,
        error: "The subscription was cancelled, but the unused-time refund could not be started.",
        status: 502,
      };
    }
    await stripe.refunds.create({
      payment_intent: paymentIntentId,
      amount: refundCents,
    });
  }

  return { ok: true, refundCents, cancelAtPeriodEnd };
}
