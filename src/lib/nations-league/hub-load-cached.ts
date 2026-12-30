/**
 * Cached Nations League hub payload for the /nations-league page.
 *
 * The stored snapshot is ~1.7MB, nearly all of it per-player prop lines that
 * the hub cards never show. They are dropped here so the page neither re-reads
 * them from the database nor sends them to the browser.
 */

import { revalidateTag, unstable_cache } from "next/cache";
import { cacheAgeLimitKey } from "@/lib/cache-age-limit";
import {
  loadNationsLeagueHubPayload,
  type NationsLeagueHubPayload,
} from "@/lib/nations-league/hub-load";

export const NL_HUB_CACHE_TAG = "nations-league-hub";

export function withoutPlayerProps(
  payload: NationsLeagueHubPayload
): NationsLeagueHubPayload {
  return {
    ...payload,
    upcoming: payload.upcoming.map((match) => {
      const snapshot = match.prediction?.snapshot;
      if (!snapshot || typeof snapshot !== "object") return match;
      const cardSnapshot = { ...(snapshot as Record<string, unknown>) };
      delete cardSnapshot.player_props;
      return {
        ...match,
        prediction: { ...match.prediction, snapshot: cardSnapshot },
      };
    }),
  };
}

async function loadHubPage(): Promise<NationsLeagueHubPayload> {
  const payload = await loadNationsLeagueHubPayload();
  // Throwing keeps a failed load out of the cache.
  if (!payload) throw new Error("Nations League hub is unavailable");
  return withoutPlayerProps(payload);
}

export async function loadNationsLeagueHubPageCached(): Promise<NationsLeagueHubPayload | null> {
  try {
    return await unstable_cache(
      loadHubPage,
      ["nations-league-hub-page-v1", cacheAgeLimitKey(1800)],
      { revalidate: 300, tags: [NL_HUB_CACHE_TAG] }
    )();
  } catch (err) {
    console.error("[nations-league] hub page load failed", err);
    return null;
  }
}

/** Call from route handlers after the snapshot is rewritten; the next view is fresh. */
export function expireNationsLeagueHubCache(): void {
  revalidateTag(NL_HUB_CACHE_TAG, { expire: 0 });
}
