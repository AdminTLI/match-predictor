import { unstable_cache } from "next/cache";
import fixturesFile from "../../../data/nations-league-2026/fixtures.json";
import { cacheAgeLimitKey } from "@/lib/cache-age-limit";
import type { GlpmHubWeather } from "@/lib/glpm/hub-types";
import {
  isWithinForecastHorizon,
  resolveHubMatchWeather,
  tbcWeather,
} from "@/lib/glpm/hub-weather";

export type KnockoutVenue = {
  stadium: string;
  city: string;
  latitude: number;
  longitude: number;
};

const VENUE_BY_MATCH_ID = new Map(
  (fixturesFile.knockout as Array<{ fixture_key: string; venue?: KnockoutVenue }>).map((f) => [
    f.fixture_key,
    f.venue ?? null,
  ])
);

/** Confirmed stadium for a knockout game; null until one is announced. */
export function knockoutVenue(matchId: string): KnockoutVenue | null {
  return VENUE_BY_MATCH_ID.get(matchId) ?? null;
}

const loadForecast = (venue: KnockoutVenue, kickoffAt: string) =>
  unstable_cache(
    () =>
      resolveHubMatchWeather({
        payload: null,
        matchDate: kickoffAt.slice(0, 10),
        kickoffAt,
        storedVenue: {
          name: venue.stadium,
          city_name: venue.city,
          latitude: venue.latitude,
          longitude: venue.longitude,
        },
      }),
    ["nl-match-weather-v1", venue.stadium, kickoffAt, cacheAgeLimitKey(3600)],
    { revalidate: 1800 }
  )();

/** Kickoff forecast at the stadium. TBC until Open-Meteo covers the date, about 16 days ahead. */
export async function knockoutWeather(
  matchId: string,
  kickoffAt: string | null
): Promise<GlpmHubWeather> {
  const venue = knockoutVenue(matchId);
  const tbc = tbcWeather({
    venueName: venue?.stadium ?? null,
    cityName: venue?.city ?? null,
    latitude: null,
    longitude: null,
  });
  if (!venue || !kickoffAt || !isWithinForecastHorizon(kickoffAt)) return tbc;
  try {
    return await loadForecast(venue, kickoffAt);
  } catch (err) {
    console.error(`[nations-league] weather failed for ${matchId}`, err);
    return tbc;
  }
}
