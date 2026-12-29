import { NextResponse, type NextRequest } from "next/server";
import {
  getAppOrigin,
  getPlanPriceId,
  getPostTrialCouponId,
  isBetaProductAccessOpen,
  isStripeTaxEnabled,
} from "@/lib/billing/config";
import { ensureStripeCustomer, getBillingCustomer } from "@/lib/billing/customers";
import { discountAlreadyUsed } from "@/lib/billing/discounts";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { clientIpFromHeaders } from "@/lib/billing/intro-abuse";
import { limitBillingRequest, rejectCrossOrigin } from "@/lib/billing/request-guard";
import { resolveBillingUser } from "@/lib/billing/resolve-billing-user";
import { getStripe, tryGetStripe } from "@/lib/billing/stripe";
import {
  isPaidPlanTier,
  type BillingInterval,
  type PaidPlanTier,
} from "@/lib/billing/types";
import { tryCreateServiceClient } from "@/lib/supabase";
import { challengeRequired, verifyFormChallenge } from "@/lib/auth/challenge";
import { clientIpFromRequest } from "@/lib/auth/rate-limit";
import { recordLegalAcceptance } from "@/lib/legal/acceptance";
import { parseCheckoutConsent } from "@/lib/legal/checkout-consent";
import { userAgentFromHeaders } from "@/lib/legal/request-meta";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

type CheckoutBody = {
  mode?: string;
  plan?: string;
  billing?: string;
  acceptTerms?: unknown;
  withdrawalWaiver?: unknown;
  humanAck?: unknown;
  turnstileToken?: unknown;
};

function randomSuffix(len = 8): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]!;
  }
  return out;
}

export async function POST(request: NextRequest) {
  const originDenied = rejectCrossOrigin(request);
  if (originDenied) return originDenied;

  const auth = await resolveBillingUser(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

  const limited = await limitBillingRequest(request, "billing-checkout", auth.user.userId);
  if (limited) return limited;

  if (!tryGetStripe()) {
    return NextResponse.json(
      { error: "Billing is not configured." },
      { status: 503, headers: PRIVATE_NO_STORE }
    );
  }

  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503, headers: PRIVATE_NO_STORE }
    );
  }

  let body: CheckoutBody = {};
  try {
    body = (await request.json()) as CheckoutBody;
  } catch {
    body = {};
  }

  const consent = parseCheckoutConsent(body);
  if (!consent.ok) {
    return NextResponse.json(
      { error: consent.error },
      { status: 400, headers: PRIVATE_NO_STORE }
    );
  }

  const ip = clientIpFromRequest(request);
  const challengeOk = await verifyFormChallenge({
    required: challengeRequired(`checkout:${auth.user.userId}`),
    humanAck: body.humanAck ?? true,
    turnstileToken: body.turnstileToken,
    ip,
  });
  if (!challengeOk) {
    return NextResponse.json(
      { error: "Please confirm you are starting checkout as a person." },
      { status: 401, headers: PRIVATE_NO_STORE }
    );
  }

  const recorded = await recordLegalAcceptance({
    userId: auth.user.userId,
    username: auth.user.username,
    email: auth.user.email,
    eventType: "checkout",
    withdrawalWaiver: true,
    ip: clientIpFromHeaders(request.headers),
    userAgent: userAgentFromHeaders(request.headers),
  });
  if (!recorded.ok) {
    return NextResponse.json(
      { error: "Unable to record checkout consent." },
      { status: 503, headers: PRIVATE_NO_STORE }
    );
  }

  if (isBetaProductAccessOpen()) {
    return NextResponse.json(
      { error: "Paid plans open after the beta. The free trial starts after that." },
      { status: 409, headers: PRIVATE_NO_STORE }
    );
  }

  if (body.mode === "intro") {
    return NextResponse.json(
      {
        error:
          "The free trial starts automatically after profile verification. Choose a plan after the trial ends.",
      },
      { status: 410, headers: PRIVATE_NO_STORE }
    );
  }

  const origin = getAppOrigin();
  const taxEnabled = isStripeTaxEnabled();

  try {
    const plan = String(body.plan ?? "").toLowerCase();
    const billing = (body.billing === "annual" ? "annual" : "monthly") as BillingInterval;
    if (!isPaidPlanTier(plan)) {
      return NextResponse.json(
        { error: "Choose Pulse, Edge, or Oracle." },
        { status: 400, headers: PRIVATE_NO_STORE }
      );
    }

    return await startSubscriptionCheckout({
      client,
      user: auth.user,
      plan,
      billing,
      origin,
      taxEnabled,
    });
  } catch (err) {
    console.error("[billing/checkout]", err);
    return NextResponse.json(
      { error: "Unable to start checkout." },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}

async function startSubscriptionCheckout(opts: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any;
  user: { userId: string; email: string; username: string; role: string };
  plan: PaidPlanTier;
  billing: BillingInterval;
  origin: string;
  taxEnabled: boolean;
}) {
  const { client, user, plan, billing, origin, taxEnabled } = opts;

  const entitlements = await getUserEntitlements(user.userId, {
    role: user.role,
    client,
  });
  if (entitlements?.introActive) {
    return NextResponse.json(
      {
        error:
          "Your free trial is still active. Choose a plan after it ends.",
      },
      { status: 409, headers: PRIVATE_NO_STORE }
    );
  }

  const priceId = getPlanPriceId(plan, billing);
  if (!priceId) {
    return NextResponse.json(
      { error: "Selected plan price is not configured." },
      { status: 503, headers: PRIVATE_NO_STORE }
    );
  }

  const { stripeCustomerId } = await ensureStripeCustomer(client, {
    userId: user.userId,
    email: user.email,
    username: user.username,
  });

  const stripeForLookup = getStripe();
  const existing = await stripeForLookup.subscriptions.list({
    customer: stripeCustomerId,
    status: "all",
    limit: 10,
  });
  const live = existing.data.find((sub) =>
    ["active", "trialing", "past_due", "unpaid", "incomplete"].includes(sub.status)
  );
  if (live) {
    return NextResponse.json(
      {
        error:
          live.status === "past_due" || live.status === "unpaid"
            ? "Update your payment method on the billing page to restore this subscription."
            : "You already have a subscription. Change plans from the billing portal.",
      },
      { status: 409, headers: PRIVATE_NO_STORE }
    );
  }

  const customer = await getBillingCustomer(client, user.userId);
  const postTrialCouponId = getPostTrialCouponId();
  const discountUsed = await discountAlreadyUsed(client, {
    kind: "post_trial_50",
    userId: user.userId,
    email: user.email,
  });
  const applyPostTrialDiscount =
    billing === "monthly" &&
    Boolean(entitlements?.introOfferUsed) &&
    !entitlements?.introActive &&
    !entitlements?.planTier &&
    !customer?.post_trial_discount_used_at &&
    !discountUsed;
  if (applyPostTrialDiscount && !postTrialCouponId) {
    console.warn("[billing/checkout] post-trial coupon is not configured");
  }

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: stripeCustomerId,
    client_reference_id: user.userId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/billing?checkout=sub_success`,
    cancel_url: `${origin}/billing?checkout=canceled`,
    ...(applyPostTrialDiscount && postTrialCouponId
      ? { discounts: [{ coupon: postTrialCouponId }] }
      : {}),
    ...(taxEnabled ? { automatic_tax: { enabled: true } } : {}),
    subscription_data: {
      metadata: {
        userId: user.userId,
        planTier: plan,
        billingInterval: billing,
      },
    },
    metadata: {
      checkoutMode: "subscription",
      userId: user.userId,
      planTier: plan,
      billingInterval: billing,
    },
    ...({
      integration_identifier: `sub_checkout_${randomSuffix()}`,
    } as Record<string, string>),
  });

  if (!session.url) {
    return NextResponse.json(
      { error: "Checkout session missing redirect URL." },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }

  return NextResponse.json(
    { url: session.url, sessionId: session.id },
    { headers: PRIVATE_NO_STORE }
  );
}
