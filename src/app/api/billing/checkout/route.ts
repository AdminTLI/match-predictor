import { NextResponse, type NextRequest } from "next/server";
import {
  getAppOrigin,
  getIntroPriceId,
  getPlanPriceId,
  isStripeTaxEnabled,
} from "@/lib/billing/config";
import { ensureStripeCustomer, getBillingCustomer } from "@/lib/billing/customers";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import {
  checkIntroVelocity,
  clientIpFromHeaders,
  hasIntroRedemptionForEmail,
  hashIpForAbuse,
  isDisposableEmail,
  normalizeEmailForAbuse,
  recordIntroAttempt,
} from "@/lib/billing/intro-abuse";
import { resolveBillingUser } from "@/lib/billing/resolve-billing-user";
import { getStripe, tryGetStripe } from "@/lib/billing/stripe";
import {
  isPaidPlanTier,
  type BillingInterval,
  type PaidPlanTier,
} from "@/lib/billing/types";
import { tryCreateServiceClient } from "@/lib/supabase";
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
  const auth = await resolveBillingUser(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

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

  const mode = body.mode === "subscription" ? "subscription" : "intro";
  const origin = getAppOrigin();
  const taxEnabled = isStripeTaxEnabled();

  try {
    if (mode === "intro") {
      return await startIntroCheckout({
        request,
        client,
        user: auth.user,
        origin,
        taxEnabled,
      });
    }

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

async function startIntroCheckout(opts: {
  request: NextRequest;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any;
  user: { userId: string; email: string; username: string; role: string };
  origin: string;
  taxEnabled: boolean;
}) {
  const { request, client, user, origin, taxEnabled } = opts;

  if (!user.email || isDisposableEmail(user.email)) {
    return NextResponse.json(
      { error: "A valid non-disposable email is required for the intro offer." },
      { status: 400, headers: PRIVATE_NO_STORE }
    );
  }

  const entitlements = await getUserEntitlements(user.userId, {
    role: user.role,
    client,
  });
  if (entitlements?.introOfferUsed || entitlements?.introActive) {
    return NextResponse.json(
      { error: "Intro offer already used on this account." },
      { status: 409, headers: PRIVATE_NO_STORE }
    );
  }

  if (await hasIntroRedemptionForEmail(client, user.email)) {
    return NextResponse.json(
      { error: "Intro offer already used with this email." },
      { status: 409, headers: PRIVATE_NO_STORE }
    );
  }

  const existing = await getBillingCustomer(client, user.userId);
  if (existing?.intro_offer_used) {
    return NextResponse.json(
      { error: "Intro offer already used on this account." },
      { status: 409, headers: PRIVATE_NO_STORE }
    );
  }

  const ipHash = hashIpForAbuse(clientIpFromHeaders(request.headers));
  const normalizedEmail = normalizeEmailForAbuse(user.email);
  const emailDomain = normalizedEmail.split("@")[1] || "unknown";

  const velocity = await checkIntroVelocity(client, { ipHash, emailDomain });
  if (!velocity.ok) {
    return NextResponse.json(
      { error: velocity.error },
      { status: 429, headers: PRIVATE_NO_STORE }
    );
  }

  await recordIntroAttempt(client, {
    userId: user.userId,
    normalizedEmail,
    emailDomain,
    ipHash,
  });

  const priceId = getIntroPriceId();
  if (!priceId) {
    return NextResponse.json(
      { error: "Intro price is not configured." },
      { status: 503, headers: PRIVATE_NO_STORE }
    );
  }

  const { stripeCustomerId } = await ensureStripeCustomer(client, {
    userId: user.userId,
    email: user.email,
    username: user.username,
  });

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer: stripeCustomerId,
    client_reference_id: user.userId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/billing?checkout=intro_success`,
    cancel_url: `${origin}/billing?checkout=canceled`,
    payment_intent_data: {
      setup_future_usage: "off_session",
    },
    ...(taxEnabled ? { automatic_tax: { enabled: true } } : {}),
    metadata: {
      checkoutMode: "intro",
      userId: user.userId,
      email: user.email,
      ipHash: ipHash ?? "",
    },
    // Supported on newer Stripe API versions; cast for SDK typings.
    ...({
      integration_identifier: `intro_checkout_${randomSuffix()}`,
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
          "Your intro access is still active. Choose a plan after it ends.",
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

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: stripeCustomerId,
    client_reference_id: user.userId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/billing?checkout=sub_success`,
    cancel_url: `${origin}/billing?checkout=canceled`,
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
