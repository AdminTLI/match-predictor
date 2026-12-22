/** Published controller identity for legal pages, footer, and JSON-LD. */
export const LEGAL_ENTITY_NAME = "BeyondxG";

export const LEGAL_KVK_NUMBER = "97573337";

export const LEGAL_CITY = "Breda";

export const LEGAL_COUNTRY = "The Netherlands";

export const LEGAL_ADDRESS_LINE = "Breda, The Netherlands";

export const LEGAL_CONTACT_EMAIL = "beyond.xg.support@gmail.com";

export const LEGAL_PRIVACY_EMAIL = LEGAL_CONTACT_EMAIL;

export const LEGAL_GOVERNING_LAW = "the laws of the Netherlands";

export const LEGAL_VENUE =
  "the competent court in the District of Zeeland-West-Brabant, the Netherlands";

export const LEGAL_SUPERVISOR = "Autoriteit Persoonsgegevens";

export const LEGAL_SUPERVISOR_URL = "https://www.autoriteitpersoonsgegevens.nl";

export function legalIdentityLine(): string {
  return `${LEGAL_ENTITY_NAME}, KvK ${LEGAL_KVK_NUMBER}, ${LEGAL_ADDRESS_LINE}`;
}
