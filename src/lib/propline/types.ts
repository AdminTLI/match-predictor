/** PropLine odds shapes (the-odds-api compatible + price_decimal). */

export type PropLineOutcome = {
  name: string;
  /** American odds by default. */
  price: number;
  /** Decimal odds when PropLine provides it. */
  price_decimal?: number;
  point?: number;
  description?: string;
  side?: "home" | "away" | "draw" | null;
  team?: string | null;
};

export type PropLineMarket = {
  key: string;
  last_update?: string;
  description?: string;
  /** Canonical team name on team-total markets; null/absent on match totals. */
  team?: string | null;
  outcomes: PropLineOutcome[];
};

export type PropLineBookmaker = {
  key: string;
  title: string;
  last_update?: string;
  markets: PropLineMarket[];
};

export type PropLineEvent = {
  id: string;
  sport_key: string;
  sport_title?: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers?: PropLineBookmaker[];
};

export type TotoSelectedOdds = {
  rowId: string;
  price: number;
  label: string;
};
