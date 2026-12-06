import type { NextRequest } from "next/server";

/**
 * Resolve the ops/cron shared secret. Prefer SYNC_CRON_SECRET, fall back to
 * Vercel's CRON_SECRET so scheduled jobs keep working with one env var.
 *
 * Intentionally reads env directly (no @/lib/config/data-source) so this module
 * stays Edge-safe for middleware.
 */
export function resolveCronSecret(): string | undefined {
  return (
    process.env.SYNC_CRON_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    undefined
  );
}

/**
 * Bearer-only cron authorization. Query-string secrets are rejected so the
 * value cannot leak via logs, Referer, or browser history.
 */
export function isCronBearerAuthorized(
  request: NextRequest | Request
): boolean {
  const secret = resolveCronSecret();
  if (!secret) return false;

  const authHeader = request.headers.get("authorization");
  if (!authHeader) return false;

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) return false;

  return match[1] === secret;
}
