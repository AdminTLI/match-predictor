import { cache } from "react";
import { cookies } from "next/headers";
import { getAuthConfig, SESSION_COOKIE_NAME } from "@/lib/auth/config";
import {
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth/session";
import { assertLiveSession } from "@/lib/auth/sessions";

/**
 * Read and verify the mp_session cookie in a Server Component / layout.
 * Returns null when auth is unconfigured, cookie missing, or token invalid.
 * Deduped per request: the page and the site footer both need it.
 */
export const getServerSession = cache(async (): Promise<SessionPayload | null> => {
  const config = getAuthConfig();
  if (!config) return null;

  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await verifySessionToken(token, config.secret);
  if (!session) return null;
  if (!(await assertLiveSession(session))) return null;
  return session;
});

export async function requireAdminSession(): Promise<SessionPayload | null> {
  const session = await getServerSession();
  if (!session || session.role !== "admin") return null;
  return session;
}
