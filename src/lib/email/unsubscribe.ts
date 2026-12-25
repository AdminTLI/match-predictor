import { createHmac, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAuthConfig } from "@/lib/auth/config";
import { emailAbsoluteUrl } from "@/lib/email/origin";
import { tryCreateServiceClient } from "@/lib/supabase";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signingSecret(): string | null {
  return getAuthConfig()?.secret ?? process.env.AUTH_SECRET?.trim() ?? null;
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function createUnsubscribeToken(email: string, secret = signingSecret()): string | null {
  if (!secret) return null;
  const normalised = normalizeEmail(email);
  if (!EMAIL_RE.test(normalised)) return null;
  return createHmac("sha256", secret).update(`marketing-unsubscribe:${normalised}`).digest("base64url");
}

export function verifyUnsubscribeToken(
  email: string,
  token: string,
  secret = signingSecret()
): boolean {
  const expected = createUnsubscribeToken(email, secret);
  if (!expected || !token) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(token);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function unsubscribeUrl(email: string, origin?: string): string | null {
  const token = createUnsubscribeToken(email);
  if (!token) return null;
  const params = new URLSearchParams({
    email: normalizeEmail(email),
    token,
  });
  return `${emailAbsoluteUrl("/unsubscribe", origin)}?${params.toString()}`;
}

export async function applyMarketingUnsubscribe(
  email: string,
  client: SupabaseClient | null = tryCreateServiceClient()
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!client) {
    return { ok: false, error: "Unable to update email preferences." };
  }
  const normalised = normalizeEmail(email);
  if (!EMAIL_RE.test(normalised)) {
    return { ok: false, error: "A valid email is required." };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = client as any;
  const updates = await Promise.all([
    db.from("beta_access").update({ marketing_opt_in: false, updated_at: new Date().toISOString() }).ilike("email", normalised),
    db.from("beta_applications").update({ marketing_opt_in: false, updated_at: new Date().toISOString() }).ilike("email", normalised),
    db.from("waitlist_signups").update({ marketing_opt_in: false }).ilike("email", normalised),
  ]);

  const failed = updates.find((result) => result.error);
  if (failed?.error) {
    console.error("[unsubscribe] update failed", failed.error.message);
    return { ok: false, error: "Unable to update email preferences." };
  }
  return { ok: true };
}
