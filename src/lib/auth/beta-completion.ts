import { createHash, randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { tryCreateServiceClient } from "@/lib/supabase";
import { BETA_COUNTRIES } from "@/lib/marketing/beta";
import { createBetaAccess } from "@/lib/auth/beta-access";
import { isBetaProductAccessOpen } from "@/lib/billing/config";
import { startFreeTrial } from "@/lib/billing/customers";
import { introEndsAtFromNow } from "@/lib/billing/entitlements";
import { lookupAccountByUsername, recordLegalAcceptance } from "@/lib/legal/acceptance";
import { sendCompleteRegistrationEmail } from "@/lib/email/messages";
import { emailAbsoluteUrl } from "@/lib/email/origin";

export const BETA_COMPLETE_PATH = "/beta/complete";
export const BETA_COMPLETION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const BETA_USERNAME_MIN_LEN = 3;
export const BETA_USERNAME_MAX_LEN = 128;
export const BETA_PASSWORD_MIN_LEN = 8;
export const BETA_PASSWORD_MAX_LEN = 256;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type BetaApplicationRecord = {
  id: string;
  email: string;
  preferred_name: string | null;
  country: string | null;
  marketing_opt_in: boolean | null;
  status: string;
  completion_token_hash: string | null;
  completion_token_expires_at: string | null;
  completed_at: string | null;
  beta_access_id: string | null;
};

export type CompleteRegistrationInput = {
  token: string;
  username: string;
  password: string;
  fullName: string;
  country: string;
  phone: string | null;
  acceptDisclaimer: boolean;
};

export type CompleteParseResult =
  | { ok: true; data: CompleteRegistrationInput }
  | { ok: false; error: string };

function db(client: SupabaseClient) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return client as any;
}

export function hashCompletionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createCompletionToken(): { token: string; hash: string; expiresAt: string } {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    hash: hashCompletionToken(token),
    expiresAt: new Date(Date.now() + BETA_COMPLETION_TTL_MS).toISOString(),
  };
}

export function completionUrl(token: string): string {
  return `${emailAbsoluteUrl(BETA_COMPLETE_PATH)}?token=${encodeURIComponent(token)}`;
}

export function isCompletionTokenExpired(expiresAt: string | null | undefined, now = new Date()): boolean {
  if (!expiresAt) return true;
  const expires = new Date(expiresAt).getTime();
  return !Number.isFinite(expires) || expires <= now.getTime();
}

/** Prefill the completion-form username from the handle entered on /beta. */
export function suggestedUsernameFromPreferredName(preferredName: string | null | undefined): string {
  const value = (preferredName ?? "").trim();
  if (!value || value.includes("@") || value.length < BETA_USERNAME_MIN_LEN) return "";
  return value.slice(0, BETA_USERNAME_MAX_LEN);
}

export function parseCompleteRegistration(body: unknown): CompleteParseResult {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request." };
  }
  const raw = body as Record<string, unknown>;
  const token = typeof raw.token === "string" ? raw.token.trim() : "";
  const username = typeof raw.username === "string" ? raw.username.trim() : "";
  const password = typeof raw.password === "string" ? raw.password : "";
  const fullName = typeof raw.fullName === "string" ? raw.fullName.trim().slice(0, 80) : "";
  const country = typeof raw.country === "string" ? raw.country.trim() : "";
  const phoneRaw = typeof raw.phone === "string" ? raw.phone.trim().slice(0, 40) : "";

  if (!token) {
    return { ok: false, error: "This completion link is missing or invalid." };
  }
  if (!username || username.includes("@") || username.length < BETA_USERNAME_MIN_LEN) {
    return {
      ok: false,
      error: `Choose a username of at least ${BETA_USERNAME_MIN_LEN} characters, without @.`,
    };
  }
  if (username.length > BETA_USERNAME_MAX_LEN) {
    return { ok: false, error: "Username must be 128 characters or fewer." };
  }
  if (password.length < BETA_PASSWORD_MIN_LEN || password.length > BETA_PASSWORD_MAX_LEN) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  if (!fullName) {
    return { ok: false, error: "Full name is required." };
  }
  if (!country || !(BETA_COUNTRIES as readonly string[]).includes(country)) {
    return { ok: false, error: "Please choose a country." };
  }
  if (raw.acceptDisclaimer !== true) {
    return { ok: false, error: "Please confirm the Disclaimer before creating the account." };
  }

  return {
    ok: true,
    data: {
      token,
      username,
      password,
      fullName,
      country,
      phone: phoneRaw || null,
      acceptDisclaimer: true,
    },
  };
}

export async function lookupAccountByEmail(
  email: string,
  client = tryCreateServiceClient()
): Promise<{ id: string; username: string; email: string; status: string } | null> {
  if (!client) return null;
  const normalised = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalised)) return null;
  const { data, error } = await db(client)
    .from("beta_access")
    .select("id,username,email,status")
    .ilike("email", normalised)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: data.id as string,
    username: data.username as string,
    email: String(data.email ?? "").trim().toLowerCase(),
    status: String(data.status ?? ""),
  };
}

export async function findApplicationByEmail(
  email: string,
  client = tryCreateServiceClient()
): Promise<BetaApplicationRecord | null> {
  if (!client) return null;
  const { data, error } = await db(client)
    .from("beta_applications")
    .select(
      "id,email,preferred_name,country,marketing_opt_in,status,completion_token_hash,completion_token_expires_at,completed_at,beta_access_id"
    )
    .ilike("email", email.trim().toLowerCase())
    .maybeSingle();
  if (error || !data) return null;
  return data as BetaApplicationRecord;
}

export async function findApplicationByToken(
  token: string,
  client = tryCreateServiceClient()
): Promise<BetaApplicationRecord | null> {
  if (!client || !token.trim()) return null;
  const { data, error } = await db(client)
    .from("beta_applications")
    .select(
      "id,email,preferred_name,country,marketing_opt_in,status,completion_token_hash,completion_token_expires_at,completed_at,beta_access_id"
    )
    .eq("completion_token_hash", hashCompletionToken(token.trim()))
    .maybeSingle();
  if (error || !data) return null;
  return data as BetaApplicationRecord;
}

export async function issueCompletionInvite(input: {
  application: Pick<BetaApplicationRecord, "id" | "email" | "preferred_name" | "status">;
  client?: SupabaseClient | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = input.client ?? tryCreateServiceClient();
  if (!client) {
    return { ok: false, error: "Database is not configured." };
  }
  if (input.application.status === "declined" || input.application.status === "withdrawn") {
    return { ok: false, error: "This beta request is no longer open." };
  }

  const issued = createCompletionToken();
  const { error } = await db(client)
    .from("beta_applications")
    .update({
      status: "invited",
      completion_token_hash: issued.hash,
      completion_token_expires_at: issued.expiresAt,
      completion_email_sent_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.application.id);

  if (error) {
    console.error("[beta] completion token update failed", error.message);
    return { ok: false, error: "Unable to prepare the completion email. Please try again." };
  }

  const sent = await sendCompleteRegistrationEmail({
    email: input.application.email,
    name: input.application.preferred_name,
    completeUrl: completionUrl(issued.token),
    applicationId: input.application.id,
    tokenHash: issued.hash,
  });
  if (!sent) {
    return { ok: false, error: "Unable to send the completion email. Please try again." };
  }
  return { ok: true };
}

export async function completeBetaRegistration(input: {
  parsed: CompleteRegistrationInput;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<
  | { ok: true; userId: string; username: string; email: string }
  | { ok: false; error: string; status: number }
> {
  const client = tryCreateServiceClient();
  if (!client) {
    return { ok: false, error: "Database is not configured.", status: 503 };
  }

  const application = await findApplicationByToken(input.parsed.token, client);
  if (!application) {
    return { ok: false, error: "This completion link is invalid or has already been used.", status: 400 };
  }
  if (application.status === "completed" || application.completed_at || application.beta_access_id) {
    return { ok: false, error: "This account is already created. Sign in to continue.", status: 409 };
  }
  if (application.status === "declined" || application.status === "withdrawn") {
    return { ok: false, error: "This beta request is no longer open.", status: 403 };
  }
  if (isCompletionTokenExpired(application.completion_token_expires_at)) {
    return {
      ok: false,
      error: "This completion link has expired. Submit the beta form again to get a new email.",
      status: 410,
    };
  }

  const existing = await lookupAccountByEmail(application.email, client);
  if (existing) {
    return { ok: false, error: "An account with that email already exists. Sign in to continue.", status: 409 };
  }

  const verifiedAt = new Date().toISOString();
  const created = await createBetaAccess({
    email: application.email,
    username: input.parsed.username,
    password: input.parsed.password,
    fullName: input.parsed.fullName,
    phone: input.parsed.phone,
    country: input.parsed.country,
    source: "beta",
    role: "user",
    status: "accepted",
    marketingOptIn: Boolean(application.marketing_opt_in),
    ageConfirmed: true,
    acceptTerms: true,
    acceptPrivacy: true,
    acceptDisclaimer: true,
  });
  if (!created.ok) {
    return { ok: false, error: created.error, status: 400 };
  }

  const account = await lookupAccountByUsername(input.parsed.username);
  if (!account) {
    return { ok: false, error: "Account created, but sign-in could not start. Please sign in.", status: 500 };
  }

  try {
    await db(client)
      .from("beta_access")
      .update({ email_verified_at: verifiedAt, updated_at: verifiedAt })
      .eq("id", account.id);
    await startFreeTrial(client, {
      userId: account.id,
      email: application.email,
      startedAt: verifiedAt,
      introEndsAt: introEndsAtFromNow(new Date(verifiedAt)),
      launchTrial: !isBetaProductAccessOpen(new Date(verifiedAt)),
    });
  } catch (err) {
    console.error("[beta] free trial start failed", err);
  }

  const recorded = await recordLegalAcceptance({
    userId: account.id,
    email: application.email,
    username: account.username,
    eventType: "signup",
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
  });
  if (!recorded.ok) {
    console.error("[beta] legal acceptance was not recorded");
  }

  const { error: completeError } = await db(client)
    .from("beta_applications")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      beta_access_id: account.id,
      completion_token_hash: null,
      completion_token_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", application.id);
  if (completeError) {
    console.error("[beta] application completion update failed", completeError.message);
  }

  return {
    ok: true,
    userId: account.id,
    username: account.username,
    email: application.email,
  };
}
