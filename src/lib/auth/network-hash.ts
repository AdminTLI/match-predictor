import { createHash } from "node:crypto";

export function hashNetworkSignal(
  value: string | null | undefined,
  secret = process.env.AUTH_SECRET ?? "beyondxg-abuse"
): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  return createHash("sha256").update(`${secret}:${raw}`).digest("hex").slice(0, 32);
}

export function coarseUserAgent(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  return raw.slice(0, 180);
}
