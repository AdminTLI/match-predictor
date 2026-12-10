import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { createSessionToken } from "@/lib/auth/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth/config";
import { requireAdmin } from "@/lib/auth/require-session";

const SECRET = "test-admin-auth-secret-value";

function requestWithSession(token: string): NextRequest {
  return new NextRequest("http://localhost/api/admin/sync-status", {
    headers: {
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
    },
  });
}

describe("requireAdmin", () => {
  it("returns 403 for a signed-in user role", async () => {
    const prev = process.env.AUTH_SECRET;
    process.env.AUTH_SECRET = SECRET;
    try {
      const token = await createSessionToken("beta-user", SECRET, "user");
      const result = await requireAdmin(requestWithSession(token));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(403);
      }
    } finally {
      if (prev === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = prev;
    }
  });

  it("allows admin role", async () => {
    const prev = process.env.AUTH_SECRET;
    process.env.AUTH_SECRET = SECRET;
    try {
      const token = await createSessionToken("owner", SECRET, "admin");
      const result = await requireAdmin(requestWithSession(token));
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.session.role).toBe("admin");
      }
    } finally {
      if (prev === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = prev;
    }
  });
});
