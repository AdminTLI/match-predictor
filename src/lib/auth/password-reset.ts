import { createHash, randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashPassword } from "@/lib/auth/password";
import { lookupAccountByEmail } from "@/lib/auth/beta-completion";
import { sendPasswordChangedEmail, sendPasswordResetEmail } from "@/lib/email/messages";
import { emailAbsoluteUrl } from "@/lib/email/origin";
import { displayName } from "@/lib/email/resend";
import { tryCreateServiceClient } from "@/lib/supabase";

export const PASSWORD_RESET_PATH = "/reset-password";
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const PASSWORD_MIN_LEN = 8;
export const PASSWORD_MAX_LEN = 256;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function db(client: SupabaseClient) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return client as any;
}

export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createResetToken(): { token: string; hash: string; expiresAt: string } {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    hash: hashResetToken(token),
    expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS).toISOString(),
  };
}

export function resetPasswordUrl(token: string): string {
  return `${emailAbsoluteUrl(PASSWORD_RESET_PATH)}?token=${encodeURIComponent(token)}`;
}

export function isResetTokenExpired(expiresAt: string | null | undefined, now = new Date()): boolean {
  if (!expiresAt) return true;
  const expires = new Date(expiresAt).getTime();
  return !Number.isFinite(expires) || expires <= now.getTime();
}

export async function requestPasswordReset(email: string): Promise<void> {
  const normalised = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalised)) return;

  const client = tryCreateServiceClient();
  if (!client) return;

  const account = await lookupAccountByEmail(normalised, client);
  if (!account || account.status !== "accepted") return;

  const issued = createResetToken();
  const { error } = await db(client).from("password_reset_tokens").insert({
    user_id: account.id,
    email: normalised,
    token_hash: issued.hash,
    expires_at: issued.expiresAt,
  });
  if (error) {
    console.error("[password-reset] token insert failed", error.message);
    return;
  }

  const { data } = await db(client)
    .from("beta_access")
    .select("full_name,username")
    .eq("id", account.id)
    .maybeSingle();

  await sendPasswordResetEmail({
    email: normalised,
    name: displayName(data?.full_name || data?.username || account.username),
    resetUrl: resetPasswordUrl(issued.token),
    userId: account.id,
    tokenHash: issued.hash,
  });
}

export async function findResetRecord(token: string, client = tryCreateServiceClient()) {
  if (!client || !token.trim()) return null;
  const { data, error } = await db(client)
    .from("password_reset_tokens")
    .select("id,user_id,email,expires_at,used_at")
    .eq("token_hash", hashResetToken(token.trim()))
    .maybeSingle();
  if (error || !data) return null;
  return data as {
    id: string;
    user_id: string;
    email: string;
    expires_at: string;
    used_at: string | null;
  };
}

export async function completePasswordReset(input: {
  token: string;
  password: string;
}): Promise<{ ok: true; username: string } | { ok: false; error: string; status: number }> {
  const token = input.token.trim();
  const password = input.password;
  if (!token) {
    return { ok: false, error: "This reset link is missing or invalid.", status: 400 };
  }
  if (password.length < PASSWORD_MIN_LEN || password.length > PASSWORD_MAX_LEN) {
    return { ok: false, error: "Password must be at least 8 characters.", status: 400 };
  }

  const client = tryCreateServiceClient();
  if (!client) {
    return { ok: false, error: "Password reset is temporarily unavailable.", status: 503 };
  }

  const record = await findResetRecord(token, client);
  if (!record || record.used_at) {
    return { ok: false, error: "This reset link is invalid or has already been used.", status: 400 };
  }
  if (isResetTokenExpired(record.expires_at)) {
    return { ok: false, error: "This reset link has expired. Request a new one.", status: 410 };
  }

  const { data: account, error: accountError } = await db(client)
    .from("beta_access")
    .select("id,username,email,full_name,status")
    .eq("id", record.user_id)
    .maybeSingle();
  if (accountError || !account || account.status !== "accepted") {
    return { ok: false, error: "This reset link is invalid or has already been used.", status: 400 };
  }

  const { error: updateError } = await db(client)
    .from("beta_access")
    .update({
      password_hash: hashPassword(password),
      updated_at: new Date().toISOString(),
    })
    .eq("id", account.id);
  if (updateError) {
    console.error("[password-reset] password update failed", updateError.message);
    return { ok: false, error: "Unable to update the password. Please try again.", status: 500 };
  }

  await db(client)
    .from("password_reset_tokens")
    .update({ used_at: new Date().toISOString() })
    .eq("id", record.id);

  await db(client)
    .from("auth_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .ilike("username", account.username)
    .is("revoked_at", null);

  await sendPasswordChangedEmail({
    email: String(account.email ?? record.email).trim().toLowerCase(),
    name: displayName(account.full_name || account.username),
    userId: account.id,
  });

  return { ok: true, username: account.username as string };
}
