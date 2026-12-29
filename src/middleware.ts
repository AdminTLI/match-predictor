import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { getSessionTokenFromRequest, verifySessionToken } from "@/lib/auth/session";
import { assertLiveSessionEdge } from "@/lib/auth/sessions-edge";
import { sessionHasCurrentTerms } from "@/lib/legal/versions";

const NOINDEX_HEADER = "noindex, nofollow";

const NOINDEX_PUBLIC_PATHS = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/unsubscribe",
  "/confirm-email",
  "/beta/complete",
]);

const PUBLIC_EXACT_PATHS = new Set([
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/unsubscribe",
  "/confirm-email",
  "/beta",
  "/pricing",
  "/features",
  "/methodology",
  "/faq",
  "/about",
  "/compare",
  "/sources",
  "/performance",
  "/glossary",
  "/guides",
  "/tools",
  "/leagues",
  "/terms",
  "/privacy",
  "/disclaimer",
  "/cookies",
  "/api/auth/login",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/unsubscribe",
  "/api/profile/email/confirm",
  "/api/webhooks/stripe",
  "/api/waitlist",
  "/api/beta",
  "/api/signup",
  "/api/beta/complete",
  "/beta/complete",
  "/api/glpm/live-scores",
  "/sitemap.xml",
  "/robots.txt",
  "/opengraph-image",
  "/twitter-image",
  "/manifest.webmanifest",
  "/icon",
  "/apple-icon",
  "/.well-known/security.txt",
]);

const PUBLIC_PREFIXES = [
  "/guides/",
  "/tools/",
  "/leagues/",
  "/legal/download/",
  "/api/cron/",
  "/.well-known/",
] as const;

/** Strip trailing slash except for root so `/home/` cannot bypass allowlists. */
export function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

export function isPublicPath(pathname: string): boolean {
  const path = normalizePathname(pathname);
  if (PUBLIC_EXACT_PATHS.has(path)) {
    return true;
  }
  // Prefix match against the original path so nested marketing pages stay public.
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isDataOpsPath(pathname: string): boolean {
  return pathname.startsWith("/api/soccerdata/");
}

function withNoIndex(response: NextResponse): NextResponse {
  response.headers.set("X-Robots-Tag", NOINDEX_HEADER);
  return response;
}

function denyUnauthenticated(request: NextRequest, pathname: string): NextResponse {
  if (pathname.startsWith("/api/")) {
    return withNoIndex(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/login") {
    const next = `${pathname}${request.nextUrl.search}`;
    loginUrl.searchParams.set("next", next);
  }
  return withNoIndex(NextResponse.redirect(loginUrl));
}

const LEGAL_GATE_EXEMPT_PATHS = new Set([
  "/legal/accept",
  "/api/legal/accept",
  "/api/auth/logout",
  "/api/auth/me",
]);

function denyMissingLegalAccept(request: NextRequest, pathname: string): NextResponse {
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Accept the current Terms of Use to continue.", code: "legal_accept_required" },
      { status: 403 }
    );
  }
  const acceptUrl = new URL("/legal/accept", request.url);
  if (pathname !== "/legal/accept") {
    const next = `${pathname}${request.nextUrl.search}`;
    acceptUrl.searchParams.set("next", next);
  }
  return withNoIndex(NextResponse.redirect(acceptUrl));
}

function denyAuthNotConfigured(request: NextRequest, pathname: string): NextResponse {
  if (pathname.startsWith("/api/")) {
    return withNoIndex(
      NextResponse.json({ error: "Authentication is not configured" }, { status: 503 })
    );
  }

  const loginUrl = new URL("/login", request.url);
  return withNoIndex(NextResponse.redirect(loginUrl));
}

export async function middleware(request: NextRequest) {
  const rawPathname = request.nextUrl.pathname;
  const pathname = normalizePathname(rawPathname);
  const config = getAuthConfig();

  // Public marketing / auth entry points never need a session.
  if (isPublicPath(rawPathname)) {
    const response = NextResponse.next();
    if (NOINDEX_PUBLIC_PATHS.has(pathname)) {
      return withNoIndex(response);
    }
    return response;
  }

  // Fail closed: without AUTH_SECRET the product is locked, not open.
  if (!config) {
    if (
      (pathname.startsWith("/api/cron/") || isDataOpsPath(pathname)) &&
      isCronBearerAuthorized(request)
    ) {
      return NextResponse.next();
    }
    return denyAuthNotConfigured(request, pathname);
  }

  if (isDataOpsPath(pathname) && isCronBearerAuthorized(request)) {
    return NextResponse.next();
  }

  const token = getSessionTokenFromRequest(request);
  const session = token ? await verifySessionToken(token, config.secret) : null;

  if (!session || !(await assertLiveSessionEdge(session))) {
    return denyUnauthenticated(request, pathname);
  }

  if (!LEGAL_GATE_EXEMPT_PATHS.has(pathname) && !sessionHasCurrentTerms(session.tv)) {
    return denyMissingLegalAccept(request, pathname);
  }

  return withNoIndex(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
