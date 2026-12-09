export const BRAND_NAME = "BeyondxG";

export const BRAND_SITE_ORIGIN = "https://beyondxg.com";

export const BRAND_TAGLINE =
  "Win probabilities, expected goals, and match insights built from form, lineups, weather, and historical results.";

export const BRAND_HERO_EYEBROW = "Beyond expected goals";

export const BRAND_HERO_SUBTITLE =
  "Generate win probabilities, expected goals, and match stat estimates with advanced form models and live context.";

export const BRAND_CONTACT_EMAIL = "info@tradelinkinternational.nl";

/** Page title segment only - root layout appends `| ${BRAND_NAME}` once. */
export function brandPageTitle(page: string): string {
  return page;
}
