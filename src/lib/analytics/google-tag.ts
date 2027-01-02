/** Public Google tag ID from Analytics: Set up a Google tag. */
export const GOOGLE_TAG_ID =
  process.env.NEXT_PUBLIC_GOOGLE_TAG_ID?.trim() || "GTM-5WZZ6VCN";

export const ANALYTICS_CONSENT_STORAGE_KEY = "beyondxg-analytics-consent";

export const COOKIE_SETTINGS_EVENT = "beyondxg:cookie-settings";

export type AnalyticsConsent = "granted" | "denied";

export function parseAnalyticsConsent(value: string | null | undefined): AnalyticsConsent | null {
  return value === "granted" || value === "denied" ? value : null;
}

export function readAnalyticsConsent(): AnalyticsConsent | null {
  if (typeof window === "undefined") return null;
  try {
    return parseAnalyticsConsent(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeAnalyticsConsent(consent: AnalyticsConsent) {
  window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, consent);
}

export function applyAnalyticsConsent(consent: AnalyticsConsent) {
  window.dataLayer = window.dataLayer || [];
  const gtag =
    window.gtag ??
    function gtag() {
      // Google's queue expects the Arguments object, not a rest array.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
  window.gtag = gtag;
  gtag("consent", "update", {
    analytics_storage: consent,
  });
  if (consent === "denied") {
    clearGoogleAnalyticsCookies();
  }
}

export function clearGoogleAnalyticsCookies() {
  if (typeof document === "undefined") return;
  const names = document.cookie
    .split(";")
    .map((part) => part.split("=")[0]?.trim())
    .filter((name): name is string => Boolean(name));
  const hostname = window.location.hostname;
  const domains = [undefined, hostname, `.${hostname}`];
  if (hostname.startsWith("www.")) {
    domains.push(`.${hostname.slice(4)}`);
  }

  for (const name of names) {
    if (!isGoogleAnalyticsCookie(name)) continue;
    for (const domain of domains) {
      const domainPart = domain ? `; domain=${domain}` : "";
      document.cookie = `${name}=; Max-Age=0; path=/${domainPart}`;
    }
  }
}

export function isGoogleAnalyticsCookie(name: string): boolean {
  return (
    name === "_ga" ||
    name === "_gid" ||
    name === "_gat" ||
    name.startsWith("_ga_") ||
    name.startsWith("_gat_") ||
    name.startsWith("_gcl_")
  );
}

/**
 * Consent Mode defaults stay denied until the visitor accepts analytics.
 * Returning visitors who already accepted get analytics_storage granted
 * before the first config hit.
 */
export function buildGoogleTagInitScript(tagId = GOOGLE_TAG_ID): string {
  const storageKey = JSON.stringify(ANALYTICS_CONSENT_STORAGE_KEY);
  const id = JSON.stringify(tagId);
  return `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied'
});
try {
  if (localStorage.getItem(${storageKey}) === 'granted') {
    gtag('consent', 'update', { analytics_storage: 'granted' });
  }
} catch (e) {}
gtag('js', new Date());
gtag('config', ${id});
`.trim();
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}
