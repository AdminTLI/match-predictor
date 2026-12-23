import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { fetchOpenMeteoForecast, mapOpenMeteoToWeatherForecast } from "@/lib/api/open-meteo/client";

type Client = SupabaseClient<Database>;

export async function persistWeatherSnapshot(
  client: Client,
  row: {
    matchSmId?: number | null;
    venueSmId?: number | null;
    latitude?: number | null;
    longitude?: number | null;
    kickoffAt?: string | null;
    forecastHour?: string | null;
    tempC?: number | null;
    precipMm?: number | null;
    windKph?: number | null;
    humidity?: number | null;
    condition?: string | null;
    weatherCode?: number | null;
    source?: string;
    observedProxy?: boolean;
  }
): Promise<void> {
  if (row.matchSmId == null) return;
  try {
    const kickoffMs = row.kickoffAt ? Date.parse(row.kickoffAt) : NaN;
    const leadHours = Number.isFinite(kickoffMs)
      ? Math.round(((kickoffMs - Date.now()) / 36e5) * 100) / 100
      : null;
    await client.from("glpm_weather_forecast_snapshots").insert({
      match_sm_id: row.matchSmId,
      venue_sm_id: row.venueSmId ?? null,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      kickoff_at: row.kickoffAt ?? null,
      forecast_hour: row.forecastHour ?? row.kickoffAt ?? null,
      lead_hours: leadHours,
      temp_c: row.tempC ?? null,
      precip_mm: row.precipMm ?? null,
      wind_kph: row.windKph ?? null,
      humidity: row.humidity ?? null,
      condition: row.condition ?? null,
      weather_code: row.weatherCode ?? null,
      source: row.source ?? "open-meteo",
      observed_proxy: row.observedProxy ?? false,
    });
  } catch (err) {
    console.warn("[weather-snapshot]", err instanceof Error ? err.message : err);
  }
}

export async function snapshotUpcomingFixtureWeather(
  client: Client,
  opts?: { withinHours?: number; limit?: number }
): Promise<{ stored: number }> {
  const withinHours = opts?.withinHours ?? 96;
  const now = Date.now();
  const until = new Date(now + withinHours * 60 * 60 * 1000).toISOString();
  const { data: matches } = await client
    .from("glpm_matches")
    .select("sm_id,venue_sm_id,kickoff_at,match_date")
    .is("home_score", null)
    .gte("kickoff_at", new Date(now - 3 * 60 * 60 * 1000).toISOString())
    .lte("kickoff_at", until)
    .order("kickoff_at", { ascending: true })
    .limit(opts?.limit ?? 80);

  let stored = 0;
  for (const match of matches ?? []) {
    if (match.venue_sm_id == null) continue;
    const { data: venue } = await client
      .from("glpm_venues")
      .select("sm_id,name,latitude,longitude")
      .eq("sm_id", match.venue_sm_id)
      .maybeSingle();
    const latitude = venue?.latitude != null ? Number(venue.latitude) : NaN;
    const longitude = venue?.longitude != null ? Number(venue.longitude) : NaN;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    const instant = match.kickoff_at ?? match.match_date;
    if (!instant) continue;
    try {
      const location = {
        id: 0,
        name: venue?.name ?? "Home venue",
        latitude,
        longitude,
      };
      const forecast = await fetchOpenMeteoForecast(location, instant);
      const mapped = mapOpenMeteoToWeatherForecast(location, forecast, instant);
      await persistWeatherSnapshot(client, {
        matchSmId: match.sm_id,
        venueSmId: match.venue_sm_id,
        latitude,
        longitude,
        kickoffAt: match.kickoff_at,
        forecastHour: instant,
        tempC: mapped.tempC,
        precipMm: mapped.precipMm,
        windKph: mapped.windKph,
        humidity: mapped.humidity,
        condition: mapped.condition,
        weatherCode: mapped.weatherCode,
        source: "open-meteo",
        observedProxy: false,
      });
      stored += 1;
    } catch (err) {
      console.warn("[weather-snapshot] upcoming", err instanceof Error ? err.message : err);
    }
  }
  return { stored };
}
