import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getBillingAbuseSalt } from "@/lib/billing/config";

/** Common disposable / throwaway mail domains. */
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.org",
  "10minutemail.com",
  "tempmail.com",
  "temp-mail.org",
  "yopmail.com",
  "trashmail.com",
  "discard.email",
  "getnada.com",
  "sharklasers.com",
  "spamgourmet.com",
  "maildrop.cc",
  "mailnesia.com",
  "throwaway.email",
  "fakeinbox.com",
  "emailondeck.com",
]);

const INTRO_IP_LIMIT_PER_DAY = 5;
const INTRO_DOMAIN_LIMIT_PER_DAY = 20;

// Billing tables are service-role only; keep queries loosely typed until generated.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db(client: SupabaseClient): any {
  return client;
}

/**
 * Normalize email for intro anti-abuse matching.
 * Collapses Gmail dots and +tags; lowercases everything.
 */
export function normalizeEmailForAbuse(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0) return trimmed;
  let local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);

  const plus = local.indexOf("+");
  if (plus >= 0) local = local.slice(0, plus);

  const isGmail =
    domain === "gmail.com" ||
    domain === "googlemail.com" ||
    domain === "google.com";
  if (isGmail) {
    local = local.replace(/\./g, "");
    return `${local}@gmail.com`;
  }
  return `${local}@${domain}`;
}

export function isDisposableEmail(email: string): boolean {
  const at = email.trim().toLowerCase().lastIndexOf("@");
  if (at < 0) return false;
  const domain = email.trim().toLowerCase().slice(at + 1);
  return DISPOSABLE_DOMAINS.has(domain);
}

export function hashIpForAbuse(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const cleaned = ip.split(",")[0]?.trim();
  if (!cleaned) return null;
  return createHash("sha256")
    .update(`${getBillingAbuseSalt()}:ip:${cleaned}`)
    .digest("hex");
}

export function clientIpFromHeaders(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return headers.get("x-real-ip")?.trim() || null;
}

export async function hasIntroRedemptionForFingerprint(
  client: SupabaseClient,
  fingerprint: string
): Promise<boolean> {
  const { data, error } = await db(client)
    .from("billing_intro_redemptions")
    .select("id")
    .eq("stripe_payment_method_fingerprint", fingerprint)
    .maybeSingle();
  if (error) {
    console.error("[billing] fingerprint lookup failed", error.message);
    return false;
  }
  return Boolean(data);
}

export async function hasIntroRedemptionForEmail(
  client: SupabaseClient,
  email: string
): Promise<boolean> {
  const normalized = normalizeEmailForAbuse(email);
  const { data, error } = await db(client)
    .from("billing_intro_redemptions")
    .select("id")
    .eq("normalized_email", normalized)
    .maybeSingle();
  if (error) {
    console.error("[billing] email redemption lookup failed", error.message);
    return false;
  }
  return Boolean(data);
}

export async function checkIntroVelocity(
  client: SupabaseClient,
  opts: { ipHash: string | null; emailDomain: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  if (opts.ipHash) {
    const { count, error } = await db(client)
      .from("billing_intro_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", opts.ipHash)
      .gte("created_at", since);
    if (error) {
      console.error("[billing] intro ip velocity failed", error.message);
    } else if ((count ?? 0) >= INTRO_IP_LIMIT_PER_DAY) {
      return {
        ok: false,
        error: "Too many intro attempts from this network. Try again tomorrow.",
      };
    }
  }

  const { count: domainCount, error: domainError } = await db(client)
    .from("billing_intro_attempts")
    .select("id", { count: "exact", head: true })
    .eq("email_domain", opts.emailDomain)
    .gte("created_at", since);
  if (domainError) {
    console.error("[billing] intro domain velocity failed", domainError.message);
  } else if ((domainCount ?? 0) >= INTRO_DOMAIN_LIMIT_PER_DAY) {
    return {
      ok: false,
      error: "Too many intro attempts for this email provider today.",
    };
  }

  return { ok: true };
}

export async function recordIntroAttempt(
  client: SupabaseClient,
  row: {
    userId: string;
    normalizedEmail: string;
    emailDomain: string;
    ipHash: string | null;
  }
): Promise<void> {
  const { error } = await db(client).from("billing_intro_attempts").insert({
    user_id: row.userId,
    normalized_email: row.normalizedEmail,
    email_domain: row.emailDomain,
    ip_hash: row.ipHash,
  });
  if (error) {
    console.error("[billing] intro attempt insert failed", error.message);
  }
}

export async function insertIntroRedemption(
  client: SupabaseClient,
  row: {
    userId: string;
    stripeCustomerId: string | null;
    fingerprint: string;
    normalizedEmail: string;
    ipHash: string | null;
  }
): Promise<{ ok: true } | { ok: false; duplicate: boolean; error: string }> {
  const { error } = await db(client).from("billing_intro_redemptions").insert({
    user_id: row.userId,
    stripe_customer_id: row.stripeCustomerId,
    stripe_payment_method_fingerprint: row.fingerprint,
    normalized_email: row.normalizedEmail,
    ip_hash: row.ipHash,
    redeemed_at: new Date().toISOString(),
  });
  if (error) {
    const duplicate = error.code === "23505";
    return {
      ok: false,
      duplicate,
      error: duplicate
        ? "This payment method has already been used for the intro offer."
        : error.message,
    };
  }
  return { ok: true };
}
