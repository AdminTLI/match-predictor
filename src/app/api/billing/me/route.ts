import { NextResponse, type NextRequest } from "next/server";
import {
  INTRO_EXPIRY_BANNER_DAYS,
  isBetaProductAccessOpen,
} from "@/lib/billing/config";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { resolveBillingUser } from "@/lib/billing/resolve-billing-user";
import { tryGetStripe } from "@/lib/billing/stripe";
import {
  localSubscriptionNeedsStripeSync,
  reconcileCustomerSubscriptions,
} from "@/lib/billing/sync";
import { tryCreateServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const auth = await resolveBillingUser(request);
  if (!auth.ok) {
    auth.response.headers.set("Cache-Control", "private, no-store");
    return auth.response;
  }

  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503, headers: PRIVATE_NO_STORE }
    );
  }

  if (tryGetStripe()) {
    try {
      if (await localSubscriptionNeedsStripeSync(client, auth.user.userId)) {
        await reconcileCustomerSubscriptions(client, auth.user.userId);
      }
    } catch (err) {
      console.error("[billing] subscription reconcile failed", err);
    }
  }

  const entitlements = await getUserEntitlements(auth.user.userId, {
    role: auth.user.role,
    client,
  });

  if (!entitlements) {
    return NextResponse.json(
      { error: "Unable to load entitlements." },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }

  const showIntroExpiryBanner =
    entitlements.introActive &&
    entitlements.introDaysLeft != null &&
    entitlements.introDaysLeft <= INTRO_EXPIRY_BANNER_DAYS;

  return NextResponse.json(
    {
      ...entitlements,
      username: auth.user.username,
      email: auth.user.email,
      showIntroExpiryBanner,
      betaAccessOpen: isBetaProductAccessOpen(),
    },
    { headers: PRIVATE_NO_STORE }
  );
}
