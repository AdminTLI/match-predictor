import { SM_LEAGUE } from "@/lib/sportmonks/constants";

/** PropLine base URL - literal for Next.js server env embedding. */
export const PROPLINE_HOST = "https://api.prop-line.com";

/**
 * Soft daily request budget under PropLine free tier (1,000/day).
 * Cron uses 5 slots × 7 leagues = 35 calls/day (Toto + Pinnacle in one
 * request per league); headroom for retries. Ekstraklasa uses HTML upload.
 */
export const PROPLINE_DAILY_LIMIT = 80;

/** Cache TTL between warm slots (~4h). Board reads DB only. */
export const PROPLINE_CACHE_TTL_MS = 3 * 60 * 60 * 1000;

/**
 * UTC hours when the warm cron spends PropLine quota.
 * 5 slots × 7 leagues = 35 calls/day (well under 1,000).
 */
export const PROPLINE_WARM_UTC_HOURS = [6, 10, 14, 17, 20] as const;

/** Look ahead this many hours for the weekly board / warm window. */
export const PROPLINE_LOOKAHEAD_HOURS = 7 * 24;

export const PROPLINE_BOOK_TOTO = "toto" as const;
export const PROPLINE_BOOK_PINNACLE = "pinnacle" as const;

/** @deprecated Prefer PROPLINE_BOOK_TOTO. */
export const PROPLINE_BOOKMAKER = PROPLINE_BOOK_TOTO;

/**
 * One bulk call per league: Toto core markets + Pinnacle AH/EH (/ DC) fill.
 * When Toto is absent (Eerste Divisie), Pinnacle core markets fill too; totals
 * mapping de-dupes PropLine's multiple same-line markets.
 * Still a single PropLine credit per league.
 */
export const PROPLINE_BOOKMAKERS = [
  PROPLINE_BOOK_TOTO,
  PROPLINE_BOOK_PINNACLE,
].join(",");

/**
 * Markets requested in one bulk call per league.
 * Toto usually returns h2h/totals/BTTS/DC; Pinnacle supplies spreads + EH.
 */
export const PROPLINE_TOTO_MARKETS = [
  "h2h",
  "spreads",
  "totals",
  "both_teams_to_score",
  "double_chance",
  "european_handicap",
  "total_shots",
  "total_shots_on_target",
  "team_shots",
  "team_shots_on_target",
].join(",");

/** Alias kept for callers that already import the markets constant. */
export const PROPLINE_BOARD_MARKETS = PROPLINE_TOTO_MARKETS;

/** PropLine sport keys for GLPM leagues with Toto/Pinnacle coverage. */
export const PROPLINE_SPORT_BY_LEAGUE_SM_ID: Record<number, string> = {
  [SM_LEAGUE.PREMIER_LEAGUE]: "soccer_epl",
  [SM_LEAGUE.EREDIVISIE]: "soccer_eredivisie",
  [SM_LEAGUE.BUNDESLIGA]: "soccer_bundesliga",
  [SM_LEAGUE.SERIE_A]: "soccer_serie_a",
  [SM_LEAGUE.CHAMPIONSHIP]: "soccer_championship",
  [SM_LEAGUE.LA_LIGA]: "soccer_la_liga",
  [SM_LEAGUE.EERSTE_DIVISIE]: "soccer_netherlands_eerste_divisie",
};

export const PROPLINE_SPORT_KEYS = Object.values(PROPLINE_SPORT_BY_LEAGUE_SM_ID);

export function proplineSportForLeagueSmId(leagueSmId: number): string | null {
  return PROPLINE_SPORT_BY_LEAGUE_SM_ID[leagueSmId] ?? null;
}

export function leagueSmIdForProplineSport(sportKey: string): number | null {
  for (const [id, key] of Object.entries(PROPLINE_SPORT_BY_LEAGUE_SM_ID)) {
    if (key === sportKey) return Number(id);
  }
  return null;
}

export function isProplineWarmHour(utcHour: number): boolean {
  return (PROPLINE_WARM_UTC_HOURS as readonly number[]).includes(utcHour);
}

/** Match O/U lines we map onto Value Opportunities. */
export const PROPLINE_OU_LINES = [0.5, 1.5, 2.5, 3.5] as const;
/** Asian handicap home lines we map. */
export const PROPLINE_AH_LINES = [-1.5, -0.5, 0.5, 1.5] as const;
/** Team total lines we map. */
export const PROPLINE_TT_LINES = [0.5, 1.5, 2.5] as const;
