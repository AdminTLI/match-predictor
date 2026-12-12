import type { SupabaseClient } from "@supabase/supabase-js";
import { tryCreateServiceClient } from "@/lib/supabase";
import {
  NL_BOOKMAKER_PRESETS,
  customBookmakerKey,
  isPresetBookmakerKey,
} from "@/lib/portfolio/bookmakers";

export type UntypedFrom = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped Supabase from()
  from: (table: string) => any;
};

export function portfolioServiceClient(): UntypedFrom | null {
  const client = tryCreateServiceClient();
  if (!client) return null;
  return client as unknown as UntypedFrom;
}

export type BookmakerRow = {
  id: string;
  user_id: string;
  key: string;
  label: string;
  is_custom: boolean;
  is_enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type MatchFollowRow = {
  id: string;
  user_id: string;
  match_sm_id: number;
  league_sm_id: number | null;
  home_team_name: string | null;
  away_team_name: string | null;
  kickoff_at: string | null;
  source: string;
  created_at: string;
};

export type BetSlipItemRow = {
  id: string;
  user_id: string;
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
  source: string;
  created_at: string;
  updated_at: string;
};

export type PortfolioPositionRow = {
  id: string;
  user_id: string | null;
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
  status: "open" | "settled" | "void" | "archived";
  home_score: number | null;
  away_score: number | null;
  hit: boolean | null;
  pnl: number | null;
  settled_at: string | null;
  archived_at: string | null;
  anonymized_at: string | null;
  source: string;
  created_at: string;
  updated_at: string;
};

/** Ensure NL presets exist as enabled rows for the user. */
export async function ensureDefaultBookmakers(
  client: UntypedFrom,
  userId: string
): Promise<BookmakerRow[]> {
  const { data: existing, error } = await client
    .from("user_bookmakers")
    .select("*")
    .eq("user_id", userId);

  if (error) throw new Error(error.message);

  const rows = (existing ?? []) as BookmakerRow[];
  const have = new Set(rows.map((r) => r.key));
  const missing = NL_BOOKMAKER_PRESETS.filter((p) => !have.has(p.key));

  if (missing.length) {
    const inserts = missing.map((p) => ({
      user_id: userId,
      key: p.key,
      label: p.label,
      is_custom: false,
      is_enabled: true,
      sort_order: p.sortOrder,
    }));
    const { error: insertError } = await client.from("user_bookmakers").insert(inserts);
    if (insertError) throw new Error(insertError.message);
  }

  const { data: refreshed, error: refreshError } = await client
    .from("user_bookmakers")
    .select("*")
    .eq("user_id", userId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (refreshError) throw new Error(refreshError.message);
  return (refreshed ?? []) as BookmakerRow[];
}

export async function addCustomBookmaker(
  client: UntypedFrom,
  userId: string,
  label: string
): Promise<BookmakerRow> {
  const key = customBookmakerKey();
  const { data, error } = await client
    .from("user_bookmakers")
    .insert({
      user_id: userId,
      key,
      label,
      is_custom: true,
      is_enabled: true,
      sort_order: 1000,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BookmakerRow;
}

export function assertOwnedBookmakerKey(
  books: BookmakerRow[],
  key: string
): boolean {
  const row = books.find((b) => b.key === key && b.is_enabled);
  if (row) return true;
  return isPresetBookmakerKey(key);
}

export type ServiceClient = SupabaseClient;
