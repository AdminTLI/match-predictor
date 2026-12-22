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

/** Paid intro access after €1 Checkout (not a free trial). */
export const PRICING_INTRO_DAYS = 14;
export const PRICING_INTRO_PRICE_EUR = 1;
export const PRICING_INTRO_PRICE_LABEL = "€1";

/** @deprecated Use PRICING_INTRO_DAYS - kept for any lingering imports. */
export const PRICING_TRIAL_DAYS = PRICING_INTRO_DAYS;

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
    priceMonthlyEur: 4.99,
    priceLabel: formatEur(4.99),
    priceAnnualEur: annualPrice(4.99),
    priceAnnualLabel: formatEur(annualPrice(4.99)),
    tagline: "Live, upcoming, and core predict.",
    features: [
      "Live scores and fixtures",
      "Core /predict",
      "Value board: Kickoff, Match, Selection",
    ],
    cta: "Choose Pulse",
  },
  {
    id: "edge",
    name: "Edge",
    priceMonthlyEur: 29.99,
    priceLabel: formatEur(29.99),
    priceAnnualEur: annualPrice(29.99),
    priceAnnualLabel: formatEur(annualPrice(29.99)),
    tagline: "Value research and match tracking.",
    highlighted: true,
    badge: "Most selected",
    features: [
      "Everything in Pulse",
      "Value on /predict",
      "Full /value board",
      "Track matches",
    ],
    cta: "Choose Edge",
  },
  {
    id: "oracle",
    name: "Oracle",
    priceMonthlyEur: 149.99,
    priceLabel: formatEur(149.99),
    priceAnnualEur: annualPrice(149.99),
    priceAnnualLabel: formatEur(annualPrice(149.99)),
    tagline: "Scores, portfolio, full stack.",
    bestValue: true,
    badge: "Best value",
    features: [
      "Everything in Edge",
      "Overall + Reliability",
      "Portfolio",
      "AI chat (soon)",
    ],
    cta: "Choose Oracle",
  },
];

/** Short legal/marketing line for footers. */
export const PRICING_INTRO_DISCLOSURE = `One intro per person and payment method. Ends after ${PRICING_INTRO_DAYS} days - no auto-renew. Annual plans are prepaid for the first year, then continue month-to-month.`;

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
