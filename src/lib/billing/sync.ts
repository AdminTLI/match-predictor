import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { resolvePlanFromPriceId } from "@/lib/billing/config";
import { activateIntroWindow } from "@/lib/billing/customers";
import { introEndsAtFromNow } from "@/lib/billing/entitlements";
import {
  hasIntroRedemptionForFingerprint,
  insertIntroRedemption,
  normalizeEmailForAbuse,
} from "@/lib/billing/intro-abuse";
import { getStripe } from "@/lib/billing/stripe";
import type { PaidPlanTier } from "@/lib/billing/types";
import { ensureAnnualThenMonthlySchedule } from "@/lib/billing/annual-schedule";
import { sendCheckoutReceipt } from "@/lib/email/messages";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db(client: SupabaseClient): any {
  return client;
}

export async function claimWebhookEvent(
  client: SupabaseClient,
  eventId: string,
  eventType: string
): Promise<"claimed" | "duplicate"> {
  const { error } = await db(client).from("billing_webhook_events").insert({
    event_id: eventId,
    event_type: eventType,
    processed_at: new Date().toISOString(),
  });
  if (error) {
    if (error.code === "23505") return "duplicate";
    throw new Error(`webhook_events insert failed: ${error.message}`);
  }
  return "claimed";
}

async function userIdFromCustomerId(
  client: SupabaseClient,
  stripeCustomerId: string
): Promise<string | null> {
  const { data } = await db(client)
    .from("billing_customers")
    .select("user_id")
    .eq("stripe_customer_id", stripeCustomerId)
    .maybeSingle();
  return (data?.user_id as string | undefined) ?? null;
}

function priceIdFromSubscription(sub: Stripe.Subscription): string | null {
  const item = sub.items?.data?.[0];
  const price = item?.price;
  if (!price) return null;
  return typeof price === "string" ? price : price.id;
}

export async function upsertSubscriptionFromStripe(
  client: SupabaseClient,
  sub: Stripe.Subscription
): Promise<void> {
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!customerId) return;

  let userId = await userIdFromCustomerId(client, customerId);
  if (!userId && sub.metadata?.userId) {
    userId = sub.metadata.userId;
  }
  if (!userId) {
    console.error("[billing] subscription missing user mapping", sub.id);
    return;
  }

  const priceId = priceIdFromSubscription(sub);
  const resolved = resolvePlanFromPriceId(priceId);
  const planTier: PaidPlanTier | null =
    resolved?.plan ??
    (sub.metadata?.planTier as PaidPlanTier | undefined) ??
    null;

  const periodEnd = (sub as { current_period_end?: number }).current_period_end;
  const { error } = await db(client).from("billing_subscriptions").upsert(
    {
      id: sub.id,
      user_id: userId,
      status: sub.status,
      plan_tier: planTier,
      price_id: priceId,
      billing_interval: resolved?.interval ?? null,
      current_period_end: periodEnd
        ? new Date(periodEnd * 1000).toISOString()
        : null,
      cancel_at_period_end: Boolean(sub.cancel_at_period_end),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) {
    console.error("[billing] subscription upsert failed", error.message);
  }

  if (planTier && resolved?.interval === "annual") {
    try {
      await ensureAnnualThenMonthlySchedule(getStripe(), sub, planTier);
    } catch (err) {
      console.error("[billing] annual-to-monthly schedule failed", err);
    }
  }
}

export async function markSubscriptionDeleted(
  client: SupabaseClient,
  subscriptionId: string
): Promise<void> {
  const { error } = await db(client)
    .from("billing_subscriptions")
    .update({
      status: "canceled",
      cancel_at_period_end: false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", subscriptionId);
  if (error) {
    console.error("[billing] subscription delete sync failed", error.message);
  }
}

async function paymentMethodFingerprintFromSession(
  session: Stripe.Checkout.Session
): Promise<string | null> {
  const stripe = getStripe();
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
  if (!paymentIntentId) return null;

  const pi = await stripe.paymentIntents.retrieve(paymentIntentId, {
    expand: ["payment_method"],
  });
  const pm = pi.payment_method;
  if (!pm || typeof pm === "string") {
    if (typeof pm === "string") {
      const full = await stripe.paymentMethods.retrieve(pm);
      return full.card?.fingerprint ?? null;
    }
    return null;
  }
  return pm.card?.fingerprint ?? null;
}

/**
 * Fulfill intro Checkout (mode=payment, metadata.checkoutMode=intro).
 * Refunds and skips access if the payment method fingerprint was already used.
 */
export async function fulfillIntroCheckout(
  client: SupabaseClient,
  session: Stripe.Checkout.Session
): Promise<void> {
  if (session.payment_status === "unpaid") return;

  const userId = session.metadata?.userId;
  if (!userId) {
    console.error("[billing] intro checkout missing userId metadata");
    return;
  }

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id;
  if (!customerId) {
    console.error("[billing] intro checkout missing customer");
    return;
  }

  const fingerprint = await paymentMethodFingerprintFromSession(session);
  if (!fingerprint) {
    console.error("[billing] intro checkout missing card fingerprint");
    return;
  }

  if (await hasIntroRedemptionForFingerprint(client, fingerprint)) {
    console.warn(
      "[billing] intro fingerprint reuse; refunding",
      fingerprint.slice(0, 6)
    );
    const stripe = getStripe();
    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;
    if (paymentIntentId) {
      try {
        await stripe.refunds.create({ payment_intent: paymentIntentId });
      } catch (err) {
        console.error("[billing] intro reuse refund failed", err);
      }
    }
    return;
  }

  const email =
    session.customer_details?.email ||
    session.customer_email ||
    session.metadata?.email ||
    null;
  const normalizedEmail = email ? normalizeEmailForAbuse(email) : `user:${userId}`;

  const redemption = await insertIntroRedemption(client, {
    userId,
    stripeCustomerId: customerId,
    fingerprint,
    normalizedEmail,
    ipHash: session.metadata?.ipHash || null,
  });
  if (!redemption.ok) {
    if (redemption.duplicate) {
      const stripe = getStripe();
      const paymentIntentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id;
      if (paymentIntentId) {
        try {
          await stripe.refunds.create({ payment_intent: paymentIntentId });
        } catch (err) {
          console.error("[billing] duplicate redemption refund failed", err);
        }
      }
    }
    return;
  }

  await activateIntroWindow(client, {
    userId,
    stripeCustomerId: customerId,
    email,
    introEndsAt: introEndsAtFromNow(),
  });

  await sendCheckoutReceipt({
    client,
    session,
    planName: "Intro Access",
  });
}

export async function fulfillSubscriptionCheckout(
  client: SupabaseClient,
  session: Stripe.Checkout.Session
): Promise<void> {
  if (session.payment_status === "unpaid") return;
  const subId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;
  if (!subId) return;

  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(subId);
  await upsertSubscriptionFromStripe(client, sub);
}
