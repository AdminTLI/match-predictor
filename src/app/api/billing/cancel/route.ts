import { NextResponse, type NextRequest } from "next/server";
import {
  acceptSaveOffer,
  confirmCancellation,
  isCancelReason,
  previewCancellation,
} from "@/lib/billing/cancel";
import { limitBillingRequest, rejectCrossOrigin } from "@/lib/billing/request-guard";
import { resolveBillingUser } from "@/lib/billing/resolve-billing-user";
import { sendCancellationEmail, sendSaveOfferAccepted } from "@/lib/email/messages";
import { tryCreateServiceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const auth = await resolveBillingUser(request);
  if (!auth.ok) return auth.response;
  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503, headers: PRIVATE_NO_STORE });
  }
  const preview = await previewCancellation(client, auth.user.userId);
  if (!preview.ok) {
    return NextResponse.json({ error: preview.error }, { status: preview.status, headers: PRIVATE_NO_STORE });
  }
  return NextResponse.json(preview, { headers: PRIVATE_NO_STORE });
}

export async function POST(request: NextRequest) {
  const originDenied = rejectCrossOrigin(request);
  if (originDenied) return originDenied;

  const auth = await resolveBillingUser(request);
  if (!auth.ok) return auth.response;
  const limited = await limitBillingRequest(request, "billing-cancel", auth.user.userId);
  if (limited) return limited;

  const client = tryCreateServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503, headers: PRIVATE_NO_STORE });
  }

  let body: { action?: string; reason?: string; note?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: PRIVATE_NO_STORE });
  }

  const reason = String(body.reason ?? "");
  if (!isCancelReason(reason)) {
    return NextResponse.json({ error: "Choose a cancellation reason." }, { status: 400, headers: PRIVATE_NO_STORE });
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;

  try {
    if (body.action === "accept_offer") {
      const accepted = await acceptSaveOffer(client, {
        userId: auth.user.userId,
        reason,
        note,
      });
      if (!accepted.ok) {
        return NextResponse.json({ error: accepted.error }, { status: accepted.status, headers: PRIVATE_NO_STORE });
      }
      await sendSaveOfferAccepted({ client, userId: auth.user.userId });
      return NextResponse.json({ ok: true }, { headers: PRIVATE_NO_STORE });
    }

    if (body.action === "confirm") {
      const cancelled = await confirmCancellation(client, {
        userId: auth.user.userId,
        reason,
        note,
      });
      if (!cancelled.ok) {
        return NextResponse.json({ error: cancelled.error }, { status: cancelled.status, headers: PRIVATE_NO_STORE });
      }
      await sendCancellationEmail({
        client,
        userId: auth.user.userId,
        refundCents: cancelled.refundCents,
      });
      return NextResponse.json(cancelled, { headers: PRIVATE_NO_STORE });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400, headers: PRIVATE_NO_STORE });
  } catch (err) {
    console.error("[billing/cancel]", err);
    return NextResponse.json({ error: "Unable to update the subscription." }, { status: 500, headers: PRIVATE_NO_STORE });
  }
}
