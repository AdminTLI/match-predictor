import type {
  BetSlipItemRow,
  BookmakerRow,
  MatchFollowRow,
  PortfolioPositionRow,
} from "@/lib/portfolio/db";
import { potentialReturn } from "@/lib/portfolio/settle-value-board-row";

export function mapBookmaker(row: BookmakerRow) {
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    isCustom: row.is_custom,
    isEnabled: row.is_enabled,
    sortOrder: row.sort_order,
  };
}

export function mapFollow(row: MatchFollowRow) {
  return {
    id: row.id,
    matchSmId: row.match_sm_id,
    leagueSmId: row.league_sm_id,
    homeTeamName: row.home_team_name,
    awayTeamName: row.away_team_name,
    kickoffAt: row.kickoff_at,
    source: row.source,
    createdAt: row.created_at,
  };
}

export function mapSlipItem(row: BetSlipItemRow) {
  const stake = Number(row.stake);
  const bookOdds = Number(row.book_odds);
  return {
    id: row.id,
    matchSmId: row.match_sm_id,
    leagueSmId: row.league_sm_id,
    homeTeamName: row.home_team_name,
    awayTeamName: row.away_team_name,
    kickoffAt: row.kickoff_at,
    rowId: row.row_id,
    marketLabel: row.market_label,
    family: row.family,
    marketKey: row.market_key,
    bookmakerKey: row.bookmaker_key,
    bookOdds,
    stake,
    potentialReturn: potentialReturn(stake, bookOdds),
    modelProb: row.model_prob != null ? Number(row.model_prob) : null,
    fairOdds: row.fair_odds != null ? Number(row.fair_odds) : null,
    source: row.source,
    updatedAt: row.updated_at,
  };
}

export function mapPosition(row: PortfolioPositionRow) {
  const stake = Number(row.stake);
  const bookOdds = Number(row.book_odds);
  return {
    id: row.id,
    matchSmId: row.match_sm_id,
    leagueSmId: row.league_sm_id,
    homeTeamName: row.home_team_name,
    awayTeamName: row.away_team_name,
    kickoffAt: row.kickoff_at,
    rowId: row.row_id,
    marketLabel: row.market_label,
    family: row.family,
    marketKey: row.market_key,
    bookmakerKey: row.bookmaker_key,
    bookOdds,
    stake,
    potentialReturn: potentialReturn(stake, bookOdds),
    modelProb: row.model_prob != null ? Number(row.model_prob) : null,
    fairOdds: row.fair_odds != null ? Number(row.fair_odds) : null,
    status: row.status,
    homeScore: row.home_score,
    awayScore: row.away_score,
    hit: row.hit,
    pnl: row.pnl != null ? Number(row.pnl) : null,
    settledAt: row.settled_at,
    archivedAt: row.archived_at,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
