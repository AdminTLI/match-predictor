import { canonicalizePublicOrigin } from "@/lib/brand";

/** Canonical public origin for links that leave the inbox. */
export const EMAIL_SITE_ORIGIN = "https://www.beyondxg.com";

export const EMAIL_INSTAGRAM_URL = "https://www.instagram.com/beyond.xg/";

export const EMAIL_SUPPORT_MAILTO = "mailto:support@beyondxg.com";

export function getEmailSiteOrigin(): string {
  const explicit =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || process.env.SITE_URL?.trim();
  if (explicit) return canonicalizePublicOrigin(explicit);
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    return EMAIL_SITE_ORIGIN;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/$/, "")}`;
  }
  return "http://localhost:3000";
}

export function emailAbsoluteUrl(pathname: string, origin = getEmailSiteOrigin()): string {
  const base = origin.replace(/\/$/, "");
  if (!pathname || pathname === "/") return base;
  return `${base}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

export function productionEmailUrl(pathname: string): string {
  return emailAbsoluteUrl(pathname, EMAIL_SITE_ORIGIN);
}
