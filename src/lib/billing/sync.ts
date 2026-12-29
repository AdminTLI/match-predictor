import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { resolvePlanFromPriceId } from "@/lib/billing/config";
import {
  activateIntroWindow,
  endIntroWindowOnPaidStart,
  getBillingCustomer,
} from "@/lib/billing/customers";
import { introEndsAtFromNow } from "@/lib/billing/entitlements";
import {
  hasIntroRedemptionForFingerprint,
  insertIntroRedemption,
  normalizeEmailForAbuse,
} from "@/lib/billing/intro-abuse";
import { getStripe } from "@/lib/billing/stripe";
import type { PaidPlanTier } from "@/lib/billing/types";
import { discountAlreadyUsed, recordDiscountUse } from "@/lib/billing/discounts";
import {
  customerIdFrom,
  subscriptionPeriodEnd,
} from "@/lib/billing/stripe-fields";
import { sendCheckoutReceipt, sendSubscriptionConfirmed } from "@/lib/email/messages";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db(client: SupabaseClient): any {
  return client;
}

const STALE_CLAIM_MS = 5 * 60 * 1000;

export async function claimWebhookEvent(
  client: SupabaseClient,
  eventId: string,
  eventType: string
): Promise<"claimed" | "duplicate"> {
  const now = new Date().toISOString();
  const { error } = await db(client).from("billing_webhook_events").insert({
    event_id: eventId,
    event_type: eventType,
    status: "processing",
    claimed_at: now,
    processed_at: now,
  });
  if (!error) return "claimed";
  if (error.code !== "23505") {
    throw new Error(`webhook_events insert failed: ${error.message}`);
  }

  const { data } = await db(client)
    .from("billing_webhook_events")
    .select("status,claimed_at")
    .eq("event_id", eventId)
    .maybeSingle();
  if (data?.status === "done") return "duplicate";

  const claimedAt = data?.claimed_at ? new Date(data.claimed_at).getTime() : 0;
  if (Number.isFinite(claimedAt) && Date.now() - claimedAt < STALE_CLAIM_MS) {
    throw new Error("webhook event is already processing");
  }

  const { error: reclaimError } = await db(client)
    .from("billing_webhook_events")
    .update({ status: "processing", claimed_at: now, event_type: eventType })
    .eq("event_id", eventId)
    .neq("status", "done");
  if (reclaimError) {
    throw new Error(`webhook_events reclaim failed: ${reclaimError.message}`);
  }
  return "claimed";
}

export async function markWebhookEventDone(
  client: SupabaseClient,
  eventId: string
): Promise<void> {
  const { error } = await db(client)
    .from("billing_webhook_events")
    .update({ status: "done", processed_at: new Date().toISOString() })
    .eq("event_id", eventId);
  if (error) {
    throw new Error(`webhook_events done failed: ${error.message}`);
  }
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

  const userId = await userIdFromCustomerId(client, customerId);
  if (!userId) {
    console.error("[billing] subscription missing user mapping", sub.id);
    return;
  }

  const priceId = priceIdFromSubscription(sub);
  const resolved = resolvePlanFromPriceId(priceId);
  const planTier: PaidPlanTier | null = resolved?.plan ?? null;

  const { data: previous } = await db(client)
    .from("billing_subscriptions")
    .select("status,past_due_since,access_revoked_at")
    .eq("id", sub.id)
    .maybeSingle();

  const periodEnd = subscriptionPeriodEnd(sub);
  let pastDueSince: string | null = previous?.past_due_since ?? null;
  if (sub.status === "past_due" || sub.status === "unpaid") {
    pastDueSince = pastDueSince ?? new Date().toISOString();
  } else if (sub.status === "active" || sub.status === "trialing") {
    pastDueSince = null;
  }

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
      past_due_since: pastDueSince,
      access_revoked_at: previous?.access_revoked_at ?? null,
      stripe_created_at: sub.created
        ? new Date(sub.created * 1000).toISOString()
        : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(`subscription upsert failed: ${error.message}`);
  }

  if (["active", "trialing", "past_due", "unpaid"].includes(sub.status)) {
    await endIntroWindowOnPaidStart(client, userId);
  }
}

export function checkoutSessionIdLooksValid(sessionId: string): boolean {
  return /^cs_(test_|live_)?[A-Za-z0-9]+$/.test(sessionId) && sessionId.length <= 200;
}

export function checkoutSessionBelongsToUser(
  session: Pick<Stripe.Checkout.Session, "client_reference_id" | "metadata" | "customer">,
  input: { userId: string; stripeCustomerId: string | null }
): boolean {
  const owner =
    session.client_reference_id === input.userId ||
    session.metadata?.userId === input.userId;
  if (!owner) return false;
  const customerId = customerIdFrom(session.customer);
  if (input.stripeCustomerId && customerId && input.stripeCustomerId !== customerId) {
    return false;
  }
  return true;
}

/** Save a completed Checkout session when the webhook has not arrived yet. */
export async function confirmSubscriptionCheckoutForUser(
  client: SupabaseClient,
  userId: string,
  sessionId: string
): Promise<"confirmed" | "pending" | "missing"> {
  if (!checkoutSessionIdLooksValid(sessionId)) return "missing";

  const stripe = getStripe();
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch {
    return "missing";
  }

  const billing = await getBillingCustomer(client, userId);
  if (
    !checkoutSessionBelongsToUser(session, {
      userId,
      stripeCustomerId: billing?.stripe_customer_id ?? null,
    })
  ) {
    return "missing";
  }
  if (session.mode !== "subscription") return "missing";
  if (session.status !== "complete" || session.payment_status === "unpaid") {
    return "pending";
  }

  await fulfillSubscriptionCheckout(client, session);
  return "confirmed";
}

export async function localSubscriptionNeedsStripeSync(
  client: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { data } = await db(client)
    .from("billing_subscriptions")
    .select("status,access_revoked_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || data.access_revoked_at) return true;
  return data.status !== "active" && data.status !== "trialing";
}

/** Pull the customer's Stripe subscriptions when a webhook did not arrive. */
export async function reconcileCustomerSubscriptions(
  client: SupabaseClient,
  userId: string
): Promise<void> {
  const { data } = await db(client)
    .from("billing_customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();
  const customerId = data?.stripe_customer_id as string | undefined;
  if (!customerId) return;

  const stripe = getStripe();
  const subscriptions = await stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 10,
  });
  for (const subscription of subscriptions.data) {
    await upsertSubscriptionFromStripe(client, subscription);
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
    throw new Error(`subscription delete sync failed: ${error.message}`);
  }
}

export async function revokeSubscriptionAccess(
  client: SupabaseClient,
  subscriptionId: string
): Promise<void> {
  const { error } = await db(client)
    .from("billing_subscriptions")
    .update({
      access_revoked_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", subscriptionId);
  if (error) {
    throw new Error(`subscription revoke failed: ${error.message}`);
  }
}

export async function recordFailedRenewal(
  client: SupabaseClient,
  subscriptionId: string,
  failedAt: string
): Promise<void> {
  const { data } = await db(client)
    .from("billing_subscriptions")
    .select("past_due_since")
    .eq("id", subscriptionId)
    .maybeSingle();
  const existing = data?.past_due_since as string | null | undefined;
  if (existing && existing <= failedAt) return;
  const { error } = await db(client)
    .from("billing_subscriptions")
    .update({
      past_due_since: failedAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", subscriptionId);
  if (error) {
    throw new Error(`past due timestamp failed: ${error.message}`);
  }
}

export async function restoreSubscriptionAccess(
  client: SupabaseClient,
  subscriptionId: string
): Promise<void> {
  const { error } = await db(client)
    .from("billing_subscriptions")
    .update({
      access_revoked_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", subscriptionId);
  if (error) {
    throw new Error(`subscription restore failed: ${error.message}`);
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
  const sub = await stripe.subscriptions.retrieve(subId, {
    expand: ["default_payment_method", "latest_invoice"],
  });
  await reconcilePostTrialDiscount(client, session, sub);
  await upsertSubscriptionFromStripe(client, sub);
  try {
    await sendSubscriptionConfirmed({ client, session, subscription: sub });
  } catch (err) {
    console.error("[billing] subscription confirmation email failed", err);
  }
}

async function fingerprintFromSubscription(
  sub: Stripe.Subscription
): Promise<string | null> {
  const stripe = getStripe();
  const method = sub.default_payment_method;
  const methodId = typeof method === "string" ? method : method?.id;
  if (!methodId) return null;
  const full =
    typeof method === "object" && method && "card" in method
      ? method
      : await stripe.paymentMethods.retrieve(methodId);
  return full.card?.fingerprint ?? null;
}

async function reconcilePostTrialDiscount(
  client: SupabaseClient,
  session: Stripe.Checkout.Session,
  sub: Stripe.Subscription
): Promise<void> {
  const userId = session.metadata?.userId ?? sub.metadata?.userId;
  if (!userId) return;
  const email =
    session.customer_details?.email ||
    session.customer_email ||
    session.metadata?.email ||
    "";
  const fingerprint = await fingerprintFromSubscription(sub);
  if (fingerprint) {
    const { error } = await db(client)
      .from("billing_subscriptions")
      .update({ payment_fingerprint: fingerprint })
      .eq("id", sub.id);
    if (error) console.error("[billing] fingerprint save failed", error.message);
  }

  const couponApplied = Boolean(session.total_details?.amount_discount);
  if (!couponApplied) return;

  const reused = await discountAlreadyUsed(client, {
    kind: "post_trial_50",
    userId,
    email,
    fingerprint,
  });
  const stripe = getStripe();
  if (reused) {
    await stripe.subscriptions.update(sub.id, { discounts: [] });
    const invoiceId =
      typeof sub.latest_invoice === "string"
        ? sub.latest_invoice
        : sub.latest_invoice?.id;
    const discountCents = session.total_details?.amount_discount ?? 0;
    if (invoiceId && discountCents > 0) {
      const customerId = customerIdFrom(sub.customer);
      if (customerId) {
        await stripe.invoiceItems.create({
          customer: customerId,
          amount: discountCents,
          currency: session.currency ?? "eur",
          description: "Post-trial discount not available for this card or email",
        });
        const invoice = await stripe.invoices.create({
          customer: customerId,
          auto_advance: true,
          collection_method: "charge_automatically",
        });
        if (invoice.id) await stripe.invoices.pay(invoice.id);
      }
    }
    return;
  }

  await recordDiscountUse(client, {
    kind: "post_trial_50",
    userId,
    email,
    fingerprint,
  });
  await db(client)
    .from("billing_customers")
    .update({
      post_trial_discount_used_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
}
