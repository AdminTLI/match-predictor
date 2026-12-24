import { normalizeTeamName, normalizeText } from "@/lib/soccerdata/normalize";

export type ClubSlugInput = {
  smId: number;
  name: string;
  officialName?: string | null;
};

function slugFromLabel(input: string): string {
  const normalized = normalizeTeamName(input) || normalizeText(input);
  return normalized.replace(/\s+/g, "-") || "team";
}

/** Stable name slug used in `/teams/[team-name]`. */
export function teamNameSlug(name: string): string {
  return slugFromLabel(name);
}

export function isNumericTeamSlug(slug: string): boolean {
  return /^\d+$/.test(slug.trim());
}

function disambiguator(team: ClubSlugInput): string {
  const official = team.officialName ? slugFromLabel(team.officialName) : "";
  const base = teamNameSlug(team.name);
  if (official && official !== base) return official;
  return String(team.smId);
}

/**
 * Assign unique slugs. Colliding clubs get a short suffix; unique clubs stay name-only.
 */
export function assignClubSlugs(teams: ClubSlugInput[]): Map<number, string> {
  const byBase = new Map<string, ClubSlugInput[]>();
  for (const team of teams) {
    const base = teamNameSlug(team.name);
    const list = byBase.get(base) ?? [];
    list.push(team);
    byBase.set(base, list);
  }

  const slugs = new Map<number, string>();
  for (const [base, group] of byBase) {
    if (group.length === 1) {
      slugs.set(group[0]!.smId, base);
      continue;
    }
    const used = new Set<string>();
    for (const team of group) {
      let slug = `${base}-${disambiguator(team)}`;
      if (used.has(slug)) slug = `${base}-${team.smId}`;
      used.add(slug);
      slugs.set(team.smId, slug);
    }
  }
  return slugs;
}

export function clubTeamPageHref(
  slug: string,
  seasonId?: number | null,
  competitionId?: number | null
): string {
  const params = new URLSearchParams();
  if (seasonId != null && Number.isFinite(seasonId)) params.set("seasonId", String(seasonId));
  if (competitionId != null && Number.isFinite(competitionId)) {
    params.set("competitionId", String(competitionId));
  }
  const qs = params.toString();
  return qs ? `/teams/${slug}?${qs}` : `/teams/${slug}`;
}

export function clubTeamPageHrefFromName(
  name: string,
  seasonId?: number | null,
  competitionId?: number | null
): string {
  return clubTeamPageHref(teamNameSlug(name), seasonId, competitionId);
}

export type ResolvedClubSlug = {
  smId: number;
  name: string;
  slug: string;
  numericRedirect: boolean;
};

export function resolveClubSlug(
  slug: string,
  teams: ClubSlugInput[]
): ResolvedClubSlug | null {
  const trimmed = slug.trim().toLowerCase();
  if (!trimmed) return null;
  const assigned = assignClubSlugs(teams);

  if (isNumericTeamSlug(trimmed)) {
    const smId = Number(trimmed);
    const team = teams.find((row) => row.smId === smId);
    if (!team) return null;
    return {
      smId: team.smId,
      name: team.name,
      slug: assigned.get(team.smId) ?? teamNameSlug(team.name),
      numericRedirect: true,
    };
  }

  for (const team of teams) {
    const canonical = assigned.get(team.smId);
    if (canonical === trimmed) {
      return { smId: team.smId, name: team.name, slug: canonical, numericRedirect: false };
    }
  }

  for (const team of teams) {
    const aliases = [
      teamNameSlug(team.name),
      team.officialName ? teamNameSlug(team.officialName) : "",
      normalizeText(team.name).replace(/\s+/g, "-"),
    ].filter(Boolean);
    if (aliases.includes(trimmed)) {
      return {
        smId: team.smId,
        name: team.name,
        slug: assigned.get(team.smId) ?? teamNameSlug(team.name),
        numericRedirect: false,
      };
    }
  }

  return null;
}
