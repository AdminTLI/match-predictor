/** Bump a version when that document changes in a material way. */
export const TERMS_VERSION = "2026-12-24";
export const PRIVACY_VERSION = "2026-12-24";
export const DISCLAIMER_VERSION = "2026-12-23";
export const COOKIES_VERSION = "2026-12-23";

export const LEGAL_DOCUMENT_VERSIONS = {
  terms: TERMS_VERSION,
  privacy: PRIVACY_VERSION,
  disclaimer: DISCLAIMER_VERSION,
  cookies: COOKIES_VERSION,
} as const;

export type LegalDocumentSlug = keyof typeof LEGAL_DOCUMENT_VERSIONS;

export function currentLegalVersions() {
  return {
    termsVersion: TERMS_VERSION,
    privacyVersion: PRIVACY_VERSION,
    disclaimerVersion: DISCLAIMER_VERSION,
    cookiesVersion: COOKIES_VERSION,
  };
}

export function sessionHasCurrentTerms(termsVersion: string | null | undefined): boolean {
  return termsVersion === TERMS_VERSION;
}
