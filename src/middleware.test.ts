import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/config";
import { createSessionToken } from "@/lib/auth/session";
import { TERMS_VERSION } from "@/lib/legal/versions";
import { isPublicPath, middleware, normalizePathname } from "./middleware";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

function makeRequest(path: string, opts?: { cookie?: string; auth?: string }) {
  const headers = new Headers();
  if (opts?.cookie) headers.set("cookie", opts.cookie);
  if (opts?.auth) headers.set("authorization", opts.auth);
  return new NextRequest(new URL(`https://example.test${path}`), { headers });
}

describe("middleware path helpers", () => {
  it("normalizes trailing slashes", () => {
    expect(normalizePathname("/")).toBe("/");
    expect(normalizePathname("/home/")).toBe("/home");
  });

  it("keeps marketing public and product private", () => {
    expect(isPublicPath("/")).toBe(true);
    expect(isPublicPath("/pricing")).toBe(true);
    expect(isPublicPath("/guides/foo")).toBe(true);
    expect(isPublicPath("/opengraph-image")).toBe(true);
    expect(isPublicPath("/twitter-image")).toBe(true);
    expect(isPublicPath("/icon")).toBe(true);
    expect(isPublicPath("/apple-icon")).toBe(true);
    expect(isPublicPath("/manifest.webmanifest")).toBe(true);
    expect(isPublicPath("/.well-known/security.txt")).toBe(true);
    expect(isPublicPath("/api/glpm/live-scores")).toBe(true);
    expect(isPublicPath("/beta")).toBe(true);
    expect(isPublicPath("/beta/complete")).toBe(true);
    expect(isPublicPath("/signup")).toBe(true);
    expect(isPublicPath("/forgot-password")).toBe(true);
    expect(isPublicPath("/reset-password")).toBe(true);
    expect(isPublicPath("/unsubscribe")).toBe(true);
    expect(isPublicPath("/confirm-email")).toBe(true);
    expect(isPublicPath("/api/profile/email/confirm")).toBe(true);
    expect(isPublicPath("/api/auth/forgot-password")).toBe(true);
    expect(isPublicPath("/api/auth/reset-password")).toBe(true);
    expect(isPublicPath("/api/unsubscribe")).toBe(true);
    expect(isPublicPath("/api/waitlist")).toBe(true);
    expect(isPublicPath("/api/beta")).toBe(true);
    expect(isPublicPath("/api/beta/complete")).toBe(true);
    expect(isPublicPath("/api/signup")).toBe(true);
    expect(isPublicPath("/cookies")).toBe(true);
    expect(isPublicPath("/legal/download/terms")).toBe(true);
    expect(isPublicPath("/api/webhooks/stripe")).toBe(true);
    expect(isPublicPath("/legal/accept")).toBe(false);
    expect(isPublicPath("/home")).toBe(false);
    expect(isPublicPath("/profile")).toBe(false);
    expect(isPublicPath("/api/profile")).toBe(false);
    expect(isPublicPath("/api/glpm/predict")).toBe(false);
  });
});

describe("middleware fail-closed", () => {
  it("denies product pages when AUTH_SECRET is missing", async () => {
    delete process.env.AUTH_SECRET;
    const res = await middleware(makeRequest("/home"));
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get("location")).toContain("/login");
  });

  it("returns 503 for protected APIs when AUTH_SECRET is missing", async () => {
    delete process.env.AUTH_SECRET;
    const res = await middleware(makeRequest("/api/glpm/predict"));
    expect(res.status).toBe(503);
  });

  it("still allows public marketing without AUTH_SECRET", async () => {
    delete process.env.AUTH_SECRET;
    const res = await middleware(makeRequest("/pricing"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBeNull();
  });

  it("marks public auth pages noindex", async () => {
    delete process.env.AUTH_SECRET;
    const res = await middleware(makeRequest("/login"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("marks gated app redirects noindex", async () => {
    delete process.env.AUTH_SECRET;
    const res = await middleware(makeRequest("/home"));
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });
});

describe("middleware legal gate", () => {
  it("sends users whose acceptance is over 30 days old to /legal/accept", async () => {
    process.env.AUTH_SECRET = "middleware-legal-secret";
    const token = await createSessionToken("tester", process.env.AUTH_SECRET, "user", {
      version: TERMS_VERSION,
      acceptedAt: Math.floor(Date.now() / 1000) - 31 * 24 * 60 * 60,
    });
    const res = await middleware(
      makeRequest("/home", { cookie: `${SESSION_COOKIE_NAME}=${token}` })
    );
    expect(res.headers.get("location")).toContain("/legal/accept");
  });

  it("sends signed-in users without accepted Terms to /legal/accept", async () => {
    process.env.AUTH_SECRET = "middleware-legal-secret";
    const token = await createSessionToken("tester", process.env.AUTH_SECRET, "user", null);
    const res = await middleware(
      makeRequest("/home", { cookie: `${SESSION_COOKIE_NAME}=${token}` })
    );
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get("location")).toContain("/legal/accept");
  });

  it("allows product pages within 30 days of accepting, even after a version bump", async () => {
    process.env.AUTH_SECRET = "middleware-legal-secret";
    const token = await createSessionToken("tester", process.env.AUTH_SECRET, "user", {
      version: "2026-01-01",
      acceptedAt: Math.floor(Date.now() / 1000) - 29 * 24 * 60 * 60,
    });
    const res = await middleware(
      makeRequest("/home", { cookie: `${SESSION_COOKIE_NAME}=${token}` })
    );
    expect(res.status).toBe(200);
  });

  it("lets Stripe webhooks through without a session", async () => {
    process.env.AUTH_SECRET = "middleware-legal-secret";
    const res = await middleware(makeRequest("/api/webhooks/stripe"));
    expect(res.status).toBe(200);
  });

  it("allows /legal/accept after login even before current Terms", async () => {
    process.env.AUTH_SECRET = "middleware-legal-secret";
    const token = await createSessionToken("tester", process.env.AUTH_SECRET, "user", null);
    const res = await middleware(
      makeRequest("/legal/accept", { cookie: `${SESSION_COOKIE_NAME}=${token}` })
    );
    expect(res.status).toBe(200);
  });
});
