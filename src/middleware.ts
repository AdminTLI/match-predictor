import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { isCronBearerAuthorized } from "@/lib/auth/cron-secret";
import { getSessionTokenFromRequest, verifySessionToken } from "@/lib/auth/session";

const PUBLIC_EXACT_PATHS = new Set([
  "/",
  "/login",
  "/signup",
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
  "/api/auth/login",
  "/api/waitlist",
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

function denyUnauthenticated(request: NextRequest, pathname: string): NextResponse {
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/login") {
    const next = `${pathname}${request.nextUrl.search}`;
    loginUrl.searchParams.set("next", next);
  }
  return NextResponse.redirect(loginUrl);
}

function denyAuthNotConfigured(request: NextRequest, pathname: string): NextResponse {
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Authentication is not configured" },
      { status: 503 }
    );
  }

  const loginUrl = new URL("/login", request.url);
  return NextResponse.redirect(loginUrl);
}

export async function middleware(request: NextRequest) {
  const rawPathname = request.nextUrl.pathname;
  const pathname = normalizePathname(rawPathname);
  const config = getAuthConfig();

  // Public marketing / auth entry points never need a session.
  if (isPublicPath(rawPathname)) {
    return NextResponse.next();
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

  if (!session) {
    return denyUnauthenticated(request, pathname);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
