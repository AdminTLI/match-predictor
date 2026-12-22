import { clientIpFromRequest } from "@/lib/auth/rate-limit";
import { hashNetworkSignal } from "@/lib/auth/network-hash";
import { tryCreateServiceClient } from "@/lib/supabase";

const recentHits = new Map<string, number[]>();

function noteBurst(username: string, route: string): string | null {
  const key = `${username}:${route}`;
  const now = Date.now();
  const windowMs = 10 * 60_000;
  const hits = (recentHits.get(key) ?? []).filter((ts) => now - ts < windowMs);
  hits.push(now);
  recentHits.set(key, hits);
  if (route.includes("value-board") && hits.length >= 80) {
    return "value_board_burst";
  }
  if (route.includes("predict") && hits.length >= 60) {
    return "predict_burst";
  }
  return null;
}

export async function logApiAccess(input: {
  request: Request;
  username?: string | null;
  route: string;
  status: number;
}): Promise<void> {
  const username = input.username?.trim() || null;
  const flag = username ? noteBurst(username, input.route) : null;
  if (flag) {
    console.warn(`[abuse] ${flag} user=${username} route=${input.route}`);
  }

  const client = tryCreateServiceClient();
  if (!client) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (client as any).from("api_access_events").insert({
    username,
    route: input.route,
    status: input.status,
    ip_hash: hashNetworkSignal(clientIpFromRequest(input.request)),
    flag,
  });
  if (error) {
    console.warn("[abuse] access log failed", error.message);
  }
}
