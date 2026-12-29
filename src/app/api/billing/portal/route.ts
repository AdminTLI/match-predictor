import { NextResponse, type NextRequest } from "next/server";
import { getAppOrigin } from "@/lib/billing/config";
import { ensureStripeCustomer } from "@/lib/billing/customers";
import { limitBillingRequest, rejectCrossOrigin } from "@/lib/billing/request-guard";
import { resolveBillingUser } from "@/lib/billing/resolve-billing-user";
import { getStripe, tryGetStripe } from "@/lib/billing/stripe";
import { tryCreateServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function POST(request: NextRequest) {
  const originDenied = rejectCrossOrigin(request);
  if (originDenied) return originDenied;

  const auth = await resolveBillingUser(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

  const limited = await limitBillingRequest(request, "billing-portal", auth.user.userId);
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

  try {
    const { stripeCustomerId } = await ensureStripeCustomer(client, {
      userId: auth.user.userId,
      email: auth.user.email,
      username: auth.user.username,
    });

    const stripe = getStripe();
    const origin = getAppOrigin();
    const session = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: `${origin}/billing`,
    });

    return NextResponse.json(
      { url: session.url },
      { headers: PRIVATE_NO_STORE }
    );
  } catch (err) {
    console.error("[billing/portal]", err);
    return NextResponse.json(
      { error: "Unable to open billing portal." },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
