export type PricingPlanId = "pulse" | "edge" | "oracle";

export type PricingBilling = "monthly" | "annual";

export type PricingPlan = {
  id: PricingPlanId;
  name: string;
  priceMonthlyEur: number;
  priceLabel: string;
  priceAnnualEur: number;
  priceAnnualLabel: string;
  tagline: string;
  /** Featured / most selected visual emphasis. */
  highlighted?: boolean;
  /** Distinct from highlighted - best value badge. */
  bestValue?: boolean;
  badge?: string | null;
  features: string[];
  cta: string;
};

/** Free trial after profile verification. */
export const PRICING_TRIAL_DAYS = 14;
export const PRICING_INTRO_DAYS = PRICING_TRIAL_DAYS;
export const PRICING_INTRO_PRICE_EUR = 0;
export const PRICING_INTRO_PRICE_LABEL = "Free";

export const PRICING_POST_TRIAL_DISCOUNT_PERCENT = 50;
export const PRICING_POST_TRIAL_DISCOUNT_MONTHS = 3;

/** Annual = 10× monthly (2 months free). */
export const ANNUAL_MONTHS_BILLED = 10;

function formatEur(amount: number): string {
  const fixed = Number.isInteger(amount) ? amount.toFixed(0) : amount.toFixed(2);
  return `€${fixed}`;
}

function annualPrice(monthly: number): number {
  return Math.round(monthly * ANNUAL_MONTHS_BILLED * 100) / 100;
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "pulse",
    name: "Pulse",
    priceMonthlyEur: 14.99,
    priceLabel: formatEur(14.99),
    priceAnnualEur: annualPrice(14.99),
    priceAnnualLabel: formatEur(annualPrice(14.99)),
    tagline: "Scores, teams, match predictions, xG, and tournaments.",
    features: [
      "Home: live scores, fixtures, tables",
      "Teams: club form, squads, stats",
      "Predict: match win probabilities",
      "xG: expected goals league tables",
      "Tournaments: World Cup, Nations League",
    ],
    cta: "Choose Pulse",
  },
  {
    id: "edge",
    name: "Edge",
    priceMonthlyEur: 39.99,
    priceLabel: formatEur(39.99),
    priceAnnualEur: annualPrice(39.99),
    priceAnnualLabel: formatEur(annualPrice(39.99)),
    tagline: "Everything in Pulse, plus value flags on each match.",
    highlighted: true,
    badge: "Most selected",
    features: [
      "Everything in Pulse",
      "Value flags: model odds vs book odds",
    ],
    cta: "Choose Edge",
  },
  {
    id: "oracle",
    name: "Oracle",
    priceMonthlyEur: 99.99,
    priceLabel: formatEur(99.99),
    priceAnnualEur: annualPrice(99.99),
    priceAnnualLabel: formatEur(annualPrice(99.99)),
    tagline: "The full research suite, including weekly value lists and tracking.",
    bestValue: true,
    badge: "Best value",
    features: [
      "Everything in Edge",
      "Value board: weekly edge shortlist",
      "Portfolio: track matches and results",
      "History: saved prediction cards",
      "Home Oracle picks: top model edges",
      "AI chat for match research (soon)",
    ],
    cta: "Choose Oracle",
  },
];

/** Short legal/marketing line for footers. */
export const PRICING_INTRO_DISCLOSURE = `One ${PRICING_TRIAL_DAYS}-day free trial per account after profile verification. After the trial, monthly plans are ${PRICING_POST_TRIAL_DISCOUNT_PERCENT}% off for ${PRICING_POST_TRIAL_DISCOUNT_MONTHS} months. Annual plans are prepaid for the first year, then continue month-to-month.`;

export function getPricingPlan(id: string | null | undefined): PricingPlan | undefined {
  if (!id) return undefined;
  return PRICING_PLANS.find((plan) => plan.id === id);
}

export function planPriceLabel(plan: PricingPlan, billing: PricingBilling): string {
  return billing === "annual" ? plan.priceAnnualLabel : plan.priceLabel;
}

export function planPeriodLabel(billing: PricingBilling): string {
  return billing === "annual" ? "/ year" : "/ month";
}

export function entitlementLabelsForPlan(id: PricingPlanId): string[] {
  return getPricingPlan(id)?.features.filter((f) => !f.startsWith("€")) ?? [];
}
