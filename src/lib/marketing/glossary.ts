export type GlossaryTerm = {
  name: string;
  description: string;
};

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    name: "1X2",
    description:
      "The three-way match result market: home win (1), draw (X), or away win (2). BeyondxG derives these probabilities from one score distribution so they sum coherently.",
  },
  {
    name: "BTTS",
    description:
      "Both Teams To Score. Estimated from the same score matrix as 1X2 and totals, not as an unrelated tip.",
  },
  {
    name: "O/U",
    description:
      "Over/Under totals markets (commonly 2.5 goals). Modelled from the full scoreline distribution rather than a separate heuristic.",
  },
  {
    name: "xG",
    description:
      "Expected goals style estimate of chance quality. BeyondxG uses xG-style context to ground team strength reads before expanding into score probabilities.",
  },
  {
    name: "Fair odds",
    description:
      "Decimal prices implied by a model probability: fair odds = 1 ÷ probability. Useful for comparing a research estimate to a bookmaker price.",
  },
  {
    name: "Implied probability",
    description:
      "The probability suggested by a decimal price: implied probability = 1 ÷ odds. Bookmaker prices usually include margin, so implied probabilities across a market often sum above 100%.",
  },
  {
    name: "Edge",
    description:
      "Informational disagreement between model probability and available odds, often expressed as probability × odds − 1. Not a stake order and not a guarantee of profit.",
  },
  {
    name: "Value Opportunities",
    description:
      "BeyondxG research layer that combines model prices, confidence context, and triage language (Flag / Watch / Pass) for entertainment and research only.",
  },
  {
    name: "Calibration",
    description:
      "Whether outcomes land about as often as the model said they would. A well-calibrated 40% call should win near 40% of similar cases over a large sample.",
  },
  {
    name: "Hit rate",
    description:
      "Share of locked model selections that matched the eventual outcome on a defined market and sample. Published as research metrics, not subscriber betting P&L.",
  },
  {
    name: "Poisson model",
    description:
      "A common scoreline model that treats goals as counts around an expected scoring rate. Useful for turning two team xG-style inputs into a full score matrix.",
  },
  {
    name: "CLV",
    description:
      "Closing line value - whether your price beat the market's final pre-kickoff price. Mentioned in research literacy; BeyondxG does not promise CLV.",
  },
];
