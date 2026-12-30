import { loadRecentFormEventsForTeam } from "@/lib/data/assemble-football-bundle";
import { resolveAllTeamIdsByName } from "@/lib/fbref/comparison-fallback";
import {
  listFbrefFinishedMatchesForTeam,
  listFbrefTeamsByIds,
} from "@/lib/fbref/supabase-store";
import { resolveApiTeamId } from "@/lib/world-cup/resolve-api-team-id";
import { resolveStadiumVenue } from "@/lib/world-cup/stadium-metadata";
import type { tryCreateServiceClient } from "@/lib/supabase";
import type { SportApiEvent } from "@/lib/types/sportapi";

type ServiceClient = NonNullable<ReturnType<typeof tryCreateServiceClient>>;

export type InternationalFormMatch = {
  date: string | null;
  home_team_id: string | null;
  away_team_id: string | null;
  home_goals: number | null;
  away_goals: number | null;
  competition?: string | null;
  home_team_name?: string;
  away_team_name?: string;
  event_id?: number | null;
  home_xg?: number | null;
  away_xg?: number | null;
  home_shots?: number | null;
  away_shots?: number | null;
  home_sot?: number | null;
  away_sot?: number | null;
  /** StatsBomb sb_process_v1 (or compatible) side aggregates from process metrics payload. */
  processPayload?: import("@/lib/world-cup/enrich-form-process-metrics").MatchProcessPayload | null;
  /** Source of merged process metrics row (opta_html, sofascore, statsbomb, …). */
  metricsSource?: string | null;
  /** Stadium altitude for altitude-acclimation scoring (from venue metadata when known). */
  venue_altitude_meters?: number | null;
  /**
   * Optional extra sample weight (e.g. NL cycle decay). Multiplies tier × time decay
   * in Graham process rates / form aggregates when set.
   */
  sampleWeight?: number;
};

import {
  canonicalInternationalFormMatchKey,
  internationalFormMatchPriority,
} from "@/lib/world-cup/international-form-team-side";

function mergeFormRow(
  byKey: Map<string, InternationalFormMatch>,
  row: InternationalFormMatch
): void {
  const key = canonicalInternationalFormMatchKey(row);
  const existing = byKey.get(key);
  if (
    !existing ||
    internationalFormMatchPriority(row) > internationalFormMatchPriority(existing)
  ) {
    byKey.set(key, row);
  }
}

function goalsForTeamInEvent(event: SportApiEvent, teamId: number): number | null {
  const homeGoals = event.homeScore?.current ?? event.homeScore?.display ?? null;
  const awayGoals = event.awayScore?.current ?? event.awayScore?.display ?? null;
  if (homeGoals == null || awayGoals == null) return null;
  if (event.homeTeam.id === teamId) return homeGoals;
  if (event.awayTeam.id === teamId) return awayGoals;
  return null;
}

function goalsAgainstTeamInEvent(event: SportApiEvent, teamId: number): number | null {
  const homeGoals = event.homeScore?.current ?? event.homeScore?.display ?? null;
  const awayGoals = event.awayScore?.current ?? event.awayScore?.display ?? null;
  if (homeGoals == null || awayGoals == null) return null;
  if (event.homeTeam.id === teamId) return awayGoals;
  if (event.awayTeam.id === teamId) return homeGoals;
  return null;
}

function eventDateIso(event: SportApiEvent): string | null {
  if (event.startTime) return event.startTime.slice(0, 10);
  if (event.startTimestamp) {
    return new Date(event.startTimestamp * 1000).toISOString().slice(0, 10);
  }
  return null;
}

function competitionLabel(event: SportApiEvent): string {
  return event.tournament?.uniqueTournament?.name ?? event.tournament?.name ?? "";
}

function resolveFormMatchAltitude(event: SportApiEvent): number | null {
  const stadium = event.venue?.stadium?.name;
  const city = event.venue?.city?.name;
  const venue = resolveStadiumVenue(stadium ?? city ?? null);
  return venue?.altitude_meters ?? null;
}

function mapSyncedEventToForm(
  event: SportApiEvent,
  teamId: number
): InternationalFormMatch | null {
  const gf = goalsForTeamInEvent(event, teamId);
  const ga = goalsAgainstTeamInEvent(event, teamId);
  if (gf == null || ga == null) return null;
  const isHome = event.homeTeam.id === teamId;
  return {
    date: eventDateIso(event),
    home_team_id: String(event.homeTeam.id),
    away_team_id: String(event.awayTeam.id),
    home_goals: isHome ? gf : ga,
    away_goals: isHome ? ga : gf,
    competition: competitionLabel(event),
    home_team_name: event.homeTeam.name,
    away_team_name: event.awayTeam.name,
    event_id: event.id,
    venue_altitude_meters: resolveFormMatchAltitude(event),
  };
}

/** Numeric API id when the team is known, so rows line up with the xG table and each other. */
function canonicalTeamId(id: string | null, name: string | undefined): string | null {
  const apiId = resolveApiTeamId(id ?? "", name ?? "");
  return apiId > 0 ? String(apiId) : id;
}

async function loadStoredInternationalForm(
  teamName: string,
  limit: number
): Promise<InternationalFormMatch[]> {
  const ids = new Set(await resolveAllTeamIdsByName(teamName));
  if (!ids.size) return [];

  const matches = (
    await Promise.all([...ids].map((id) => listFbrefFinishedMatchesForTeam(id, limit)))
  ).flat();
  if (!matches.length) return [];

  const teamIds = new Set<string>();
  for (const m of matches) {
    if (m.home_team_id) teamIds.add(m.home_team_id);
    if (m.away_team_id) teamIds.add(m.away_team_id);
  }
  const names = new Map(
    (await listFbrefTeamsByIds([...teamIds])).map((t) => [t.id, t.name])
  );

  const rows: InternationalFormMatch[] = [];
  for (const m of matches) {
    if (m.home_goals == null || m.away_goals == null) continue;
    const homeName = m.home_team_id ? names.get(m.home_team_id) : undefined;
    const awayName = m.away_team_id ? names.get(m.away_team_id) : undefined;
    rows.push({
      date: m.date,
      home_team_id: canonicalTeamId(m.home_team_id, homeName),
      away_team_id: canonicalTeamId(m.away_team_id, awayName),
      home_goals: m.home_goals,
      away_goals: m.away_goals,
      competition: m.competition,
      home_team_name: homeName,
      away_team_name: awayName,
    });
  }
  return rows;
}

/**
 * WCQ / friendly / synced-event history for hub xG (not limited to finals fixtures).
 */
export async function loadInternationalFormMatchesForTeam(
  supabase: ServiceClient,
  teamId: string,
  teamName: string,
  options?: { limit?: number }
): Promise<InternationalFormMatch[]> {
  const limit = options?.limit ?? 50;
  const byKey = new Map<string, InternationalFormMatch>();

  const storedRows = await loadStoredInternationalForm(teamName, limit);
  for (const row of storedRows) {
    mergeFormRow(byKey, row);
  }

  const apiTeamId = resolveApiTeamId(teamId, teamName);
  if (apiTeamId > 0) {
    const events = await loadRecentFormEventsForTeam(supabase, apiTeamId, teamName, limit);
    for (const event of events) {
      const row = mapSyncedEventToForm(event, apiTeamId);
      if (row) mergeFormRow(byKey, row);
    }
  }

  return [...byKey.values()]
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .slice(0, limit);
}
