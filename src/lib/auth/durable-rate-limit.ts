import {
  allowRateLimitedRequest,
  clientIpFromRequest,
} from "@/lib/auth/rate-limit";
import { tryCreateServiceClient } from "@/lib/supabase";

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSec: number;
};

export async function allowDurableRateLimit(
  key: string,
  opts: { limit: number; windowMs: number }
): Promise<RateLimitResult> {
  const memoryOk = allowRateLimitedRequest(key, opts);
  const client = tryCreateServiceClient();
  if (!client) {
    return {
      allowed: memoryOk,
      retryAfterSec: memoryOk ? 0 : Math.ceil(opts.windowMs / 1000),
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = client as any;
  const now = Date.now();
  const { data } = await db
    .from("api_rate_limits")
    .select("hit_count,reset_at")
    .eq("bucket_key", key)
    .maybeSingle();

  const resetAt = data?.reset_at ? new Date(data.reset_at).getTime() : 0;
  if (!data || !Number.isFinite(resetAt) || resetAt <= now) {
    const nextReset = new Date(now + opts.windowMs).toISOString();
    const { error } = await db.from("api_rate_limits").upsert({
      bucket_key: key,
      hit_count: 1,
      reset_at: nextReset,
    });
    if (error) {
      console.warn("[rate-limit] durable upsert failed", error.message);
      return {
        allowed: memoryOk,
        retryAfterSec: memoryOk ? 0 : Math.ceil(opts.windowMs / 1000),
      };
    }
    return { allowed: memoryOk, retryAfterSec: 0 };
  }

  const count = Number(data.hit_count) || 0;
  if (count >= opts.limit || !memoryOk) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((resetAt - now) / 1000)),
    };
  }

  const { error } = await db
    .from("api_rate_limits")
    .update({ hit_count: count + 1 })
    .eq("bucket_key", key);
  if (error) {
    console.warn("[rate-limit] durable increment failed", error.message);
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function rateLimitKey(scope: string, request: Request, user?: string | null): string {
  const who = user?.trim() || clientIpFromRequest(request);
  return `${scope}:${who}`;
}
