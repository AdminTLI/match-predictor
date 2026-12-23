import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchOpenMeteoForecast } from "@/lib/api/open-meteo/client";
import {
  buildMatchWeatherTimeline,
  type MatchWeatherTimeline,
} from "@/lib/prediction/match-weather-timeline";
import type { Database } from "@/lib/supabase";

type Client = SupabaseClient<Database>;

/** Load the kickoff-to-+2.5h venue forecast for a fixture. */
export async function loadMatchWeatherTimeline(
  client: Client,
  matchSmId: number
): Promise<MatchWeatherTimeline | null> {
  if (!Number.isFinite(matchSmId) || matchSmId <= 0) return null;

  const { data: match } = await client
    .from("glpm_matches")
    .select("match_date,kickoff_at,venue_sm_id")
    .eq("sm_id", matchSmId)
    .maybeSingle();

  const kickoffAt =
    match?.kickoff_at ??
    (match?.match_date ? `${String(match.match_date).slice(0, 10)}T15:00:00.000Z` : null);
  if (!kickoffAt || match?.venue_sm_id == null) return null;

  const { data: venue } = await client
    .from("glpm_venues")
    .select("name,latitude,longitude")
    .eq("sm_id", match.venue_sm_id)
    .maybeSingle();

  const latitude = venue?.latitude != null ? Number(venue.latitude) : NaN;
  const longitude = venue?.longitude != null ? Number(venue.longitude) : NaN;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  try {
    const forecast = await fetchOpenMeteoForecast(
      {
        id: 0,
        name: venue?.name ?? "Home venue",
        latitude,
        longitude,
      },
      kickoffAt
    );
    return buildMatchWeatherTimeline(forecast, kickoffAt);
  } catch {
    return null;
  }
}
