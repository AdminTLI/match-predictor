export type PortfolioBookmaker = {
  id: string;
  key: string;
  label: string;
  isCustom: boolean;
  isEnabled: boolean;
  sortOrder: number;
};

export type PortfolioFollow = {
  id: string;
  matchSmId: number;
  leagueSmId: number | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  kickoffAt: string | null;
  source: string;
  createdAt: string;
};

export type PortfolioSlipItem = {
  id: string;
  matchSmId: number;
  leagueSmId: number | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  kickoffAt: string | null;
  rowId: string;
  marketLabel: string;
  family: string | null;
  marketKey: string | null;
  bookmakerKey: string;
  bookOdds: number;
  stake: number;
  potentialReturn: number;
  modelProb: number | null;
  fairOdds: number | null;
  source: string;
  updatedAt: string;
};

export type PortfolioPosition = {
  id: string;
  matchSmId: number;
  leagueSmId: number | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  kickoffAt: string | null;
  rowId: string;
  marketLabel: string;
  family: string | null;
  marketKey: string | null;
  bookmakerKey: string;
  bookOdds: number;
  stake: number;
  potentialReturn: number;
  modelProb: number | null;
  fairOdds: number | null;
  status: "open" | "settled" | "void" | "archived";
  homeScore: number | null;
  awayScore: number | null;
  hit: boolean | null;
  pnl: number | null;
  settledAt: string | null;
  archivedAt: string | null;
  source: string;
  createdAt: string;
  updatedAt: string;
};

export type AddSlipInput = {
  matchSmId: number;
  leagueSmId?: number | null;
  homeTeamName?: string | null;
  awayTeamName?: string | null;
  kickoffAt?: string | null;
  rowId: string;
  marketLabel: string;
  family?: string | null;
  marketKey?: string | null;
  bookmakerKey?: string;
  bookOdds: number;
  stake?: number;
  modelProb?: number | null;
  fairOdds?: number | null;
  source?: string;
};

export type FollowMatchInput = {
  matchSmId: number;
  leagueSmId?: number | null;
  homeTeamName?: string | null;
  awayTeamName?: string | null;
  kickoffAt?: string | null;
  source?: string;
};
