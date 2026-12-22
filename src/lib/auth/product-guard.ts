import { NextResponse } from "next/server";
import { allowDurableRateLimit, rateLimitKey } from "@/lib/auth/durable-rate-limit";
import { requireSession, type SessionOk } from "@/lib/auth/require-session";
import { entitlementsForSession } from "@/lib/billing/session-entitlements";
import type { EntitlementFeatures, UserEntitlements } from "@/lib/billing/types";
import { unpaidProductApiDenial } from "@/lib/billing/unpaid-gate";
import { logApiAccess } from "@/lib/security/access-log";

export type ProductGuardOk = SessionOk & { entitlements: UserEntitlements };
export type ProductGuardDenied = { ok: false; response: NextResponse };

export async function guardProductApi(
  request: Request,
  opts: {
    route: string;
    limit: number;
    windowMs: number;
    feature?: keyof EntitlementFeatures;
    allowUnpaidPartial?: boolean;
  }
): Promise<ProductGuardOk | ProductGuardDenied> {
  const auth = await requireSession(request);
  if (!auth.ok) {
    void logApiAccess({ request, route: opts.route, status: 401 });
    return auth;
  }

  const limited = await allowDurableRateLimit(
    rateLimitKey(opts.route, request, auth.session.sub),
    { limit: opts.limit, windowMs: opts.windowMs }
  );
  if (!limited.allowed) {
    const response = NextResponse.json(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
    );
    void logApiAccess({
      request,
      username: auth.session.sub,
      route: opts.route,
      status: 429,
    });
    return { ok: false, response };
  }

  const entitlements = await entitlementsForSession(auth.session);
  if (!entitlements) {
    const response = NextResponse.json(
      { error: "Unable to resolve entitlements." },
      { status: 503 }
    );
    void logApiAccess({
      request,
      username: auth.session.sub,
      route: opts.route,
      status: 503,
    });
    return { ok: false, response };
  }

  const unpaid = unpaidProductApiDenial(entitlements);
  if (unpaid) {
    const response = NextResponse.json(
      { error: unpaid.error, code: unpaid.code },
      { status: unpaid.status }
    );
    void logApiAccess({
      request,
      username: auth.session.sub,
      route: opts.route,
      status: 402,
    });
    return { ok: false, response };
  }

  if (opts.feature && !entitlements.features[opts.feature] && !opts.allowUnpaidPartial) {
    const response = NextResponse.json(
      { error: "Upgrade required for this feature.", code: "upgrade_required" },
      { status: 403 }
    );
    void logApiAccess({
      request,
      username: auth.session.sub,
      route: opts.route,
      status: 403,
    });
    return { ok: false, response };
  }

  void logApiAccess({
    request,
    username: auth.session.sub,
    route: opts.route,
    status: 200,
  });
  return { ok: true, session: auth.session, entitlements };
}
