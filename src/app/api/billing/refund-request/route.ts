import { NextResponse, type NextRequest } from "next/server";
import { limitBillingRequest, rejectCrossOrigin } from "@/lib/billing/request-guard";
import { resolveBillingUser } from "@/lib/billing/resolve-billing-user";
import { tryCreateServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function POST(request: NextRequest) {
  const originDenied = rejectCrossOrigin(request);
  if (originDenied) return originDenied;

  const auth = await resolveBillingUser(request);
  if (!auth.ok) return auth.response;
  const limited = await limitBillingRequest(request, "billing-refund", auth.user.userId);
  if (limited) return limited;

  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503, headers: PRIVATE_NO_STORE });
  }

  let body: { reason?: string; note?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: PRIVATE_NO_STORE });
  }

  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 120) : "";
  if (!reason) {
    return NextResponse.json({ error: "Tell us why you are requesting a refund." }, { status: 400, headers: PRIVATE_NO_STORE });
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (client as any).from("billing_refund_requests").insert({
    user_id: auth.user.userId,
    reason,
    note,
    status: "open",
  });
  if (error) {
    console.error("[billing] refund request failed", error.message);
    return NextResponse.json({ error: "Unable to record the refund request." }, { status: 500, headers: PRIVATE_NO_STORE });
  }

  return NextResponse.json(
    {
      ok: true,
      message: "Refund request recorded. Email support@beyondxg.com and we will review it.",
    },
    { headers: PRIVATE_NO_STORE }
  );
}
