import { NextResponse, type NextRequest } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { requireSession } from "@/lib/auth/require-session";

/**
 * Session cookie OR Bearer cron secret. Used for data-ops routes that middleware
 * already allows via either path.
 */
export async function requireOpsAccess(
  request: NextRequest | Request
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  if (isCronBearerAuthorized(request)) {
    return { ok: true };
  }
  const session = await requireSession(request);
  if (session.ok) return { ok: true };
  return session;
}
