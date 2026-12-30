import type { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from "./config";
import { normalizeAppUserRole, type AppUserRole } from "./roles";

export type SessionPayload = {
  sub: string;
  role: AppUserRole;
  exp: number;
  /** Revocable server session id. Tokens without sid fail closed. */
  sid: string;
  /** Last accepted Terms version, if the user completed clickwrap. */
  tv?: string | null;
  /** When those Terms were accepted (Unix seconds). */
  ta?: number | null;
};

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Buffer.from(signature).toString("base64url");
}

function encodePayload(payload: SessionPayload): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodePayload(encoded: string): SessionPayload | null {
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<SessionPayload>;
    if (
      typeof parsed.sub !== "string" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.sid !== "string" ||
      !parsed.sid
    ) {
      return null;
    }
    return {
      sub: parsed.sub,
      role: normalizeAppUserRole(parsed.role),
      exp: parsed.exp,
      sid: parsed.sid,
      tv: typeof parsed.tv === "string" ? parsed.tv : null,
      ta: typeof parsed.ta === "number" ? parsed.ta : null,
    };
  } catch {
    return null;
  }
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    return false;
  }
  let result = 0;
  for (let i = 0; i < bufA.length; i++) {
    result |= bufA[i]! ^ bufB[i]!;
  }
  return result === 0;
}

export async function createSessionToken(
  username: string,
  secret: string,
  role: AppUserRole = "user",
  terms: { version: string | null; acceptedAt: number | null } | null = null,
  sid: string = crypto.randomUUID()
): Promise<string> {
  const payload: SessionPayload = {
    sub: username,
    role,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
    sid,
    tv: terms?.version ?? null,
    ta: terms?.acceptedAt ?? null,
  };
  const encoded = encodePayload(payload);
  const signature = await signPayload(encoded, secret);
  return `${encoded}.${signature}`;
}

export async function verifySessionToken(
  token: string,
  secret: string
): Promise<SessionPayload | null> {
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) {
    return null;
  }

  const expected = await signPayload(encoded, secret);
  if (!timingSafeEqualStrings(signature, expected)) {
    return null;
  }

  const payload = decodePayload(encoded);
  if (!payload || payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }

  return payload;
}

export function getSessionTokenFromRequest(request: NextRequest): string | null {
  return request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function isAuthenticatedRequest(
  request: NextRequest,
  secret: string
): Promise<boolean> {
  const token = getSessionTokenFromRequest(request);
  if (!token) {
    return false;
  }
  return (await verifySessionToken(token, secret)) !== null;
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
