/**
 * Build glpm_odds_snapshots rows from /predict Bookmaker HTML uploads.
 * Used for Ekstraklasa (no PropLine sport key).
 */

import type { OddsSnapshotInsert } from "@/lib/glpm/odds-snapshots";
import { SM_LEAGUE } from "@/lib/sportmonks/constants";

export const UPLOAD_ODDS_SOURCE = "upload" as const;
export const UPLOAD_ODDS_BOOK = "upload" as const;
export const EKSTRAKLASA_UPLOAD_SPORT_KEY = "soccer_poland_ekstraklasa";

export function isUploadBackedOddsLeague(leagueSmId: number | null | undefined): boolean {
  return leagueSmId === SM_LEAGUE.EKSTRAKLASA;
}

function parseLineFromRowId(rowId: string): number | null {
  // eh--1-h / eh-1-a
  const eh = rowId.match(/^eh-(-?\d+(?:\.\d+)?)-[hda]$/);
  if (eh) {
    const n = Number(eh[1]);
    return Number.isFinite(n) ? n : null;
  }
  // ah-home--0.5 (double hyphen = negative line)
  const neg = rowId.match(/--(\d+(?:\.\d+)?)$/);
  if (neg) {
    const n = -Number(neg[1]);
    return Number.isFinite(n) ? n : null;
  }
  // ou-over-2.5 / ah-away-0.5 / tt-home-over-1.5
  const pos = rowId.match(/-(\d+(?:\.\d+)?)(?:-[hda])?$/);
  if (!pos) return null;
  const n = Number(pos[1]);
  return Number.isFinite(n) ? n : null;
}

export type UploadOddsRow = {
  rowId: string;
  price: number;
};

export function snapshotsFromUploadedOdds(input: {
  matchSmId: number;
  leagueSmId: number;
  homeTeam: string;
  awayTeam: string;
  kickoffIso?: string | null;
  odds: UploadOddsRow[];
  capturedAt?: string;
  sportKey?: string;
}): OddsSnapshotInsert[] {
  const capturedAt = input.capturedAt ?? new Date().toISOString();
  const sportKey = input.sportKey ?? EKSTRAKLASA_UPLOAD_SPORT_KEY;
  const out: OddsSnapshotInsert[] = [];

  for (const row of input.odds) {
    if (!(row.price > 1) || !Number.isFinite(row.price)) continue;
    const rowId = row.rowId.trim();
    if (!rowId) continue;
    out.push({
      match_sm_id: input.matchSmId,
      league_sm_id: input.leagueSmId,
      sport_key: sportKey,
      odds_event_id: String(input.matchSmId),
      home_team: input.homeTeam || null,
      away_team: input.awayTeam || null,
      commence_time: input.kickoffIso ?? null,
      captured_at: capturedAt,
      book: UPLOAD_ODDS_BOOK,
      market_key: rowId.split("-")[0] ?? rowId,
      selection: rowId,
      line: parseLineFromRowId(rowId),
      decimal_odds: row.price,
      implied_prob: 1 / row.price,
      fair_prob: null,
      source: UPLOAD_ODDS_SOURCE,
    });
  }
  return out;
}

/** Prefer the price with the newest captured_at (re-uploads win). */
export function mergeLatestByCapturedAt(
  a: Record<string, { captured_at: string; decimal_odds: number } & Record<string, unknown>>,
  b: Record<string, { captured_at: string; decimal_odds: number } & Record<string, unknown>>
): Record<string, { captured_at: string; decimal_odds: number } & Record<string, unknown>> {
  const merged: Record<
    string,
    { captured_at: string; decimal_odds: number } & Record<string, unknown>
  > = { ...a };
  for (const [selection, price] of Object.entries(b)) {
    const existing = merged[selection];
    if (!existing || price.captured_at > existing.captured_at) {
      merged[selection] = price;
    }
  }
  return merged;
}
