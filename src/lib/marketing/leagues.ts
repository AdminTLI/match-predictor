import { COVERAGE_LEAGUES } from "@/lib/marketing/copy";

export type LeagueMarketingPage = {
  slug: string;
  name: (typeof COVERAGE_LEAGUES)[number];
  region: string;
  summary: string;
  researchFocus: string[];
  markets: string[];
};

export const LEAGUE_PAGES: LeagueMarketingPage[] = [
  {
    slug: "premier-league",
    name: "Premier League",
    region: "England",
    summary:
      "High tempo, deep squads, and sharp book coverage make the Premier League a natural fit for probability research. DynamixG frames each card around one coherent score story so 1X2, BTTS, and totals stay consistent.",
    researchFocus: [
      "Form and historical scoring baselines across a long season",
      "Lineup and availability context when feeds provide it",
      "Fair-odds compare against sharp and soft book prices",
    ],
    markets: ["1X2", "BTTS", "O/U", "Handicaps where covered"],
  },
  {
    slug: "eredivisie",
    name: "Eredivisie",
    region: "Netherlands",
    summary:
      "The Eredivisie often mixes open attacking patterns with volatile scorelines. DynamixG keeps club research inside one league hub so Dutch fixtures are priced with local strength context rather than a generic European prior.",
    researchFocus: [
      "Attacking volume and concession rates week to week",
      "Home advantage and mid-table variance",
      "Value Opportunities triage when model and book disagree",
    ],
    markets: ["1X2", "BTTS", "O/U", "Related props where available"],
  },
  {
    slug: "serie-a",
    name: "Serie A",
    region: "Italy",
    summary:
      "Serie A rewards careful reading of chance quality and game state. DynamixG surfaces expected-goals style estimates and market probabilities so you can research Italian fixtures without tipster theatrics.",
    researchFocus: [
      "Chance creation versus finishing variance",
      "Defensive structure and low-block matchups",
      "Calibration-minded reliability metrics on locked baselines",
    ],
    markets: ["1X2", "BTTS", "O/U", "Double chance where modelled"],
  },
  {
    slug: "bundesliga",
    name: "Bundesliga",
    region: "Germany",
    summary:
      "Bundesliga matches frequently produce high event counts. DynamixG turns club context into win probabilities and totals research so German fixtures stay comparable across the slate.",
    researchFocus: [
      "Transition speed and shot volume",
      "Home/away splits inside the season",
      "Fair decimal prices derived from model probabilities",
    ],
    markets: ["1X2", "BTTS", "O/U", "Handicaps where covered"],
  },
  {
    slug: "championship",
    name: "Championship",
    region: "England",
    summary:
      "The Championship is dense, physical, and schedule-heavy. DynamixG keeps English second-tier research league-native so model cards reflect competition strength instead of Premier League priors alone.",
    researchFocus: [
      "Fixture congestion and squad depth signals",
      "Promotion/relegation intensity in market prices",
      "Research-only edge language when books diverge from the model",
    ],
    markets: ["1X2", "BTTS", "O/U"],
  },
  {
    slug: "la-liga",
    name: "La Liga",
    region: "Spain",
    summary:
      "La Liga blends possession sides with compact defensive blocks. DynamixG maps that context into expected goals style outputs and coherent market probabilities for Spanish club fixtures.",
    researchFocus: [
      "Territory control versus chance quality",
      "Away travel and weekend kickoff patterns",
      "Value Opportunities confidence tiers for research triage",
    ],
    markets: ["1X2", "BTTS", "O/U", "Handicaps where covered"],
  },
  {
    slug: "eerste-divisie",
    name: "Eerste Divisie",
    region: "Netherlands",
    summary:
      "Eerste Divisie coverage keeps Dutch second-tier research inside the same product language as the Eredivisie. Estimates remain research-only and are never presented as sure outcomes.",
    researchFocus: [
      "Younger squads and higher score variance",
      "Promotion chase dynamics",
      "Transparent limitations when sample sizes are thinner",
    ],
    markets: ["1X2", "BTTS", "O/U"],
  },
  {
    slug: "ekstraklasa",
    name: "Ekstraklasa",
    region: "Poland",
    summary:
      "Ekstraklasa research benefits from league-specific ratings rather than importing big-five assumptions. DynamixG publishes club probabilities and fair-odds style compare tools under the same research disclaimer.",
    researchFocus: [
      "Local scoring baselines and seasonal form",
      "Weather and match-condition context when available",
      "Locked reliability metrics where baselines exist",
    ],
    markets: ["1X2", "BTTS", "O/U"],
  },
];

export function getLeagueBySlug(slug: string): LeagueMarketingPage | undefined {
  return LEAGUE_PAGES.find((league) => league.slug === slug);
}
