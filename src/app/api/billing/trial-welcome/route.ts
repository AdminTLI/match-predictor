import { NextResponse, type NextRequest } from "next/server";
import { markTrialWelcomeSeen } from "@/lib/billing/customers";
import { resolveBillingUser } from "@/lib/billing/resolve-billing-user";
import { tryCreateServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function POST(request: NextRequest) {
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

  try {
    await markTrialWelcomeSeen(client, auth.user.userId);
    return NextResponse.json({ ok: true }, { headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[billing] trial welcome save failed", err);
    return NextResponse.json(
      { error: "Unable to save this notice." },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
