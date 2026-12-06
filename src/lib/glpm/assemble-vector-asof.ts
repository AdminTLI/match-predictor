/**
 * Point-in-time rating vector assembly from glpm_team_primary_ratings
 * (Chapter 10.14 / Python assemble_rating_vector_from_frames, TS port).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import {
  PRIMARY_ORDER,
  type PrimaryKey,
} from "@/lib/glpm/engine";
import type { LoadedRatingVector } from "@/lib/glpm/load-vectors";
import type { GlpmRatingDimensionMetadata } from "@/lib/glpm/types";
import { fetchAllRows } from "@/lib/nations-league/fetch-all-rows";

type Client = SupabaseClient<Database>;

export type PrimaryRatingRow = {
  team_sm_id: number;
  season_id: number;
  rating_type: string;
  as_of_date: string;
  rating: number;
  confidence: number | null;
  variance: number | null;
  matches_used: number | null;
  model_version: string | null;
};

const TEAM_PRIMARY_KEYS: PrimaryKey[] = [
  "attack",
  "defence",
  "build_up",
  "possession",
  "pressing",
  "finishing",
];

function dayStr(value: string): string {
  return String(value).slice(0, 10);
}

function metaFromRow(
  row: PrimaryRatingRow
): GlpmRatingDimensionMetadata {
  return {
    current_value: Number(row.rating),
    confidence: row.confidence != null ? Number(row.confidence) : 0,
    variance: row.variance != null ? Number(row.variance) : 0,
    matches_used: row.matches_used != null ? Number(row.matches_used) : 0,
    recent_trend: "flat",
    trend_delta: 0,
    historical_peak: Number(row.rating),
    historical_low: Number(row.rating),
    last_updated: dayStr(row.as_of_date),
  };
}

/** Latest primary row per rating_type with as_of_date <= cutoff. */
export function assembleVectorFromPrimaryRows(input: {
  teamSmId: number;
  seasonId: number;
  asOfDate: string;
  primaries: PrimaryRatingRow[];
  teamName?: string | null;
}): LoadedRatingVector | null {
  const asOf = dayStr(input.asOfDate);
  const scoped = input.primaries.filter(
    (r) =>
      Number(r.team_sm_id) === input.teamSmId &&
      Number(r.season_id) === input.seasonId &&
      dayStr(r.as_of_date) <= asOf
  );
  if (!scoped.length) return null;

  const ratings = {} as Record<PrimaryKey, number>;
  const metadata: Partial<Record<PrimaryKey, GlpmRatingDimensionMetadata>> = {};
  let latestAsOf = "1970-01-01";
  let modelVersion = "vector_v1";

  for (const key of PRIMARY_ORDER) {
    const subset = scoped
      .filter((r) => r.rating_type === key)
      .sort((a, b) => dayStr(a.as_of_date).localeCompare(dayStr(b.as_of_date)));
    const row = subset.at(-1);
    if (!row || !Number.isFinite(Number(row.rating))) {
      return null;
    }
    ratings[key] = Number(row.rating);
    metadata[key] = metaFromRow(row);
    const d = dayStr(row.as_of_date);
    if (d > latestAsOf) latestAsOf = d;
    if (row.model_version) modelVersion = row.model_version;
  }

  // Require the six team primaries + goalkeeper.
  for (const key of [...TEAM_PRIMARY_KEYS, "goalkeeper" as PrimaryKey]) {
    if (!Number.isFinite(ratings[key])) return null;
  }

  return {
    teamSmId: input.teamSmId,
    seasonId: input.seasonId,
    sourceSeasonId: input.seasonId,
    asOfDate: latestAsOf,
    ratings,
    metadata,
    modelVersion,
    teamName: input.teamName ?? null,
  };
}

export async function loadSeasonPrimaryRatings(
  client: Client,
  seasonId: number
): Promise<PrimaryRatingRow[]> {
  return fetchAllRows<PrimaryRatingRow>({
    supabase: client,
    table: "glpm_team_primary_ratings",
    select:
      "team_sm_id,season_id,rating_type,as_of_date,rating,confidence,variance,matches_used,model_version",
    filter: (q) => q.eq("season_id", seasonId),
  });
}

/**
 * Load rating vector as-of a calendar day:
 * 1) glpm_team_rating_vectors with as_of_date <= cutoff (latest)
 * 2) else assemble from primary ratings as-of cutoff
 */
export async function loadRatingVectorAsOf(
  client: Client,
  opts: {
    teamSmId: number;
    seasonId: number;
    asOfDate: string;
    primaries?: PrimaryRatingRow[];
    teamName?: string | null;
  }
): Promise<LoadedRatingVector | null> {
  const asOf = dayStr(opts.asOfDate);

  const { data, error } = await client
    .from("glpm_team_rating_vectors")
    .select("*")
    .eq("team_sm_id", opts.teamSmId)
    .eq("season_id", opts.seasonId)
    .lte("as_of_date", asOf)
    .order("as_of_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!error && data) {
    const ratings = {} as Record<PrimaryKey, number>;
    const map: Record<PrimaryKey, number | null> = {
      attack: data.r_attack,
      defence: data.r_defence,
      goalkeeper: data.r_goalkeeper,
      build_up: data.r_build_up,
      possession: data.r_possession,
      pressing: data.r_pressing,
      finishing: data.r_finishing,
    };
    for (const key of PRIMARY_ORDER) {
      const v = map[key];
      ratings[key] = v != null && Number.isFinite(Number(v)) ? Number(v) : 60;
    }
    let teamName = opts.teamName ?? null;
    if (teamName == null) {
      const { data: team } = await client
        .from("glpm_teams")
        .select("name")
        .eq("sm_id", opts.teamSmId)
        .maybeSingle();
      teamName = team?.name ?? null;
    }
    return {
      teamSmId: data.team_sm_id,
      seasonId: data.season_id,
      sourceSeasonId: data.season_id,
      asOfDate: data.as_of_date,
      ratings,
      metadata: (data.metadata ?? {}) as Partial<
        Record<PrimaryKey, GlpmRatingDimensionMetadata>
      >,
      modelVersion: data.model_version,
      teamName,
    };
  }

  const primaries =
    opts.primaries ?? (await loadSeasonPrimaryRatings(client, opts.seasonId));
  return assembleVectorFromPrimaryRows({
    teamSmId: opts.teamSmId,
    seasonId: opts.seasonId,
    asOfDate: asOf,
    primaries,
    teamName: opts.teamName,
  });
}

/** Calendar day before YYYY-MM-DD (UTC). */
export function dayBefore(matchDate: string): string {
  const d = new Date(`${dayStr(matchDate)}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
