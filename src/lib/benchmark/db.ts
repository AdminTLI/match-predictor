import { tryCreateServiceClient } from "@/lib/supabase";

export type UntypedFrom = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped Supabase from()
  from: (table: string) => any;
};

export function benchmarkServiceClient(): UntypedFrom | null {
  const client = tryCreateServiceClient();
  if (!client) return null;
  return client as unknown as UntypedFrom;
}

export type PlatformBenchmarkPickRow = {
  id: string;
  match_sm_id: number;
  league_sm_id: number | null;
  home_team_name: string | null;
  away_team_name: string | null;
  kickoff_at: string | null;
  row_id: string;
  market_label: string;
  family: string | null;
  market_key: string | null;
  bookmaker_key: string;
  book_odds: number;
  stake: number;
  model_prob: number | null;
  fair_odds: number | null;
  ovr_score: number;
  reliability_score: number;
  qualified_at: string;
  status: "open" | "settled" | "void";
  home_score: number | null;
  away_score: number | null;
  hit: boolean | null;
  pnl: number | null;
  settled_at: string | null;
  source: string;
  created_at: string;
  updated_at: string;
};
