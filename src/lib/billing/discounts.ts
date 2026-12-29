import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeEmailForAbuse } from "@/lib/billing/intro-abuse";

export type DiscountKind = "post_trial_50" | "save_monthly_25" | "save_annual_25";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db(client: SupabaseClient): any {
  return client;
}

export async function discountAlreadyUsed(
  client: SupabaseClient,
  input: {
    kind: DiscountKind;
    userId: string;
    email: string;
    fingerprint?: string | null;
  }
): Promise<boolean> {
  const normalized = normalizeEmailForAbuse(input.email);
  const { data: byUser } = await db(client)
    .from("billing_discount_redemptions")
    .select("id")
    .eq("kind", input.kind)
    .eq("user_id", input.userId)
    .limit(1)
    .maybeSingle();
  if (byUser) return true;

  const { data: byEmail } = await db(client)
    .from("billing_discount_redemptions")
    .select("id")
    .eq("kind", input.kind)
    .eq("normalized_email", normalized)
    .limit(1)
    .maybeSingle();
  if (byEmail) return true;

  if (!input.fingerprint) return false;
  const { data: byCard } = await db(client)
    .from("billing_discount_redemptions")
    .select("id")
    .eq("kind", input.kind)
    .eq("stripe_payment_method_fingerprint", input.fingerprint)
    .limit(1)
    .maybeSingle();
  return Boolean(byCard);
}

export async function recordDiscountUse(
  client: SupabaseClient,
  input: {
    kind: DiscountKind;
    userId: string;
    email: string;
    fingerprint: string | null;
  }
): Promise<void> {
  const { error } = await db(client).from("billing_discount_redemptions").insert({
    user_id: input.userId,
    kind: input.kind,
    stripe_payment_method_fingerprint: input.fingerprint,
    normalized_email: normalizeEmailForAbuse(input.email),
    redeemed_at: new Date().toISOString(),
  });
  if (error) {
    throw new Error(`discount redemption failed: ${error.message}`);
  }
}
