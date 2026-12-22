import { COVERAGE_LEAGUES } from "@/lib/marketing/copy";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal/versions";

export const BETA_PATH = "/beta";
export const BETA_PRIVACY_NOTICE_VERSION = PRIVACY_VERSION;
export const BETA_TERMS_VERSION = TERMS_VERSION;

export const BETA_PLATFORMS = [
  { id: "desktop", label: "Desktop" },
  { id: "mobile_web", label: "Mobile web" },
  { id: "api_spreadsheet", label: "API or spreadsheet workflow" },
] as const;

export const BETA_ROLES = [
  { id: "casual_fan", label: "Casual fan following fixtures" },
  { id: "serious_researcher", label: "Serious match researcher" },
  { id: "content_creator", label: "Writer, tipster-alternative, or content creator" },
  { id: "analyst_or_modeler", label: "Analyst or model builder" },
  { id: "developer", label: "Developer or data workflow user" },
  { id: "other", label: "Other" },
] as const;

export const BETA_XG_EXPERIENCE = [
  { id: "new", label: "New to xG and model probabilities" },
  { id: "some", label: "I use xG or fair odds sometimes" },
  { id: "advanced", label: "I already work with models or my own numbers" },
] as const;

export const BETA_WEEKLY_TIME = [
  { id: "under_1h", label: "Under 1 hour" },
  { id: "1_to_3h", label: "1 to 3 hours" },
  { id: "3_to_7h", label: "3 to 7 hours" },
  { id: "over_7h", label: "More than 7 hours" },
] as const;

export const BETA_TOOLS = [
  { id: "fbref", label: "FBref or similar stats sites" },
  { id: "livescore_apps", label: "Sofascore, FotMob, or live-score apps" },
  { id: "bookmaker_sites", label: "Bookmaker sites" },
  { id: "odds_compare", label: "Odds comparison sites" },
  { id: "spreadsheets", label: "Spreadsheets" },
  { id: "other_models", label: "Other prediction or value tools" },
  { id: "none", label: "None of these yet" },
] as const;

export const BETA_MARKETS = [
  { id: "1x2", label: "1X2" },
  { id: "btts", label: "BTTS" },
  { id: "ou", label: "Over / Under" },
  { id: "handicaps", label: "Handicaps" },
  { id: "player_props", label: "Player props" },
  { id: "unsure", label: "Not sure yet" },
] as const;

export const BETA_LEAGUES = COVERAGE_LEAGUES.map((name) => ({
  id: name,
  label: name,
}));

export const BETA_WTP = [
  { id: "unsure", label: "Not sure yet" },
  { id: "under_5", label: "Under €5 / month" },
  { id: "5_to_10", label: "€5 to €10 / month" },
  { id: "10_to_20", label: "€10 to €20 / month" },
  { id: "20_to_40", label: "€20 to €40 / month" },
  { id: "over_40", label: "€40+ / month" },
] as const;

export const BETA_BILLING = [
  { id: "monthly", label: "Monthly" },
  { id: "annual", label: "Annual" },
  { id: "undecided", label: "Undecided" },
] as const;

export const BETA_FEEDBACK = [
  { id: "email_surveys", label: "Short email surveys" },
  { id: "product_feedback", label: "In-product feedback" },
  { id: "interview", label: "Occasional 20-minute call" },
  { id: "none", label: "Invite emails only" },
] as const;

export const BETA_HEARD_FROM = [
  { id: "search", label: "Search" },
  { id: "social", label: "Social media" },
  { id: "friend", label: "Friend or colleague" },
  { id: "community", label: "Football community or forum" },
  { id: "other", label: "Other" },
] as const;

export const BETA_COUNTRIES = [
  "Netherlands",
  "Belgium",
  "Germany",
  "United Kingdom",
  "Ireland",
  "France",
  "Spain",
  "Italy",
  "Portugal",
  "Poland",
  "United States",
  "Canada",
  "Australia",
  "Other EU / EEA",
  "Other",
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type OptionId<T extends readonly { id: string }[]> = T[number]["id"];

export type BetaPlatformId = OptionId<typeof BETA_PLATFORMS>;
export type BetaRoleId = OptionId<typeof BETA_ROLES>;
export type BetaXgExperienceId = OptionId<typeof BETA_XG_EXPERIENCE>;
export type BetaWeeklyTimeId = OptionId<typeof BETA_WEEKLY_TIME>;
export type BetaToolId = OptionId<typeof BETA_TOOLS>;
export type BetaMarketId = OptionId<typeof BETA_MARKETS>;
export type BetaWtpId = OptionId<typeof BETA_WTP>;
export type BetaBillingId = OptionId<typeof BETA_BILLING>;
export type BetaFeedbackId = OptionId<typeof BETA_FEEDBACK>;
export type BetaHeardFromId = OptionId<typeof BETA_HEARD_FROM>;

export type BetaApplicationInput = {
  email: string;
  preferredName: string | null;
  primaryPlatform: BetaPlatformId | null;
  country: string | null;
  role: BetaRoleId | null;
  xgExperience: BetaXgExperienceId | null;
  weeklyResearchTime: BetaWeeklyTimeId | null;
  currentTools: BetaToolId[];
  marketsOfInterest: BetaMarketId[];
  leaguesOfInterest: string[];
  willingnessToPay: BetaWtpId | null;
  preferredBilling: BetaBillingId | null;
  feedbackWillingness: BetaFeedbackId | null;
  heardFrom: BetaHeardFromId | null;
  ageConfirmed: true;
  researchAck: true;
  privacyAck: true;
  termsAck: true;
  marketingOptIn: boolean;
  privacyNoticeVersion: string;
  termsVersion: string;
};

export type BetaParseResult =
  | { ok: true; data: BetaApplicationInput }
  | { ok: false; error: string };

function asTrimmedString(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function asOptionalId<T extends string>(
  value: unknown,
  allowed: readonly T[]
): T | null {
  if (typeof value !== "string" || !value) return null;
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

function asIdList<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  const allowedSet = new Set<string>(allowed);
  const unique = new Set<T>();
  for (const item of value) {
    if (typeof item === "string" && allowedSet.has(item)) {
      unique.add(item as T);
    }
  }
  return [...unique];
}

function idsOf<T extends readonly { id: string }[]>(options: T): T[number]["id"][] {
  return options.map((item) => item.id);
}

export function parseBetaApplication(body: unknown): BetaParseResult {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request." };
  }

  const raw = body as Record<string, unknown>;
  const email = asTrimmedString(raw.email, 254).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "A valid email is required." };
  }

  if (raw.ageConfirmed !== true) {
    return { ok: false, error: "Please confirm you are 18 or older." };
  }
  if (raw.researchAck !== true) {
    return {
      ok: false,
      error: "Please confirm this is a beta request for research software, not betting advice.",
    };
  }
  if (raw.privacyAck !== true) {
    return { ok: false, error: "Please confirm you have read the privacy notice." };
  }
  if (raw.termsAck !== true) {
    return { ok: false, error: "Please agree to the Terms of Use." };
  }

  const preferredName = asTrimmedString(raw.preferredName, 80) || null;
  const countryRaw = asTrimmedString(raw.country, 80);
  const country =
    countryRaw && (BETA_COUNTRIES as readonly string[]).includes(countryRaw) ? countryRaw : null;

  return {
    ok: true,
    data: {
      email,
      preferredName,
      primaryPlatform: asOptionalId(raw.primaryPlatform, idsOf(BETA_PLATFORMS)),
      country,
      role: asOptionalId(raw.role, idsOf(BETA_ROLES)),
      xgExperience: asOptionalId(raw.xgExperience, idsOf(BETA_XG_EXPERIENCE)),
      weeklyResearchTime: asOptionalId(raw.weeklyResearchTime, idsOf(BETA_WEEKLY_TIME)),
      currentTools: asIdList(raw.currentTools, idsOf(BETA_TOOLS)),
      marketsOfInterest: asIdList(raw.marketsOfInterest, idsOf(BETA_MARKETS)),
      leaguesOfInterest: asIdList(raw.leaguesOfInterest, [...COVERAGE_LEAGUES]),
      willingnessToPay: asOptionalId(raw.willingnessToPay, idsOf(BETA_WTP)),
      preferredBilling: asOptionalId(raw.preferredBilling, idsOf(BETA_BILLING)),
      feedbackWillingness: asOptionalId(raw.feedbackWillingness, idsOf(BETA_FEEDBACK)),
      heardFrom: asOptionalId(raw.heardFrom, idsOf(BETA_HEARD_FROM)),
      ageConfirmed: true,
      researchAck: true,
      privacyAck: true,
      termsAck: true,
      marketingOptIn: raw.marketingOptIn === true,
      privacyNoticeVersion: BETA_PRIVACY_NOTICE_VERSION,
      termsVersion: BETA_TERMS_VERSION,
    },
  };
}

export function isBetaHoneypotTriggered(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const trap = (body as Record<string, unknown>).companyWebsite;
  return typeof trap === "string" && trap.trim().length > 0;
}
