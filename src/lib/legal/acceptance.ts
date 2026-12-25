import type { SupabaseClient } from "@supabase/supabase-js";
import { tryCreateServiceClient } from "@/lib/supabase";
import { currentLegalVersions, TERMS_VERSION } from "@/lib/legal/versions";

export type LegalAcceptanceEvent =
  | "beta_apply"
  | "signup"
  | "first_login"
  | "reaccept"
  | "checkout";

export type RecordLegalAcceptanceInput = {
  userId?: string | null;
  username?: string | null;
  email?: string | null;
  eventType: LegalAcceptanceEvent;
  withdrawalWaiver?: boolean;
  ip?: string | null;
  userAgent?: string | null;
};

function db(client: SupabaseClient) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return client as any;
}

export async function recordLegalAcceptance(
  input: RecordLegalAcceptanceInput,
  client = tryCreateServiceClient()
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!client) {
    return { ok: false, error: "Database is not configured." };
  }

  const versions = currentLegalVersions();
  const { error } = await db(client).from("legal_acceptances").insert({
    user_id: input.userId ?? null,
    username: input.username?.trim() || null,
    email: input.email?.trim().toLowerCase() || null,
    event_type: input.eventType,
    terms_version: versions.termsVersion,
    privacy_version: versions.privacyVersion,
    disclaimer_version: versions.disclaimerVersion,
    cookies_version: versions.cookiesVersion,
    withdrawal_waiver: Boolean(input.withdrawalWaiver),
    ip: input.ip ?? null,
    user_agent: input.userAgent ?? null,
  });

  if (error) {
    console.error("[legal] acceptance insert failed", error.message);
    return { ok: false, error: "Unable to record legal acceptance." };
  }
  return { ok: true };
}

export async function hasCurrentTermsAcceptance(opts: {
  userId?: string | null;
  username?: string | null;
}): Promise<boolean> {
  const client = tryCreateServiceClient();
  if (!client) return false;

  let query = db(client)
    .from("legal_acceptances")
    .select("id")
    .eq("terms_version", TERMS_VERSION)
    .in("event_type", ["signup", "first_login", "reaccept", "checkout"])
    .limit(1);

  if (opts.userId) {
    query = query.eq("user_id", opts.userId);
  } else if (opts.username) {
    query = query.ilike("username", opts.username);
  } else {
    return false;
  }

  const { data, error } = await query;
  if (error) {
    console.error("[legal] acceptance lookup failed", error.message);
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}

export async function lookupAccountByUsername(username: string): Promise<{
  id: string;
  email: string;
  username: string;
} | null> {
  const client = tryCreateServiceClient();
  if (!client) return null;
  const { data, error } = await db(client)
    .from("beta_access")
    .select("id,email,username")
    .ilike("username", username)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: data.id as string,
    email: String(data.email ?? "").trim().toLowerCase(),
    username: data.username as string,
  };
}

export async function markAccountLegalFlags(userId: string): Promise<void> {
  const client = tryCreateServiceClient();
  if (!client) return;
  const { error } = await db(client)
    .from("beta_access")
    .update({
      accept_terms: true,
      accept_privacy: true,
      accept_disclaimer: true,
      age_confirmed: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);
  if (error) {
    console.error("[legal] beta_access flag update failed", error.message);
  }
}
