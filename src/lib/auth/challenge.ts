import { clientIpFromRequest } from "@/lib/auth/rate-limit";

const FAILURE_WINDOW_MS = 15 * 60_000;
const FAILURE_THRESHOLD = 3;

type FailureBucket = { count: number; resetAt: number };
const failureCounts = new Map<string, FailureBucket>();

export function loginFailureKey(request: Request): string {
  return `login-fail:${clientIpFromRequest(request)}`;
}

export function betaFailureKey(request: Request): string {
  return `beta-fail:${clientIpFromRequest(request)}`;
}

export function challengeRequired(key: string): boolean {
  if (turnstileConfigured()) return true;
  const existing = failureCounts.get(key);
  if (!existing || existing.resetAt < Date.now()) return false;
  return existing.count >= FAILURE_THRESHOLD;
}

export function noteChallengeFailure(key: string): number {
  const now = Date.now();
  const existing = failureCounts.get(key);
  if (!existing || existing.resetAt < now) {
    failureCounts.set(key, { count: 1, resetAt: now + FAILURE_WINDOW_MS });
    return 1;
  }
  existing.count += 1;
  return existing.count;
}

export function resetChallengeFailuresForTests(): void {
  failureCounts.clear();
}

export function turnstileConfigured(): boolean {
  return Boolean(
    process.env.TURNSTILE_SECRET_KEY?.trim() &&
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  );
}

export async function verifyFormChallenge(input: {
  required: boolean;
  humanAck?: unknown;
  turnstileToken?: unknown;
  ip: string;
}): Promise<boolean> {
  if (!input.required) return true;
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (secret) {
    const token = typeof input.turnstileToken === "string" ? input.turnstileToken : "";
    if (!token) return false;
    try {
      const body = new URLSearchParams({
        secret,
        response: token,
        remoteip: input.ip,
      });
      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body,
      });
      const data = (await res.json()) as { success?: boolean };
      return Boolean(data.success);
    } catch {
      return false;
    }
  }
  return input.humanAck === true;
}
