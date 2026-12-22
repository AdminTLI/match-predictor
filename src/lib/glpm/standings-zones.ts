import { SM_LEAGUE } from "@/lib/sportmonks/constants";

export type StandingZoneKind =
  | "champions_league"
  | "europa_league"
  | "conference_league"
  | "promotion"
  | "promotion_playoff"
  | "relegation";

export type StandingZoneRange = {
  from: number;
  to: number;
};

export type StandingZonesConfig = {
  championsLeague: StandingZoneRange | null;
  europaLeague: StandingZoneRange | null;
  conferenceLeague: StandingZoneRange | null;
  /** Automatic promotion to the division above (second-tier leagues). */
  promotion: StandingZoneRange | null;
  /** Promotion play-off ranks (second-tier leagues). */
  promotionPlayoff: StandingZoneRange | null;
  /** Automatic relegation places at the bottom of the table. */
  relegationPlaces: number;
};

/**
 * Qualification / relegation bands by SportMonks competition id.
 * European spots follow typical association allocations (not cup-winner
 * adjustments). Play-off ranks (e.g. Eredivisie / Bundesliga 16th) are omitted.
 */
export const GLPM_STANDING_ZONES: Record<number, StandingZonesConfig> = {
  [SM_LEAGUE.PREMIER_LEAGUE]: {
    championsLeague: { from: 1, to: 4 },
    europaLeague: { from: 5, to: 5 },
    conferenceLeague: { from: 6, to: 6 },
    promotion: null,
    promotionPlayoff: null,
    relegationPlaces: 3,
  },
  [SM_LEAGUE.SERIE_A]: {
    championsLeague: { from: 1, to: 4 },
    europaLeague: { from: 5, to: 5 },
    conferenceLeague: { from: 6, to: 6 },
    promotion: null,
    promotionPlayoff: null,
    relegationPlaces: 3,
  },
  [SM_LEAGUE.BUNDESLIGA]: {
    championsLeague: { from: 1, to: 4 },
    europaLeague: { from: 5, to: 5 },
    conferenceLeague: { from: 6, to: 6 },
    promotion: null,
    promotionPlayoff: null,
    relegationPlaces: 2,
  },
  [SM_LEAGUE.EREDIVISIE]: {
    championsLeague: { from: 1, to: 2 },
    europaLeague: { from: 3, to: 3 },
    conferenceLeague: { from: 4, to: 4 },
    promotion: null,
    promotionPlayoff: null,
    relegationPlaces: 2,
  },
  // Championship: 1-2 automatic promotion to Premier League; 3-6 play-offs.
  [SM_LEAGUE.CHAMPIONSHIP]: {
    championsLeague: null,
    europaLeague: null,
    conferenceLeague: null,
    promotion: { from: 1, to: 2 },
    promotionPlayoff: { from: 3, to: 6 },
    relegationPlaces: 3,
  },
  [SM_LEAGUE.LA_LIGA]: {
    championsLeague: { from: 1, to: 4 },
    europaLeague: { from: 5, to: 5 },
    conferenceLeague: { from: 6, to: 6 },
    promotion: null,
    promotionPlayoff: null,
    relegationPlaces: 3,
  },
  [SM_LEAGUE.EKSTRAKLASA]: {
    championsLeague: { from: 1, to: 1 },
    europaLeague: { from: 2, to: 2 },
    conferenceLeague: { from: 3, to: 3 },
    promotion: null,
    promotionPlayoff: null,
    relegationPlaces: 3,
  },
  // Eerste Divisie: champion to Eredivisie; 2-8 nacompetitie play-offs.
  [SM_LEAGUE.EERSTE_DIVISIE]: {
    championsLeague: null,
    europaLeague: null,
    conferenceLeague: null,
    promotion: { from: 1, to: 1 },
    promotionPlayoff: { from: 2, to: 8 },
    relegationPlaces: 0,
  },
};

const ZONES_BY_LEAGUE_NAME: Record<string, StandingZonesConfig> = {
  "Premier League": GLPM_STANDING_ZONES[SM_LEAGUE.PREMIER_LEAGUE]!,
  "Serie A": GLPM_STANDING_ZONES[SM_LEAGUE.SERIE_A]!,
  Bundesliga: GLPM_STANDING_ZONES[SM_LEAGUE.BUNDESLIGA]!,
  Eredivisie: GLPM_STANDING_ZONES[SM_LEAGUE.EREDIVISIE]!,
  Championship: GLPM_STANDING_ZONES[SM_LEAGUE.CHAMPIONSHIP]!,
  "La Liga": GLPM_STANDING_ZONES[SM_LEAGUE.LA_LIGA]!,
  Ekstraklasa: GLPM_STANDING_ZONES[SM_LEAGUE.EKSTRAKLASA]!,
  "Eerste Divisie": GLPM_STANDING_ZONES[SM_LEAGUE.EERSTE_DIVISIE]!,
};

const EMPTY_ZONES: StandingZonesConfig = {
  championsLeague: null,
  europaLeague: null,
  conferenceLeague: null,
  promotion: null,
  promotionPlayoff: null,
  relegationPlaces: 0,
};

const UEFA_ZONE_LABEL: Record<
  Exclude<StandingZoneKind, "promotion" | "promotion_playoff">,
  string
> = {
  champions_league: "UEFA Champions League",
  europa_league: "UEFA Europa League",
  conference_league: "UEFA Conference League",
  relegation: "Relegation",
};

/** Legend / tooltip copy for a standings highlight zone. */
export function standingZoneLabel(
  kind: StandingZoneKind,
  leagueName?: string | null
): string {
  if (kind === "promotion") {
    if (leagueName === "Championship") return "Promotion to Premier League";
    if (leagueName === "Eerste Divisie") return "Promotion to Eredivisie";
    return "Promotion";
  }
  if (kind === "promotion_playoff") return "Promotion play-offs";
  return UEFA_ZONE_LABEL[kind];
}

export function standingZonesForLeague(opts: {
  competitionId?: number | null;
  leagueName?: string | null;
}): StandingZonesConfig {
  if (opts.competitionId != null && GLPM_STANDING_ZONES[opts.competitionId]) {
    return GLPM_STANDING_ZONES[opts.competitionId]!;
  }
  const name = opts.leagueName?.trim();
  if (name && ZONES_BY_LEAGUE_NAME[name]) {
    return ZONES_BY_LEAGUE_NAME[name]!;
  }
  return EMPTY_ZONES;
}

function inRange(rank: number, range: StandingZoneRange | null): boolean {
  if (!range) return false;
  return rank >= range.from && rank <= range.to;
}

/** Resolve the highlight zone for a standings rank (promotion / Europe before relegation). */
export function standingZoneForRank(
  rank: number,
  teamCount: number,
  zones: StandingZonesConfig
): StandingZoneKind | null {
  if (rank <= 0 || teamCount <= 0) return null;
  if (inRange(rank, zones.promotion)) return "promotion";
  if (inRange(rank, zones.promotionPlayoff)) return "promotion_playoff";
  if (inRange(rank, zones.championsLeague)) return "champions_league";
  if (inRange(rank, zones.europaLeague)) return "europa_league";
  if (inRange(rank, zones.conferenceLeague)) return "conference_league";
  if (isRelegationRank(rank, teamCount, zones.relegationPlaces)) {
    return "relegation";
  }
  return null;
}

export function relegationPlacesForCompetition(
  competitionId: number | null | undefined
): number {
  return standingZonesForLeague({ competitionId }).relegationPlaces;
}

/** True when this rank sits in the automatic relegation zone. */
export function isRelegationRank(
  rank: number,
  teamCount: number,
  relegationPlaces: number
): boolean {
  if (relegationPlaces <= 0 || teamCount <= 0 || rank <= 0) return false;
  const places = Math.min(relegationPlaces, teamCount);
  return rank > teamCount - places;
}
