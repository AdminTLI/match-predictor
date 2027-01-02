/**
 * Persist merged PropLine board prices into glpm_odds_snapshots + latest lookup.
 */

import { tryCreateServiceClient } from "@/lib/supabase";
import {
  leagueSmIdForProplineSport,
  PROPLINE_BOOK_TOTO,
  PROPLINE_FILL_BOOKS,
} from "@/lib/propline/config";
import {
  isStickyBoardRowId,
  mergePropLineEventBoardRows,
} from "@/lib/propline/map-toto-to-vo";
import type { PropLineEvent } from "@/lib/propline/types";
import type { OddsSnapshotInsert } from "@/lib/glpm/odds-snapshots";
import { persistOddsSnapshots } from "@/lib/glpm/odds-snapshots";
import { findMatchingEvent } from "@/lib/odds-api/match-teams";
import type {
  MatchOddsResult,
  OddsBookSource,
  SelectedBookOdds,
} from "@/lib/odds-api/types";
import { parseLineFromRowId } from "@/lib/glpm/parse-odds-row-line";
import {
  mergeLatestByCapturedAt,
  UPLOAD_ODDS_BOOK,
  UPLOAD_ODDS_SOURCE,
} from "@/lib/value-opportunities/upload-odds-snapshots";

function snapshotRowsForBook(input: {
  event: PropLineEvent;
  sportKey: string;
  leagueSmId?: number | null;
  matchSmId?: number | null;
  capturedAt: string;
  book: string;
  rows: Array<{ rowId: string; price: number }>;
}): OddsSnapshotInsert[] {
  const leagueSmId =
    input.leagueSmId ?? leagueSmIdForProplineSport(input.sportKey) ?? 0;
  const out: OddsSnapshotInsert[] = [];

  for (const row of input.rows) {
    out.push({
      match_sm_id: input.matchSmId ?? null,
      league_sm_id: leagueSmId,
      sport_key: input.sportKey,
      odds_event_id: input.event.id ?? null,
      home_team: input.event.home_team ?? null,
      away_team: input.event.away_team ?? null,
      commence_time: input.event.commence_time ?? null,
      captured_at: input.capturedAt,
      book: input.book,
      market_key: row.rowId.split("-")[0] ?? row.rowId,
      selection: row.rowId,
      line: parseLineFromRowId(row.rowId),
      decimal_odds: row.price,
      implied_prob: 1 / row.price,
      fair_prob: null,
      source: "propline",
    });
  }
  return out;
}

export function snapshotsFromProplineEvent(input: {
  event: PropLineEvent;
  sportKey: string;
  leagueSmId?: number | null;
  matchSmId?: number | null;
  capturedAt?: string;
}): OddsSnapshotInsert[] {
  const capturedAt = input.capturedAt ?? new Date().toISOString();
  const boardRows = mergePropLineEventBoardRows(input.event);
  const byBook = new Map<string, Array<{ rowId: string; price: number }>>();
  for (const row of boardRows) {
    const list = byBook.get(row.book) ?? [];
    list.push({ rowId: row.rowId, price: row.price });
    byBook.set(row.book, list);
  }

  const out: OddsSnapshotInsert[] = [];
  for (const [book, rows] of byBook) {
    out.push(
      ...snapshotRowsForBook({
        ...input,
        capturedAt,
        book,
        rows,
      })
    );
  }
  return out;
}

export type MatchNameRow = {
  sm_id: number;
  home_name: string;
  away_name: string;
  kickoff_at?: string | null;
};

/**
 * Archive merged fill-book prices for a league slate.
 */
export async function archiveProplineLeagueEvents(input: {
  sportKey: string;
  events: PropLineEvent[];
  leagueSmId?: number | null;
  matches?: MatchNameRow[];
}): Promise<{ inserted: number; error?: string; matchedMatches: number }> {
  const capturedAt = new Date().toISOString();
  const rows: OddsSnapshotInsert[] = [];
  let matchedMatches = 0;

  for (const event of input.events) {
    let matchSmId: number | null = null;
    if (input.matches?.length) {
      const hit = findMatchingEvent(
        input.matches.map((m) => ({
          home_team: m.home_name,
          away_team: m.away_name,
          commence_time: m.kickoff_at ?? undefined,
          sm_id: m.sm_id,
        })),
        event.home_team,
        event.away_team,
        event.commence_time
      );
      if (hit && hit.score >= 0.55) {
        matchSmId = hit.event.sm_id;
        matchedMatches += 1;
      }
    }
    rows.push(
      ...snapshotsFromProplineEvent({
        event,
        sportKey: input.sportKey,
        leagueSmId: input.leagueSmId,
        matchSmId,
        capturedAt,
      })
    );
  }

  const result = await persistOddsSnapshots(rows);
  return { ...result, matchedMatches };
}

export type LatestTotoPrice = {
  selection: string;
  decimal_odds: number;
  captured_at: string;
  match_sm_id: number | null;
  home_team: string | null;
  away_team: string | null;
  commence_time: string | null;
  league_sm_id: number;
  odds_event_id: string | null;
  book?: string;
};

type SnapshotPriceRow = {
  match_sm_id: number | null;
  selection: string;
  decimal_odds: number;
  captured_at: string;
  home_team: string | null;
  away_team: string | null;
  commence_time: string | null;
  league_sm_id: number;
  odds_event_id: string | null;
  book: string;
};

function toLatestPrice(row: SnapshotPriceRow): LatestTotoPrice {
  return {
    selection: row.selection,
    decimal_odds: Number(row.decimal_odds),
    captured_at: row.captured_at,
    match_sm_id: row.match_sm_id,
    home_team: row.home_team,
    away_team: row.away_team,
    commence_time: row.commence_time,
    league_sm_id: row.league_sm_id,
    odds_event_id: row.odds_event_id,
    book: row.book,
  };
}

/**
 * Merge fill books in priority order. Toto wins when present; later books
 * only supply selections still missing.
 */
function mergeBoardPrices(
  byBook: Map<string, Record<string, LatestTotoPrice>> | undefined
): Record<string, LatestTotoPrice> {
  const merged: Record<string, LatestTotoPrice> = {};
  if (!byBook) return merged;
  for (const book of PROPLINE_FILL_BOOKS) {
    const prices = byBook.get(book) ?? {};
    for (const [selection, price] of Object.entries(prices)) {
      if (merged[selection]) continue;
      merged[selection] = price;
    }
  }
  for (const [book, prices] of byBook) {
    if ((PROPLINE_FILL_BOOKS as readonly string[]).includes(book)) continue;
    for (const [selection, price] of Object.entries(prices)) {
      if (merged[selection]) continue;
      merged[selection] = price;
    }
  }
  return merged;
}

/**
 * Supabase/PostgREST silently caps selects around 1000 rows. Chunk match ids
 * so a 7-day board (50+ fixtures × Toto+Pinnacle selections) does not drop
 * earlier-warmed leagues like today's EPL slate.
 */
/**
 * Keep chunks small: each fixture can contribute dozens of Toto+Pinnacle
 * selections, and PostgREST still returns historical duplicates under the
 * same match_sm_id. Large chunks + a hard limit drop earlier leagues (EPL).
 */
const ODDS_MATCH_CHUNK = 20;
/** Ignore older archive rows when resolving "latest" board prices. */
const ODDS_LATEST_LOOKBACK_MS = 14 * 24 * 3_600_000;

function chunkIds(ids: number[], size: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    out.push(ids.slice(i, i + size));
  }
  return out;
}

/**
 * Keep the newest capture wave per match×book.
 * Rows must already be ordered by captured_at desc. Without wave scoping, a
 * selection dropped in a later warm (e.g. bad duplicate Over 1.5) would still
 * surface from an older snapshot.
 *
 * AH / EH / DC are an exception: PropLine often omits `european_handicap`
 * (and some AH/DC lines) on a later warm even though earlier waves stored
 * them. Fill those board ids from the newest older row so /value does not
 * drop handicap prices that still exist in the archive.
 */
export function ingestLatestPriceRows(
  byMatchBook: Map<number, Map<string, Record<string, LatestTotoPrice>>>,
  rows: SnapshotPriceRow[]
) {
  const waveAt = new Map<string, string>();

  for (const row of rows) {
    const matchId = row.match_sm_id;
    if (matchId == null) continue;
    const waveKey = `${matchId}:${row.book}`;
    const latestWave = waveAt.get(waveKey);
    if (latestWave == null) {
      waveAt.set(waveKey, row.captured_at);
    }

    const isLatestWave = row.captured_at === waveAt.get(waveKey);
    if (!isLatestWave && !isStickyBoardRowId(row.selection)) {
      continue;
    }

    const bookMap =
      byMatchBook.get(matchId) ??
      new Map<string, Record<string, LatestTotoPrice>>();
    const bySel = bookMap.get(row.book) ?? {};
    if (bySel[row.selection]) {
      byMatchBook.set(matchId, bookMap);
      continue;
    }
    bySel[row.selection] = toLatestPrice(row);
    bookMap.set(row.book, bySel);
    byMatchBook.set(matchId, bookMap);
  }
}

async function loadLatestPricesByBooks(
  matchSmIds: number[],
  books: string[],
  source: string
): Promise<Map<number, Map<string, Record<string, LatestTotoPrice>>>> {
  const byMatchBook = new Map<
    number,
    Map<string, Record<string, LatestTotoPrice>>
  >();
  if (!matchSmIds.length) return byMatchBook;
  const supabase = tryCreateServiceClient();
  if (!supabase) return byMatchBook;

  const chunks = chunkIds(matchSmIds, ODDS_MATCH_CHUNK);
  const capturedAfter = new Date(Date.now() - ODDS_LATEST_LOOKBACK_MS).toISOString();
  const results = await Promise.all(
    chunks.map((chunk) =>
      supabase
        .from("glpm_odds_snapshots")
        .select(
          "match_sm_id,selection,decimal_odds,captured_at,home_team,away_team,commence_time,league_sm_id,odds_event_id,book"
        )
        .in("book", books)
        .eq("source", source)
        .in("match_sm_id", chunk)
        .gte("captured_at", capturedAfter)
        .order("captured_at", { ascending: false })
        // Extra headroom so prior-wave AH/EH/DC still sit inside the PostgREST cap.
        .limit(Math.min(chunk.length * 800, 8000))
    )
  );

  for (const { data, error } of results) {
    if (error || !data?.length) continue;
    ingestLatestPriceRows(byMatchBook, data as SnapshotPriceRow[]);
  }
  return byMatchBook;
}

/**
 * Latest board prices per match: Toto first, then other fill books,
 * then HTML upload rows when newer (Ekstraklasa).
 */
export async function loadLatestTotoPricesForMatches(
  matchSmIds: number[]
): Promise<Map<number, Record<string, LatestTotoPrice>>> {
  const map = new Map<number, Record<string, LatestTotoPrice>>();
  const [byMatchBook, byMatchUpload] = await Promise.all([
    loadLatestPricesByBooks(
      matchSmIds,
      [...PROPLINE_FILL_BOOKS],
      "propline"
    ),
    loadLatestPricesByBooks(matchSmIds, [UPLOAD_ODDS_BOOK], UPLOAD_ODDS_SOURCE),
  ]);

  for (const matchId of matchSmIds) {
    const bookMap = byMatchBook.get(matchId);
    const uploadMap = byMatchUpload.get(matchId);
    const proplineMerged = mergeBoardPrices(bookMap);
    const uploadPrices = uploadMap?.get(UPLOAD_ODDS_BOOK) ?? {};
    const merged = mergeLatestByCapturedAt(
      proplineMerged,
      uploadPrices
    ) as Record<string, LatestTotoPrice>;
    if (Object.keys(merged).length) {
      map.set(matchId, merged);
    }
  }
  return map;
}

export type BoardOddsHistoryPoint = {
  decimalOdds: number;
  capturedAt: string;
};

/**
 * Ascending odds history per match×selection (same book as the latest price).
 * Used by /value Move: delta vs first filter-qualifying snapshot.
 */
export async function loadOddsHistoryForMatches(
  matchSmIds: number[],
  latestByMatch: Map<number, Record<string, LatestTotoPrice>>
): Promise<Map<number, Record<string, BoardOddsHistoryPoint[]>>> {
  const map = new Map<number, Record<string, BoardOddsHistoryPoint[]>>();
  if (!matchSmIds.length) return map;
  const supabase = tryCreateServiceClient();
  if (!supabase) return map;

  const chunks = chunkIds(matchSmIds, ODDS_MATCH_CHUNK);
  const capturedAfter = new Date(
    Date.now() - ODDS_LATEST_LOOKBACK_MS
  ).toISOString();
  // Newest-first so a PostgREST limit keeps recent waves (not the oldest).
  // ~5 warm slots/day × ~14 days; cap per chunk for PostgREST.
  const results = await Promise.all(
    chunks.map((chunk) =>
      supabase
        .from("glpm_odds_snapshots")
        .select("match_sm_id,selection,decimal_odds,captured_at,book,source")
        .in("book", [...PROPLINE_FILL_BOOKS, UPLOAD_ODDS_BOOK])
        .in("source", ["propline", UPLOAD_ODDS_SOURCE])
        .in("match_sm_id", chunk)
        .gte("captured_at", capturedAfter)
        .order("captured_at", { ascending: false })
        .limit(Math.min(chunk.length * 800, 8000))
    )
  );

  for (const { data, error } of results) {
    if (error || !data?.length) continue;
    for (const row of data) {
      const matchId = row.match_sm_id;
      if (matchId == null) continue;
      const latest = latestByMatch.get(matchId)?.[row.selection];
      if (!latest) continue;
      if (latest.book && row.book !== latest.book) continue;
      if (row.captured_at > latest.captured_at) continue;
      const odds = Number(row.decimal_odds);
      if (!Number.isFinite(odds) || odds <= 1) continue;

      const bySel = map.get(matchId) ?? {};
      // Newest-first while scanning; reverse to ascending below.
      const series = bySel[row.selection] ?? [];
      const newestKept = series[series.length - 1];
      // Skip consecutive duplicate prices (keep the older stamp once reversed).
      if (newestKept && newestKept.decimalOdds === odds) {
        newestKept.capturedAt = row.captured_at;
        bySel[row.selection] = series;
        map.set(matchId, bySel);
        continue;
      }
      series.push({ decimalOdds: odds, capturedAt: row.captured_at });
      bySel[row.selection] = series;
      map.set(matchId, bySel);
    }
  }

  for (const [matchId, bySel] of map) {
    for (const selection of Object.keys(bySel)) {
      bySel[selection].reverse();
    }
    map.set(matchId, bySel);
  }

  // Ensure the live price is the last point even if the history query truncated.
  for (const [matchId, bySel] of latestByMatch) {
    const histBySel = map.get(matchId) ?? {};
    for (const [selection, latest] of Object.entries(bySel)) {
      const series = histBySel[selection] ?? [];
      const last = series[series.length - 1];
      if (!last || last.decimalOdds !== latest.decimal_odds) {
        series.push({
          decimalOdds: latest.decimal_odds,
          capturedAt: latest.captured_at,
        });
      }
      histBySel[selection] = series;
    }
    map.set(matchId, histBySel);
  }

  return map;
}

/**
 * Previous board price (older than latest) per selection for delta columns.
 */
export async function loadPriorTotoPricesForMatches(
  matchSmIds: number[],
  latestByMatch: Map<number, Record<string, LatestTotoPrice>>
): Promise<Map<number, Record<string, number>>> {
  const history = await loadOddsHistoryForMatches(matchSmIds, latestByMatch);
  const map = new Map<number, Record<string, number>>();
  for (const [matchId, bySel] of history) {
    const prior: Record<string, number> = {};
    for (const [selection, series] of Object.entries(bySel)) {
      if (series.length < 2) continue;
      // Last point is current; walk back to a different price.
      const current = series[series.length - 1]?.decimalOdds;
      for (let i = series.length - 2; i >= 0; i -= 1) {
        if (series[i].decimalOdds !== current) {
          prior[selection] = series[i].decimalOdds;
          break;
        }
      }
    }
    if (Object.keys(prior).length) map.set(matchId, prior);
  }
  return map;
}

/**
 * Build a MatchOddsResult from persisted board snapshots for one fixture.
 * Used by per-match VO autofill (DB only - no PropLine call).
 */
export async function getStoredTotoMatchOdds(
  matchSmId: number
): Promise<MatchOddsResult | null> {
  if (!Number.isFinite(matchSmId) || matchSmId <= 0) return null;
  const byMatch = await loadLatestTotoPricesForMatches([matchSmId]);
  const prices = byMatch.get(matchSmId);
  if (!prices || !Object.keys(prices).length) return null;

  const rows: SelectedBookOdds[] = [];
  const bookByRowId: Record<string, string> = {};
  const sourceByRowId: Record<string, OddsBookSource> = {};
  let homeTeam: string | null = null;
  let awayTeam: string | null = null;
  let commenceTime: string | null = null;
  let eventId: string | null = null;
  let fetchedAt: string | null = null;

  for (const [selection, price] of Object.entries(prices)) {
    if (!Number.isFinite(price.decimal_odds) || price.decimal_odds <= 1) continue;
    const source: OddsBookSource =
      price.book === UPLOAD_ODDS_BOOK
        ? "upload"
        : (price.book ?? PROPLINE_BOOK_TOTO);
    rows.push({
      rowId: selection,
      price: price.decimal_odds,
      source,
      unibetPreferred: false,
      pinnaclePrice:
        source === "pinnacle" ? price.decimal_odds : null,
      unibetPrice: source === "unibet" ? price.decimal_odds : null,
    });
    bookByRowId[selection] = price.decimal_odds.toFixed(2);
    sourceByRowId[selection] = source;
    homeTeam = homeTeam ?? price.home_team;
    awayTeam = awayTeam ?? price.away_team;
    commenceTime = commenceTime ?? price.commence_time;
    eventId = eventId ?? price.odds_event_id;
    if (!fetchedAt || price.captured_at > fetchedAt) {
      fetchedAt = price.captured_at;
    }
  }

  if (!rows.length) return null;

  return {
    matched: true,
    sportKey: null,
    eventId,
    homeTeam,
    awayTeam,
    commenceTime,
    rows,
    bookByRowId,
    sourceByRowId,
    fromCache: true,
    creditsUsedThisCall: 0,
    requestsRemaining: null,
    requestsUsed: null,
    fetchedAt,
    message: null,
  };
}
