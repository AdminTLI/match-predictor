import type { SupabaseClient } from "@supabase/supabase-js";
import { getAuthConfig, hasEnvOperator } from "@/lib/auth/config";
import { verifyCredentials } from "@/lib/auth/credentials";
import {
  BETA_PASSWORD_MAX_LEN,
  BETA_PASSWORD_MIN_LEN,
  BETA_USERNAME_MAX_LEN,
  BETA_USERNAME_MIN_LEN,
} from "@/lib/auth/beta-completion";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { sendPasswordChangedEmail } from "@/lib/email/messages";
import { displayName } from "@/lib/email/resend";
import { getBillingCustomer } from "@/lib/billing/customers";
import { tryGetStripe } from "@/lib/billing/stripe";
import { BETA_COUNTRIES } from "@/lib/marketing/beta";
import { tryCreateServiceClient } from "@/lib/supabase";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_LEN = 256;
const FULL_NAME_MAX_LEN = 80;
const PHONE_MAX_LEN = 40;

export type ProfileAccount = {
  id: string;
  email: string;
  username: string;
  fullName: string | null;
  phone: string | null;
  country: string | null;
  marketingOptIn: boolean;
  passwordHash: string;
  status: string;
};

export type PublicProfile = {
  operator: boolean;
  canEdit: boolean;
  username: string;
  email: string | null;
  fullName: string | null;
  phone: string | null;
  country: string | null;
  marketingOptIn: boolean;
};

export type ProfileUpdateInput = {
  username: string;
  fullName: string;
  phone: string | null;
  country: string | null;
  marketingOptIn: boolean;
};

type ProfileError = { ok: false; error: string; status: number };
type ProfileOk<T> = { ok: true } & T;

function db(client: SupabaseClient) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return client as any;
}

export function isEnvOperatorUsername(username: string): boolean {
  const config = getAuthConfig();
  if (!config || !hasEnvOperator(config) || !config.username) return false;
  return config.username.toLowerCase() === username.trim().toLowerCase();
}

export function parseProfileUpdate(
  body: unknown,
  currentCountry?: string | null
): { ok: true; data: ProfileUpdateInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request." };
  }
  const raw = body as Record<string, unknown>;
  const username = typeof raw.username === "string" ? raw.username.trim() : "";
  const fullName = typeof raw.fullName === "string" ? raw.fullName.trim().slice(0, FULL_NAME_MAX_LEN) : "";
  const phoneRaw = typeof raw.phone === "string" ? raw.phone.trim().slice(0, PHONE_MAX_LEN) : "";
  const countryRaw = typeof raw.country === "string" ? raw.country.trim() : "";

  if (!username || username.includes("@") || username.length < BETA_USERNAME_MIN_LEN) {
    return {
      ok: false,
      error: `Choose a username of at least ${BETA_USERNAME_MIN_LEN} characters, without @.`,
    };
  }
  if (username.length > BETA_USERNAME_MAX_LEN) {
    return { ok: false, error: "Username must be 128 characters or fewer." };
  }
  if (!fullName) {
    return { ok: false, error: "Full name is required." };
  }

  let country: string | null = null;
  if (countryRaw) {
    const allowed =
      (BETA_COUNTRIES as readonly string[]).includes(countryRaw) ||
      countryRaw === (currentCountry ?? "");
    if (!allowed) {
      return { ok: false, error: "Please choose a country from the list." };
    }
    country = countryRaw;
  }

  return {
    ok: true,
    data: {
      username,
      fullName,
      phone: phoneRaw || null,
      country,
      marketingOptIn: raw.marketingOptIn === true,
    },
  };
}

export function parseEmailChange(
  body: unknown
): { ok: true; email: string; currentPassword: string } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request." };
  }
  const raw = body as Record<string, unknown>;
  const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  const currentPassword = typeof raw.currentPassword === "string" ? raw.currentPassword : "";
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "A valid email is required." };
  }
  if (!currentPassword) {
    return { ok: false, error: "Current password is required." };
  }
  if (currentPassword.length > MAX_PASSWORD_LEN) {
    return { ok: false, error: "Current password is incorrect." };
  }
  return { ok: true, email, currentPassword };
}

export function parsePasswordChange(
  body: unknown
):
  | { ok: true; currentPassword: string; newPassword: string }
  | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request." };
  }
  const raw = body as Record<string, unknown>;
  const currentPassword = typeof raw.currentPassword === "string" ? raw.currentPassword : "";
  const newPassword = typeof raw.newPassword === "string" ? raw.newPassword : "";
  if (!currentPassword) {
    return { ok: false, error: "Current password is required." };
  }
  if (currentPassword.length > MAX_PASSWORD_LEN) {
    return { ok: false, error: "Current password is incorrect." };
  }
  if (newPassword.length < BETA_PASSWORD_MIN_LEN || newPassword.length > BETA_PASSWORD_MAX_LEN) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  if (newPassword === currentPassword) {
    return { ok: false, error: "Choose a new password that is different from the current one." };
  }
  return { ok: true, currentPassword, newPassword };
}

export async function loadProfileAccount(
  username: string,
  client = tryCreateServiceClient()
): Promise<ProfileAccount | null> {
  if (!client) return null;
  const key = username.trim();
  if (!key) return null;

  const { data, error } = await db(client)
    .from("beta_access")
    .select("id,email,username,full_name,phone,country,marketing_opt_in,password_hash,status")
    .ilike("username", key)
    .maybeSingle();
  if (error || !data) return null;

  return {
    id: data.id as string,
    email: String(data.email ?? "").trim().toLowerCase(),
    username: data.username as string,
    fullName: typeof data.full_name === "string" ? data.full_name : null,
    phone: typeof data.phone === "string" ? data.phone : null,
    country: typeof data.country === "string" ? data.country : null,
    marketingOptIn: Boolean(data.marketing_opt_in),
    passwordHash: String(data.password_hash ?? ""),
    status: String(data.status ?? ""),
  };
}

export function toPublicProfile(account: ProfileAccount | null, username: string): PublicProfile {
  if (!account) {
    return {
      operator: isEnvOperatorUsername(username),
      canEdit: false,
      username,
      email: null,
      fullName: null,
      phone: null,
      country: null,
      marketingOptIn: false,
    };
  }
  return {
    operator: isEnvOperatorUsername(username),
    canEdit: account.status === "accepted",
    username: account.username,
    email: account.email || null,
    fullName: account.fullName,
    phone: account.phone,
    country: account.country,
    marketingOptIn: account.marketingOptIn,
  };
}

function denyOperator(): ProfileError {
  return {
    ok: false,
    error:
      "This operator login is managed outside the app. Use a provisioned account to edit profile details.",
    status: 403,
  };
}

async function requireEditableAccount(
  username: string
): Promise<ProfileOk<{ account: ProfileAccount; client: SupabaseClient }> | ProfileError> {
  const client = tryCreateServiceClient();
  if (!client) {
    return { ok: false, error: "Database is not configured.", status: 503 };
  }
  const account = await loadProfileAccount(username, client);
  if (!account) {
    if (isEnvOperatorUsername(username)) return denyOperator();
    return { ok: false, error: "Unauthorized", status: 401 };
  }
  if (account.status !== "accepted") {
    return { ok: false, error: "Unauthorized", status: 401 };
  }
  return { ok: true, account, client };
}

function verifyAccountPassword(account: ProfileAccount, password: string, username: string): boolean {
  if (verifyPassword(password, account.passwordHash)) return true;
  // Env operator may also have a provisioned row; accept either secret.
  if (isEnvOperatorUsername(username) && verifyCredentials(username, password)) return true;
  return false;
}

async function usernameTaken(
  client: SupabaseClient,
  username: string,
  exceptId: string
): Promise<boolean> {
  const { data } = await db(client)
    .from("beta_access")
    .select("id")
    .ilike("username", username)
    .maybeSingle();
  return Boolean(data?.id && data.id !== exceptId);
}

async function emailTaken(
  client: SupabaseClient,
  email: string,
  exceptId: string
): Promise<boolean> {
  const { data } = await db(client)
    .from("beta_access")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  return Boolean(data?.id && data.id !== exceptId);
}

async function revokeOtherSessions(
  client: SupabaseClient,
  username: string,
  keepSid: string
): Promise<void> {
  const { error } = await db(client)
    .from("auth_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .ilike("username", username)
    .neq("id", keepSid)
    .is("revoked_at", null);
  if (error) {
    console.error("[profile] revoke other sessions failed", error.message);
  }
}

async function syncBillingEmail(
  client: SupabaseClient,
  userId: string,
  email: string
): Promise<void> {
  const existing = await getBillingCustomer(client, userId);
  if (!existing) return;

  const { error } = await db(client)
    .from("billing_customers")
    .update({ email, updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error) {
    console.error("[profile] billing email update failed", error.message);
  }

  if (!existing.stripe_customer_id) return;
  const stripe = tryGetStripe();
  if (!stripe) return;
  try {
    await stripe.customers.update(existing.stripe_customer_id, { email });
  } catch (err) {
    console.error("[profile] stripe customer email update failed", err);
  }
}

export async function updateProfileDetails(input: {
  username: string;
  body: unknown;
  sid: string;
}): Promise<
  | ProfileOk<{ profile: PublicProfile; usernameChanged: boolean }>
  | ProfileError
> {
  const loaded = await requireEditableAccount(input.username);
  if (!loaded.ok) return loaded;

  const parsed = parseProfileUpdate(input.body, loaded.account.country);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const nextUsername = parsed.data.username;
  const usernameChanged = nextUsername.toLowerCase() !== loaded.account.username.toLowerCase();
  if (usernameChanged && (await usernameTaken(loaded.client, nextUsername, loaded.account.id))) {
    return { ok: false, error: "That username is already taken.", status: 409 };
  }

  const { error } = await db(loaded.client)
    .from("beta_access")
    .update({
      username: nextUsername,
      full_name: parsed.data.fullName,
      phone: parsed.data.phone,
      country: parsed.data.country,
      marketing_opt_in: parsed.data.marketingOptIn,
      updated_at: new Date().toISOString(),
    })
    .eq("id", loaded.account.id);
  if (error) {
    if (error.code === "23505" || /duplicate|unique/i.test(error.message)) {
      return { ok: false, error: "That username is already taken.", status: 409 };
    }
    console.error("[profile] details update failed", error.message);
    return { ok: false, error: "Unable to save profile details. Please try again.", status: 500 };
  }

  if (usernameChanged) {
    const { error: sessionError } = await db(loaded.client)
      .from("auth_sessions")
      .update({ username: nextUsername })
      .eq("id", input.sid);
    if (sessionError) {
      console.error("[profile] session username update failed", sessionError.message);
      return { ok: false, error: "Profile saved, but the session could not be updated. Sign in again.", status: 500 };
    }
    await revokeOtherSessions(loaded.client, loaded.account.username, input.sid);
  }

  const refreshed = await loadProfileAccount(nextUsername, loaded.client);
  return {
    ok: true,
    profile: toPublicProfile(refreshed, nextUsername),
    usernameChanged,
  };
}

export async function changeProfileEmail(input: {
  username: string;
  body: unknown;
}): Promise<ProfileOk<{ profile: PublicProfile }> | ProfileError> {
  const loaded = await requireEditableAccount(input.username);
  if (!loaded.ok) return loaded;

  const parsed = parseEmailChange(input.body);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  if (!verifyAccountPassword(loaded.account, parsed.currentPassword, input.username)) {
    return { ok: false, error: "Current password is incorrect.", status: 401 };
  }
  if (parsed.email === loaded.account.email) {
    return { ok: false, error: "That is already the email on this account.", status: 400 };
  }
  if (await emailTaken(loaded.client, parsed.email, loaded.account.id)) {
    return { ok: false, error: "An account with that email already exists.", status: 409 };
  }

  const { createHash, randomBytes } = await import("crypto");
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  const { error } = await db(loaded.client).from("profile_email_changes").insert({
    user_id: loaded.account.id,
    new_email: parsed.email,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });
  if (error) {
    console.error("[profile] email change request failed", error.message);
    return { ok: false, error: "Unable to start the email change. Please try again.", status: 500 };
  }

  const { sendEmailChangeConfirmation } = await import("@/lib/email/messages");
  const { emailAbsoluteUrl } = await import("@/lib/email/origin");
  const sent = await sendEmailChangeConfirmation({
    email: parsed.email,
    name: loaded.account.fullName,
    confirmUrl: `${emailAbsoluteUrl("/confirm-email")}?token=${encodeURIComponent(token)}`,
    userId: loaded.account.id,
    tokenHash,
  });
  if (!sent) {
    return { ok: false, error: "Unable to send the confirmation email. Please try again.", status: 503 };
  }

  const refreshed = await loadProfileAccount(loaded.account.username, loaded.client);
  return { ok: true, profile: toPublicProfile(refreshed, loaded.account.username) };
}

export async function confirmProfileEmailChange(token: string): Promise<
  { ok: true } | { ok: false; error: string; status: number }
> {
  const client = tryCreateServiceClient();
  if (!client) return { ok: false, error: "Database is not configured.", status: 503 };
  const { createHash } = await import("crypto");
  const tokenHash = createHash("sha256").update(token.trim()).digest("hex");
  const { data } = await db(client)
    .from("profile_email_changes")
    .select("id,user_id,new_email,expires_at,confirmed_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (!data || data.confirmed_at) {
    return { ok: false, error: "This confirmation link is invalid or already used.", status: 400 };
  }
  if (new Date(data.expires_at).getTime() <= Date.now()) {
    return { ok: false, error: "This confirmation link has expired.", status: 410 };
  }
  if (await emailTaken(client, data.new_email, data.user_id)) {
    return { ok: false, error: "An account with that email already exists.", status: 409 };
  }

  const now = new Date().toISOString();
  const { error } = await db(client)
    .from("beta_access")
    .update({ email: data.new_email, updated_at: now })
    .eq("id", data.user_id);
  if (error) {
    console.error("[profile] email confirm failed", error.message);
    return { ok: false, error: "Unable to update the email.", status: 500 };
  }
  await syncBillingEmail(client, data.user_id, data.new_email);
  await db(client)
    .from("profile_email_changes")
    .update({ confirmed_at: now })
    .eq("id", data.id);
  return { ok: true };
}

export async function changeProfilePassword(input: {
  username: string;
  body: unknown;
  sid: string;
}): Promise<ProfileOk<{ profile: PublicProfile }> | ProfileError> {
  const loaded = await requireEditableAccount(input.username);
  if (!loaded.ok) return loaded;

  const parsed = parsePasswordChange(input.body);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  if (!verifyAccountPassword(loaded.account, parsed.currentPassword, input.username)) {
    return { ok: false, error: "Current password is incorrect.", status: 401 };
  }

  const { error } = await db(loaded.client)
    .from("beta_access")
    .update({
      password_hash: hashPassword(parsed.newPassword),
      updated_at: new Date().toISOString(),
    })
    .eq("id", loaded.account.id);
  if (error) {
    console.error("[profile] password update failed", error.message);
    return { ok: false, error: "Unable to update the password. Please try again.", status: 500 };
  }

  await revokeOtherSessions(loaded.client, loaded.account.username, input.sid);

  if (loaded.account.email) {
    await sendPasswordChangedEmail({
      email: loaded.account.email,
      name: displayName(loaded.account.fullName || loaded.account.username),
      userId: loaded.account.id,
    });
  }

  const refreshed = await loadProfileAccount(loaded.account.username, loaded.client);
  return { ok: true, profile: toPublicProfile(refreshed, loaded.account.username) };
}
