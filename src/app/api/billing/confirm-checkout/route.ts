import { NextResponse, type NextRequest } from "next/server";
import { limitBillingRequest, rejectCrossOrigin } from "@/lib/billing/request-guard";
import { resolveBillingUser } from "@/lib/billing/resolve-billing-user";
import { tryGetStripe } from "@/lib/billing/stripe";
import { confirmSubscriptionCheckoutForUser } from "@/lib/billing/sync";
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

  const limited = await limitBillingRequest(
    request,
    "billing-confirm-checkout",
    auth.user.userId
  );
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

  const body = (await request.json().catch(() => null)) as {
    sessionId?: unknown;
  } | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  if (!sessionId) {
    return NextResponse.json(
      { error: "Checkout session is missing." },
      { status: 400, headers: PRIVATE_NO_STORE }
    );
  }

  try {
    const result = await confirmSubscriptionCheckoutForUser(
      client,
      auth.user.userId,
      sessionId
    );
    if (result === "missing") {
      return NextResponse.json(
        { error: "Checkout session was not found." },
        { status: 404, headers: PRIVATE_NO_STORE }
      );
    }
    return NextResponse.json(
      { ok: true, status: result },
      { headers: PRIVATE_NO_STORE }
    );
  } catch (err) {
    console.error("[billing] checkout confirm failed", err);
    return NextResponse.json(
      { error: "Unable to confirm checkout." },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
