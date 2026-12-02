import {
  PROPLINE_BOARD_MARKETS,
  PROPLINE_BOOKMAKERS,
  PROPLINE_HOST,
} from "@/lib/propline/config";
import type { PropLineEvent } from "@/lib/propline/types";

export function hasProplineApiKey(): boolean {
  return Boolean(process.env.PROPLINE_API_KEY?.trim());
}

function getApiKey(): string {
  const key = process.env.PROPLINE_API_KEY?.trim();
  if (!key) {
    throw new Error(
      "PROPLINE_API_KEY is not set. Add your key from https://prop-line.com/"
    );
  }
  return key;
}

export type PropLineFetchResult<T> = {
  data: T;
  requestsRemaining: number | null;
  requestsUsed: number | null;
};

async function proplineGet<T>(
  path: string,
  params: Record<string, string>
): Promise<PropLineFetchResult<T>> {
  const url = new URL(`${PROPLINE_HOST}${path}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Accept: "application/json",
      "X-API-Key": getApiKey(),
    },
    cache: "no-store",
  });

  const remaining = res.headers.get("RateLimit-Remaining");
  const used = res.headers.get("RateLimit-Used");
  const quota = {
    requestsRemaining: remaining != null ? Number(remaining) : null,
    requestsUsed: used != null ? Number(used) : null,
  };

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `PropLine ${res.status}: ${body.slice(0, 280) || res.statusText}`
    );
  }

  const data = (await res.json()) as T;
  return { data, ...quota };
}

function normalizeEvents(
  data: PropLineEvent[] | { data?: PropLineEvent[] }
): PropLineEvent[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

/**
 * Bulk Toto + Pinnacle odds for every upcoming event in a sport (1 request).
 * Toto covers core markets; Pinnacle fills Asian / European handicap.
 */
export async function fetchProplineBoardLeagueOdds(
  sportKey: string
): Promise<PropLineFetchResult<PropLineEvent[]>> {
  const result = await proplineGet<PropLineEvent[] | { data?: PropLineEvent[] }>(
    `/v1/sports/${sportKey}/odds`,
    {
      bookmakers: PROPLINE_BOOKMAKERS,
      markets: PROPLINE_BOARD_MARKETS,
    }
  );

  return {
    data: normalizeEvents(result.data),
    requestsRemaining: result.requestsRemaining,
    requestsUsed: result.requestsUsed,
  };
}

/** @deprecated Prefer fetchProplineBoardLeagueOdds (includes Pinnacle AH/EH). */
export async function fetchProplineTotoLeagueOdds(
  sportKey: string
): Promise<PropLineFetchResult<PropLineEvent[]>> {
  return fetchProplineBoardLeagueOdds(sportKey);
}
