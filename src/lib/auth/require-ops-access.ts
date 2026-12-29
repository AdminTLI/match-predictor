import { NextResponse, type NextRequest } from "next/server";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { requireAdmin } from "@/lib/auth/require-session";

/**
 * Admin session OR Bearer cron secret. Regular user sessions cannot run data-ops.
 */
export async function requireOpsAccess(
  request: NextRequest | Request
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  if (isCronBearerAuthorized(request)) {
    return { ok: true };
  }
  return requireAdmin(request);
}
