export const BRAND_NAME = "BeyondxG";

/** Production host that returns 200. Apex `beyondxg.com` 308s here. */
export const BRAND_SITE_ORIGIN = "https://www.beyondxg.com";

/** Keep sitemap, canonicals, and billing return URLs on the host that serves 200. */
export function canonicalizePublicOrigin(origin: string): string {
  const trimmed = origin.trim().replace(/\/$/, "");
  try {
    const url = new URL(trimmed);
    if (url.hostname === "beyondxg.com") {
      url.hostname = "www.beyondxg.com";
    }
    return url.origin;
  } catch {
    return trimmed;
  }
}

export const BRAND_TAGLINE =
  "Win probabilities, expected goals, and match insights built from form, lineups, weather, and historical results.";

export const BRAND_HERO_EYEBROW = "Beyond expected goals";

export const BRAND_HERO_SUBTITLE =
  "Generate win probabilities, expected goals, and match stat estimates with advanced form models and live context.";

export const BRAND_CONTACT_EMAIL = "support@beyondxg.com";

/** Ensure the first visible word starts with a capital letter. */
export function capitalizeTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Page title segment only - root layout appends `| ${BRAND_NAME}` once.
 * Nested pages should lead with the unique query, for example `Expected goals calculator | BeyondxG`.
 */
export function brandPageTitle(page: string, section?: string): string {
  const pagePart = capitalizeTitle(page);
  if (!section?.trim()) return pagePart;
  return `${capitalizeTitle(section)} - ${pagePart}`;
}
