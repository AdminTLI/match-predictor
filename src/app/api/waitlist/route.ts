import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allowDurableRateLimit } from "@/lib/auth/durable-rate-limit";
import { clientIpFromRequest } from "@/lib/auth/rate-limit";
import { tryCreateServiceClient } from "@/lib/supabase";
import { getPricingPlan, type PricingPlanId } from "@/lib/marketing/pricing";
import { sendWaitlistConfirmationEmail } from "@/lib/email/messages";

export const runtime = "nodejs";

type WaitlistBody = {
  email?: string;
  username?: string;
  fullName?: string;
  phone?: string;
  country?: string;
  plan?: string;
  billing?: string;
  password?: string;
  source?: string;
  role?: string;
  marketingOptIn?: boolean;
  ageConfirmed?: boolean;
  acceptTerms?: boolean;
  acceptPrivacy?: boolean;
  acceptDisclaimer?: boolean;
  passwordProvided?: boolean;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function insertWaitlistRow(
  client: SupabaseClient,
  row: Record<string, unknown>
): Promise<string | null> {
  const untyped = client as unknown as {
    from: (table: string) => {
      insert: (
        values: Record<string, unknown>
      ) => PromiseLike<{ error: { message: string } | null }>;
    };
  };
  const { error } = await untyped.from("waitlist_signups").insert(row);
  return error?.message ?? null;
}

export async function POST(request: Request) {
  const limited = await allowDurableRateLimit(`waitlist:${clientIpFromRequest(request)}`, {
    limit: 12,
    windowMs: 60_000,
  });
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
  }

  let body: WaitlistBody;
  try {
    body = (await request.json()) as WaitlistBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "A valid email is required." }, { status: 400 });
  }

  const planId = (typeof body.plan === "string" ? body.plan : "edge") as PricingPlanId;
  if (!getPricingPlan(planId)) {
    return NextResponse.json({ error: "Invalid plan." }, { status: 400 });
  }

  const rawSource = (typeof body.source === "string" ? body.source : "pricing").slice(0, 40);
  // Never allow public callers to claim the admin source label.
  const source = rawSource.toLowerCase() === "admin" ? "pricing" : rawSource;
  if (source === "signup") {
    return NextResponse.json(
      {
        error: "Public account creation starts at /beta. We will email you a link to finish registration.",
      },
      { status: 403 }
    );
  }

  const row = {
    email,
    username: body.username?.trim() || null,
    full_name: body.fullName?.trim() || null,
    phone: body.phone?.trim() || null,
    country: body.country?.trim() || null,
    plan: planId,
    source,
    marketing_opt_in: Boolean(body.marketingOptIn),
    age_confirmed: body.ageConfirmed ?? null,
    accept_terms: body.acceptTerms ?? null,
    accept_privacy: body.acceptPrivacy ?? null,
    accept_disclaimer: body.acceptDisclaimer ?? null,
    password_provided: false,
  };

  const client = tryCreateServiceClient();
  if (client) {
    const errorMessage = await insertWaitlistRow(client as SupabaseClient, row);
    if (errorMessage) {
      console.error("[waitlist] insert failed", errorMessage);
    }
  }

  await sendWaitlistConfirmationEmail({
    email,
    name: body.fullName,
    planName: getPricingPlan(planId)?.name ?? "Edge",
  });

  return NextResponse.json({ ok: true });
}
