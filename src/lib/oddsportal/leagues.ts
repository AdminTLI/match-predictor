import {
  SM_LEAGUE,
  SM_SEASON_2025_26,
  SM_SEASON_2026_27,
} from "@/lib/sportmonks/constants";
import { ODDS_SPORT_BY_LEAGUE_SM_ID } from "@/lib/odds-api/config";

export type OddsPortalLeagueConfig = {
  slug: string;
  label: string;
  resultsUrl: string;
  leagueSmId: number;
  sportKey: string;
  seasonIds: number[];
  /** OddsPortal tournament-name values (lowercase) treated as this league. */
  tournamentNames: string[];
};

export const ODDSPORTAL_LEAGUES: OddsPortalLeagueConfig[] = [
  {
    slug: "premier-league",
    label: "Premier League",
    resultsUrl:
      "https://www.oddsportal.com/football/england/premier-league/results/",
    leagueSmId: SM_LEAGUE.PREMIER_LEAGUE,
    sportKey: ODDS_SPORT_BY_LEAGUE_SM_ID[SM_LEAGUE.PREMIER_LEAGUE]!,
    seasonIds: [
      SM_SEASON_2026_27.PREMIER_LEAGUE,
      SM_SEASON_2025_26.PREMIER_LEAGUE,
    ],
    tournamentNames: ["premier league"],
  },
  {
    slug: "laliga",
    label: "La Liga",
    resultsUrl: "https://www.oddsportal.com/football/spain/laliga/results/",
    leagueSmId: SM_LEAGUE.LA_LIGA,
    sportKey: ODDS_SPORT_BY_LEAGUE_SM_ID[SM_LEAGUE.LA_LIGA]!,
    seasonIds: [SM_SEASON_2026_27.LA_LIGA, SM_SEASON_2025_26.LA_LIGA],
    tournamentNames: ["laliga", "la liga", "laliga ea sports"],
  },
  {
    slug: "serie-a",
    label: "Serie A",
    resultsUrl: "https://www.oddsportal.com/football/italy/serie-a/results/",
    leagueSmId: SM_LEAGUE.SERIE_A,
    sportKey: ODDS_SPORT_BY_LEAGUE_SM_ID[SM_LEAGUE.SERIE_A]!,
    seasonIds: [SM_SEASON_2026_27.SERIE_A, SM_SEASON_2025_26.SERIE_A],
    tournamentNames: ["serie a"],
  },
  {
    slug: "bundesliga",
    label: "Bundesliga",
    resultsUrl:
      "https://www.oddsportal.com/football/germany/bundesliga/results/",
    leagueSmId: SM_LEAGUE.BUNDESLIGA,
    sportKey: ODDS_SPORT_BY_LEAGUE_SM_ID[SM_LEAGUE.BUNDESLIGA]!,
    seasonIds: [SM_SEASON_2026_27.BUNDESLIGA, SM_SEASON_2025_26.BUNDESLIGA],
    tournamentNames: ["bundesliga"],
  },
  {
    slug: "championship",
    label: "Championship",
    resultsUrl:
      "https://www.oddsportal.com/football/england/championship/results/",
    leagueSmId: SM_LEAGUE.CHAMPIONSHIP,
    sportKey: ODDS_SPORT_BY_LEAGUE_SM_ID[SM_LEAGUE.CHAMPIONSHIP]!,
    seasonIds: [
      SM_SEASON_2026_27.CHAMPIONSHIP,
      SM_SEASON_2025_26.CHAMPIONSHIP,
    ],
    tournamentNames: ["championship"],
  },
  {
    slug: "eredivisie",
    label: "Eredivisie",
    resultsUrl:
      "https://www.oddsportal.com/football/netherlands/eredivisie/results/",
    leagueSmId: SM_LEAGUE.EREDIVISIE,
    sportKey: ODDS_SPORT_BY_LEAGUE_SM_ID[SM_LEAGUE.EREDIVISIE]!,
    seasonIds: [SM_SEASON_2026_27.EREDIVISIE, SM_SEASON_2025_26.EREDIVISIE],
    tournamentNames: ["eredivisie"],
  },
  {
    slug: "eerste-divisie",
    label: "Eerste Divisie",
    resultsUrl:
      "https://www.oddsportal.com/football/netherlands/eerste-divisie/results/",
    leagueSmId: SM_LEAGUE.EERSTE_DIVISIE,
    sportKey: ODDS_SPORT_BY_LEAGUE_SM_ID[SM_LEAGUE.EERSTE_DIVISIE]!,
    seasonIds: [
      SM_SEASON_2026_27.EERSTE_DIVISIE,
      SM_SEASON_2025_26.EERSTE_DIVISIE,
    ],
    tournamentNames: ["eerste divisie"],
  },
  {
    slug: "ekstraklasa",
    label: "Ekstraklasa",
    resultsUrl:
      "https://www.oddsportal.com/football/poland/ekstraklasa/results/",
    leagueSmId: SM_LEAGUE.EKSTRAKLASA,
    sportKey: "soccer_poland_ekstraklasa",
    seasonIds: [SM_SEASON_2026_27.EKSTRAKLASA, SM_SEASON_2025_26.EKSTRAKLASA],
    tournamentNames: ["ekstraklasa"],
  },
];

export function oddsPortalLeagueBySlug(
  slug: string
): OddsPortalLeagueConfig | undefined {
  return ODDSPORTAL_LEAGUES.find((l) => l.slug === slug);
}
