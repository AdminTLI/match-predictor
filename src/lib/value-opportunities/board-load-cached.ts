/**
 * Process-local TTL cache for the weekly Value board.
 *
 * Next.js `unstable_cache` rejects entries over 2MB; a full board payload can
 * exceed that even after dropping unpriced rows. League-scoped boards are small
 * enough for Data Cache; the all-leagues board stays process-local.
 */

import { unstable_cache } from "next/cache";
import {
  loadValueBoard,
  type ValueBoardPayload,
} from "@/lib/value-opportunities/board-load";

export type CachedValueBoardOpts = {
  windowHours?: number;
  bankroll?: number;
  leagueSmId?: number | null;
};

const VALUE_BOARD_TTL_MS = 60_000;

type CacheEntry = {
  expiresAt: number;
  payload?: ValueBoardPayload;
  inflight?: Promise<ValueBoardPayload>;
};

const globalForValueBoard = globalThis as typeof globalThis & {
  __valueBoardCache?: Map<string, CacheEntry>;
};

function cacheStore(): Map<string, CacheEntry> {
  if (!globalForValueBoard.__valueBoardCache) {
    globalForValueBoard.__valueBoardCache = new Map();
  }
  return globalForValueBoard.__valueBoardCache;
}

function cacheKeyFor(opts: CachedValueBoardOpts): string {
  const windowHours = opts.windowHours ?? 168;
  const bankroll = opts.bankroll ?? 100;
  const leagueKey =
    opts.leagueSmId != null && Number.isFinite(opts.leagueSmId)
      ? String(opts.leagueSmId)
      : "all";
  return `value-board-v4:${windowHours}:${bankroll}:${leagueKey}`;
}

async function loadValueBoardProcessCached(
  opts: CachedValueBoardOpts
): Promise<ValueBoardPayload> {
  const windowHours = opts.windowHours ?? 168;
  const bankroll = opts.bankroll ?? 100;
  const key = cacheKeyFor(opts);
  const store = cacheStore();
  const now = Date.now();
  const hit = store.get(key);

  if (hit?.payload && hit.expiresAt > now) {
    return hit.payload;
  }
  if (hit?.inflight) {
    return hit.inflight;
  }

  const inflight = loadValueBoard({
    windowHours,
    bankroll,
    leagueSmId: opts.leagueSmId ?? null,
  })
    .then((payload) => {
      store.set(key, {
        expiresAt: Date.now() + VALUE_BOARD_TTL_MS,
        payload,
      });
      return payload;
    })
    .catch((err) => {
      const current = store.get(key);
      if (current?.inflight === inflight) {
        store.delete(key);
      }
      throw err;
    });

  store.set(key, {
    expiresAt: hit?.expiresAt ?? 0,
    payload: hit?.payload,
    inflight,
  });

  return inflight;
}

/** Drop process-local board entries after odds/prediction crons write fresh data. */
export function invalidateValueBoardProcessCache(): void {
  cacheStore().clear();
}

export async function loadValueBoardCached(
  opts: CachedValueBoardOpts = {}
): Promise<ValueBoardPayload> {
  const windowHours = opts.windowHours ?? 168;
  const bankroll = opts.bankroll ?? 100;
  const leagueSmId = opts.leagueSmId ?? null;

  // League-filtered payloads fit Data Cache; full board stays process-local.
  if (leagueSmId != null && Number.isFinite(leagueSmId)) {
    return unstable_cache(
      async () =>
        loadValueBoard({
          windowHours,
          bankroll,
          leagueSmId,
        }),
      [`value-board-league-v1`, String(windowHours), String(bankroll), String(leagueSmId)],
      { revalidate: 60, tags: ["value-board", `value-board-league-${leagueSmId}`] }
    )();
  }

  return loadValueBoardProcessCached({ windowHours, bankroll, leagueSmId });
}
