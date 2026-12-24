/**
 * Upcoming fixture cards for a club page, shaped like the home hub cards.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { chunkIds } from "@/lib/sportmonks/constants";
import {
  resolveUpcomingCardPrediction,
  type HubHistoryMarketRow,
} from "@/lib/glpm/hub-prediction-map";
import { loadLatestCxMarketsByMatch } from "@/lib/glpm/latest-cx-markets";
import { resolveHubMatchWeather } from "@/lib/glpm/hub-weather";
import { groupByWeatherKey, weatherDedupeKey } from "@/lib/glpm/hub-query-helpers";
import type { GlpmHubUpcomingMatch, GlpmHubWeather } from "@/lib/glpm/hub-types";

type Client = SupabaseClient<Database>;

export type TeamUpcomingMatchInput = {
  sm_id: number;
  home_team_sm_id: number;
  away_team_sm_id: number;
  match_date: string | null;
  kickoff_at: string | null;
  venue: string | null;
  venue_sm_id: number | null;
  gameweek: number | null;
  payload: unknown;
  homeName: string;
  awayName: string;
};

async function loadBasePredictions(
  client: Client,
  matchIds: number[]
): Promise<Map<number, HubHistoryMarketRow>> {
  const latest = new Map<number, HubHistoryMarketRow>();
  if (!matchIds.length) return latest;
  for (const chunk of chunkIds(matchIds, 80)) {
    const { data, error } = await client
      .from("glpm_prediction_history")
      .select(
        "match_sm_id,home_win_pct,draw_pct,away_win_pct,home_xg,away_xg,btts_yes_pct,over_under,executed_at"
      )
      .in("match_sm_id", chunk)
      .order("executed_at", { ascending: false });
    if (error) {
      console.warn("[glpm-team] base prediction load failed", error);
      continue;
    }
    for (const row of data ?? []) {
      const id = Number(row.match_sm_id);
      if (!Number.isFinite(id) || latest.has(id)) continue;
      latest.set(id, row);
    }
  }
  return latest;
}

async function loadUpcomingWeather(
  client: Client,
  rows: TeamUpcomingMatchInput[]
): Promise<Map<number, GlpmHubWeather>> {
  const weatherByMatch = new Map<number, GlpmHubWeather>();
  if (!rows.length) return weatherByMatch;

  const venueIds = [
    ...new Set(
      rows
        .map((row) => row.venue_sm_id)
        .filter((id): id is number => id != null && Number.isFinite(id))
    ),
  ];
  const venuesById = new Map<
    number,
    { name: string; city_name: string | null; latitude: number; longitude: number }
  >();
  if (venueIds.length) {
    const { data: venueRows } = await client
      .from("glpm_venues")
      .select("sm_id,name,city_name,latitude,longitude")
      .in("sm_id", venueIds);
    for (const venue of venueRows ?? []) {
      venuesById.set(venue.sm_id, {
        name: venue.name,
        city_name: venue.city_name,
        latitude: Number(venue.latitude),
        longitude: Number(venue.longitude),
      });
    }
  }

  const homeIds = [...new Set(rows.map((row) => row.home_team_sm_id))];
  const teamCity = new Map<number, string | null>();
  if (homeIds.length) {
    const { data: teams } = await client.from("glpm_teams").select("sm_id,city").in("sm_id", homeIds);
    for (const team of teams ?? []) teamCity.set(team.sm_id, team.city);
  }

  await Promise.all(
    groupByWeatherKey(rows, (row) => {
      const stored = row.venue_sm_id != null ? venuesById.get(row.venue_sm_id) ?? null : null;
      return weatherDedupeKey({
        matchDate: row.match_date,
        cityName: stored?.city_name ?? teamCity.get(row.home_team_sm_id) ?? null,
        venueName: row.venue ?? stored?.name ?? null,
        venueSmId: row.venue_sm_id,
      });
    }).map(async (group) => {
      const row = group.items[0]!;
      const stored = row.venue_sm_id != null ? venuesById.get(row.venue_sm_id) ?? null : null;
      let weather: GlpmHubWeather;
      try {
        weather = await resolveHubMatchWeather({
          payload: row.payload ?? null,
          venueName: row.venue ?? stored?.name ?? null,
          homeTeamCity: teamCity.get(row.home_team_sm_id) ?? null,
          matchDate: row.match_date,
          kickoffAt: row.kickoff_at,
          storedVenue: stored,
        });
      } catch {
        weather = {
          status: "tbc",
          condition: "TBC",
          tempC: null,
          source: "pending",
          venueName: row.venue ?? stored?.name ?? null,
          cityName: stored?.city_name ?? teamCity.get(row.home_team_sm_id) ?? null,
        };
      }
      for (const item of group.items) weatherByMatch.set(item.sm_id, weather);
    })
  );

  return weatherByMatch;
}

export async function loadTeamUpcomingCards(
  client: Client,
  rows: TeamUpcomingMatchInput[]
): Promise<GlpmHubUpcomingMatch[]> {
  const matchIds = rows.map((row) => row.sm_id);
  const [cxByMatch, baseByMatch, weatherByMatch] = await Promise.all([
    loadLatestCxMarketsByMatch(client, matchIds),
    loadBasePredictions(client, matchIds),
    loadUpcomingWeather(client, rows),
  ]);

  return rows.map((row) => {
    const { prediction, predictionSource } = resolveUpcomingCardPrediction({
      cxRow: cxByMatch.get(row.sm_id) ?? null,
      baseRow: baseByMatch.get(row.sm_id) ?? null,
    });
    return {
      matchSmId: row.sm_id,
      homeName: row.homeName,
      awayName: row.awayName,
      homeTeamSmId: row.home_team_sm_id,
      awayTeamSmId: row.away_team_sm_id,
      date: row.match_date,
      kickoffAt: row.kickoff_at,
      venue: row.venue,
      gameweek: row.gameweek,
      prediction,
      predictionPriorSeason: null,
      predictionSeasonLabel: null,
      predictionPriorSeasonLabel: null,
      predictionSource,
      weather: weatherByMatch.get(row.sm_id) ?? null,
    };
  });
}
