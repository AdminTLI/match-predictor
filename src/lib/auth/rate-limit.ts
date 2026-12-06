type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function clientIpFromRequest(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

/**
 * Simple in-memory fixed-window limiter. Fine for single-instance / edge-light
 * abuse resistance; not a distributed WAF.
 */
export function allowRateLimitedRequest(
  key: string,
  opts: { limit: number; windowMs: number }
): boolean {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return true;
  }
  if (existing.count >= opts.limit) {
    return false;
  }
  existing.count += 1;
  return true;
}

/** Test helper: clear buckets between unit tests. */
export function resetRateLimitBucketsForTests(): void {
  buckets.clear();
}
