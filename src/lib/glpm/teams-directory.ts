import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cacheAgeLimitKey } from "@/lib/cache-age-limit";
import { requireServiceClient, type Database } from "@/lib/supabase";
import { loadGlpmHubCatalogCached } from "@/lib/glpm/hub-catalog";
import { loadGlpmStandingsForCompetition } from "@/lib/glpm/load-standings";
import { loadGlpmTeamsForSeasonCached } from "@/lib/glpm/load-teams-for-season";
import { resolveClubLogo } from "@/lib/glpm/club-logo";
import { assignClubSlugs, clubTeamPageHref, type ClubSlugInput } from "@/lib/glpm/team-slug";
import { loadClubSlugInputs } from "@/lib/glpm/load-club-slugs";
import { DEFAULT_GLPM_LEAGUE_IDS } from "@/lib/sportmonks/constants";
import { pickFixtureSeasonId } from "@/lib/glpm/season-ready";

type Client = SupabaseClient<Database>;

export type TeamsDirectoryClub = {
  smId: number;
  name: string;
  slug: string;
  href: string;
  logoUrl: string;
  rank: number | null;
  points: number | null;
  played: number | null;
  form: Array<"W" | "D" | "L">;
};

export type TeamsDirectoryPayload = {
  competitions: Array<{ smId: number; name: string; areaName: string | null }>;
  competitionId: number | null;
  seasonId: number | null;
  seasonName: string | null;
  clubs: TeamsDirectoryClub[];
};

async function loadTeamsDirectory(
  client: Client,
  opts: { competitionId: number | null }
): Promise<TeamsDirectoryPayload> {
  const catalog = await loadGlpmHubCatalogCached();
  const competitions = catalog.competitionList
    .filter((row) => DEFAULT_GLPM_LEAGUE_IDS.includes(row.smId))
    .map((row) => ({ smId: row.smId, name: row.name, areaName: row.areaName }));

  const preferred =
    competitions.find((c) => c.smId === 8)?.smId ?? competitions[0]?.smId ?? null;
  const competitionId =
    opts.competitionId != null && competitions.some((c) => c.smId === opts.competitionId)
      ? opts.competitionId
      : preferred;

  const competition = competitions.find((c) => c.smId === competitionId) ?? null;
  const readiness = catalog.readiness;
  const seasonList = catalog.seasonList;
  const seasonId =
    competitionId != null
      ? pickFixtureSeasonId(seasonList, readiness, competitionId) ??
        catalog.competitionList.find((c) => c.smId === competitionId)?.defaultSeasonId ??
        null
      : null;
  const seasonName =
    seasonId != null ? catalog.seasonList.find((s) => s.smId === seasonId)?.name ?? null : null;

  if (competitionId == null || seasonId == null || !competition) {
    return {
      competitions,
      competitionId,
      seasonId,
      seasonName,
      clubs: [],
    };
  }

  const [teams, standings, slugInputs] = await Promise.all([
    loadGlpmTeamsForSeasonCached(seasonId),
    loadGlpmStandingsForCompetition(client, {
      competitionId,
      leagueName: competition.name,
      seasonId,
    }),
    loadClubSlugInputs(client),
  ]);

  const extraInputs: ClubSlugInput[] = teams.map((team) => ({
    smId: team.id,
    name: team.name,
    officialName: team.shortName,
  }));
  const merged = new Map<number, ClubSlugInput>();
  for (const row of [...slugInputs, ...extraInputs]) merged.set(row.smId, row);
  const slugs = assignClubSlugs([...merged.values()]);

  const standingById = new Map(standings.rows.map((row) => [row.teamSmId, row] as const));
  const { data: teamRows } = await client
    .from("glpm_teams")
    .select("sm_id,name,payload")
    .in(
      "sm_id",
      teams.map((t) => t.id)
    );
  const payloadById = new Map((teamRows ?? []).map((row) => [row.sm_id, row.payload] as const));

  const clubs: TeamsDirectoryClub[] = teams
    .map((team) => {
      const standing = standingById.get(team.id);
      const slug = slugs.get(team.id) ?? team.name.toLowerCase().replace(/\s+/g, "-");
      return {
        smId: team.id,
        name: team.name,
        slug,
        href: clubTeamPageHref(slug, seasonId, competitionId),
        logoUrl: resolveClubLogo(team.name, payloadById.get(team.id)),
        rank: standing?.rank ?? null,
        points: standing?.points ?? null,
        played: standing?.played ?? null,
        form: standing?.form ?? [],
      };
    })
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || a.name.localeCompare(b.name));

  return {
    competitions,
    competitionId,
    seasonId,
    seasonName: standings.seasonName ?? seasonName,
    clubs,
  };
}

/**
 * Directory for one league, cached across requests. The payload holds no user
 * data. An empty club list is never cached, so a failed query cannot stick.
 */
export async function loadTeamsDirectoryCached(
  requestedCompetitionId: number | null
): Promise<TeamsDirectoryPayload> {
  const competitionId =
    requestedCompetitionId != null &&
    DEFAULT_GLPM_LEAGUE_IDS.includes(requestedCompetitionId)
      ? requestedCompetitionId
      : null;

  let empty: TeamsDirectoryPayload | null = null;
  try {
    return await unstable_cache(
      async () => {
        const payload = await loadTeamsDirectory(requireServiceClient(), { competitionId });
        if (!payload.clubs.length) {
          empty = payload;
          throw new Error("Teams directory is empty");
        }
        return payload;
      },
      [
        "glpm-teams-directory-v1",
        String(competitionId ?? "default"),
        cacheAgeLimitKey(1800),
      ],
      { revalidate: 300, tags: ["glpm-hub", "glpm-teams"] }
    )();
  } catch (err) {
    if (empty) return empty;
    throw err;
  }
}
