/**
 * Season-scoped League xG hub payload (standings Pos + match / Understat xG).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import type { GlpmXgHubPayload } from "@/lib/glpm/hub-types";
import {
  loadGlpmHubCatalog,
  type GlpmHubCatalog,
} from "@/lib/glpm/hub-catalog";
import { pickDefaultGlpmSeasonId } from "@/lib/glpm/season-ready";
import { buildSeasonStandingsFromMatches } from "@/lib/glpm/build-season-standings";
import { chunkIds } from "@/lib/sportmonks/constants";
import {
  buildXgTableRows,
  expectedPointsFromXg,
  leagueIsMostlyProxy,
  type SeasonXgAgg,
} from "@/lib/glpm/xg-table";
import {
  loadUnderstatSeasonXgRows,
  medianPlayed,
  shouldPreferUnderstatSeasonXg,
  understatRowsToSeasonXgAgg,
} from "@/lib/glpm/understat-season-xg";
import {
  estimateShotBasedXgProxy,
  LEGACY_SHOT_XG_PROXY_SCALE,
} from "@/lib/sportmonks/statTypes";

type Client = SupabaseClient<Database>;

export type LoadGlpmXgHubPayloadOpts = {
  seasonId?: number | null;
  competitionId?: number | null;
  catalog?: GlpmHubCatalog;
};

type MatchTeamStatRow = {
  match_sm_id: number;
  team_sm_id: number;
  xg: number | null;
  xg_conceded: number | null;
  xg_source: string | null;
  payload: unknown;
  shots?: number | null;
  shots_on_target?: number | null;
  big_chances?: number | null;
};

type TeamMatchXg = {
  xgf: number;
  xga: number | null;
  /** Poisson expected points for this match; null when xGA missing. */
  xpts: number | null;
  isProxy: boolean;
};

function isProxyRow(row: MatchTeamStatRow): boolean {
  if (
    row.xg_source === "sportmonks" ||
    row.xg_source === "understat" ||
    row.xg_source === "xgscore" ||
    row.xg_source === "wyscout" ||
    row.xg_source === "footystats"
  ) {
    return false;
  }
  if (!row.payload || typeof row.payload !== "object") {
    // No source and no payload flag → treat as proxy only when xg present without provenance
    return true;
  }
  const payload = row.payload as { xg_proxy?: boolean; xg_provider?: string };
  if (
    typeof payload.xg_provider === "string" &&
    ["sportmonks", "understat", "xgscore", "wyscout", "footystats"].includes(
      payload.xg_provider
    )
  ) {
    return false;
  }
  if (typeof payload.xg_proxy === "boolean") return payload.xg_proxy;
  return row.xg_source == null;
}

/**
 * Provider rows keep stored xG. Proxy rows are recomputed with the calibrated
 * shot formula so season tables match public sources (legacy stored proxies
 * ran ~1.6× high). Falls back to scaling persisted proxy xG when shot inputs
 * are missing.
 */
export function resolveCalibratedMatchXg(row: MatchTeamStatRow): number | null {
  const stored = row.xg != null ? Number(row.xg) : null;
  if (stored == null || !Number.isFinite(stored)) return null;
  if (!isProxyRow(row)) return stored;

  const recomputed = estimateShotBasedXgProxy({
    shots: row.shots ?? null,
    shotsOnTarget: row.shots_on_target ?? null,
    bigChances: row.big_chances ?? null,
  });
  if (recomputed != null) return recomputed;
  return Math.round(stored * LEGACY_SHOT_XG_PROXY_SCALE * 1000) / 1000;
}

/**
 * Build per-team season xGF / xGA from match rows.
 * Sums every finished match with xG. Never drops proxy matches when a team
 * also has a few provider rows (that truncated season totals before).
 * xGA prefers calibrated opponent xG when either side is proxy (stored
 * `xg_conceded` is usually a copy of the inflated proxy); otherwise uses
 * provider `xg_conceded`, then opponent xG.
 */
export function aggregateSeasonXgFromMatchStats(
  stats: MatchTeamStatRow[]
): Map<number, SeasonXgAgg> {
  const byTeam = new Map<number, SeasonXgAgg>();
  if (!stats.length) return byTeam;

  const byMatch = new Map<number, MatchTeamStatRow[]>();
  for (const row of stats) {
    const list = byMatch.get(row.match_sm_id) ?? [];
    list.push(row);
    byMatch.set(row.match_sm_id, list);
  }

  const teamMatches = new Map<number, TeamMatchXg[]>();

  function pushTeam(teamSmId: number, entry: TeamMatchXg) {
    const list = teamMatches.get(teamSmId) ?? [];
    list.push(entry);
    teamMatches.set(teamSmId, list);
  }

  for (const [, rows] of byMatch) {
    if (rows.length < 2) {
      for (const row of rows) {
        const xgf = resolveCalibratedMatchXg(row);
        if (xgf == null) continue;
        const proxy = isProxyRow(row);
        const conceded =
          row.xg_conceded != null && Number.isFinite(Number(row.xg_conceded))
            ? Number(row.xg_conceded)
            : null;
        const xga =
          conceded == null
            ? null
            : proxy
              ? Math.round(conceded * LEGACY_SHOT_XG_PROXY_SCALE * 1000) / 1000
              : conceded;
        pushTeam(row.team_sm_id, {
          xgf,
          xga,
          xpts: xga != null ? expectedPointsFromXg(xgf, xga) : null,
          isProxy: proxy,
        });
      }
      continue;
    }

    const a = rows[0]!;
    const b = rows[1]!;
    const pair: Array<[MatchTeamStatRow, MatchTeamStatRow]> = [
      [a, b],
      [b, a],
    ];
    for (const [self, opp] of pair) {
      const xgf = resolveCalibratedMatchXg(self);
      if (xgf == null) continue;
      const selfProxy = isProxyRow(self);
      const oppProxy = isProxyRow(opp);
      const oppXg = resolveCalibratedMatchXg(opp);
      const conceded =
        self.xg_conceded != null ? Number(self.xg_conceded) : null;
      let xga: number | null = null;
      if (selfProxy || oppProxy) {
        // Conceded on proxy fixtures is usually the opponent's old proxy xG.
        xga = oppXg;
      } else if (conceded != null && Number.isFinite(conceded)) {
        xga = conceded;
      } else {
        xga = oppXg;
      }
      pushTeam(self.team_sm_id, {
        xgf,
        xga,
        xpts: xga != null ? expectedPointsFromXg(xgf, xga) : null,
        isProxy: selfProxy,
      });
    }
  }

  for (const [teamSmId, matches] of teamMatches) {
    let providerN = 0;
    let proxyN = 0;
    let providerXgf = 0;
    let providerXga = 0;
    let providerXgaN = 0;
    let providerXpts = 0;
    let providerXptsN = 0;
    let allXgf = 0;
    let allXga = 0;
    let allXgaN = 0;
    let allXpts = 0;
    let allXptsN = 0;
    for (const m of matches) {
      allXgf += m.xgf;
      if (m.xga != null) {
        allXga += m.xga;
        allXgaN += 1;
      }
      if (m.xpts != null) {
        allXpts += m.xpts;
        allXptsN += 1;
      }
      if (m.isProxy) {
        proxyN += 1;
      } else {
        providerN += 1;
        providerXgf += m.xgf;
        if (m.xga != null) {
          providerXga += m.xga;
          providerXgaN += 1;
        }
        if (m.xpts != null) {
          providerXpts += m.xpts;
          providerXptsN += 1;
        }
      }
    }

    const totalN = providerN + proxyN;
    // Shot proxies average ~2.5 xG/game vs ~1.5 for SportMonks Expected.
    // When most of a team's matches are provider-grade, sum provider only and
    // scale to full match count so leftover proxies do not inflate season totals.
    const preferProvider =
      providerN > 0 && totalN > 0 && providerN / totalN >= 0.6;

    let xgf: number;
    let xga: number;
    let xpts: number;
    if (preferProvider) {
      const scale = totalN / providerN;
      xgf = providerXgf * scale;
      xga =
        providerXgaN > 0
          ? providerXga * (totalN / providerXgaN)
          : allXgaN > 0
            ? allXga
            : 0;
      xpts =
        providerXptsN > 0
          ? providerXpts * (totalN / providerXptsN)
          : allXptsN > 0
            ? allXpts
            : 0;
    } else {
      xgf = allXgf;
      xga = allXga;
      xpts = allXpts;
    }

    byTeam.set(teamSmId, { teamSmId, xgf, xga, xpts, providerN, proxyN });
  }

  return byTeam;
}

/** Fraction of match-team xG rows that are provider-grade (0..1). */
export function matchProviderCoverage(xgByTeam: Map<number, SeasonXgAgg>): number {
  let providerRows = 0;
  let totalRows = 0;
  for (const agg of xgByTeam.values()) {
    providerRows += agg.providerN;
    totalRows += agg.providerN + agg.proxyN;
  }
  if (totalRows <= 0) return 0;
  return providerRows / totalRows;
}

/** Sum season xGF / xGA from match team stats across all finished fixtures. */
export async function loadSeasonXgAggregates(
  client: Client,
  seasonId: number
): Promise<Map<number, SeasonXgAgg>> {
  const { data: finished } = await client
    .from("glpm_matches")
    .select("sm_id")
    .eq("season_id", seasonId)
    .not("home_score", "is", null)
    .not("away_score", "is", null)
    .limit(800);

  const matchIds = (finished ?? []).map((m) => m.sm_id).filter(Number.isFinite);
  if (!matchIds.length) return new Map();

  const stats: MatchTeamStatRow[] = [];
  const chunkResults = await Promise.all(
    chunkIds(matchIds, 100).map((chunk) =>
      client
        .from("glpm_match_team_stats")
        .select(
          "match_sm_id,team_sm_id,xg,xg_conceded,xg_source,payload,shots,shots_on_target,big_chances"
        )
        .in("match_sm_id", chunk)
    )
  );
  for (const { data } of chunkResults) {
    for (const row of data ?? []) stats.push(row as MatchTeamStatRow);
  }

  return aggregateSeasonXgFromMatchStats(stats);
}

export async function loadGlpmXgHubPayload(
  client: Client,
  opts: LoadGlpmXgHubPayloadOpts = {}
): Promise<GlpmXgHubPayload> {
  const updatedAt = new Date().toISOString();
  const catalog = opts.catalog ?? (await loadGlpmHubCatalog(client));
  const { seasonList, readiness, competitionList, seasonsForPayload } = catalog;

  let seasonId = opts.seasonId ?? null;
  let competitionId = opts.competitionId ?? null;

  if (seasonId == null && seasonList.length > 0) {
    seasonId = pickDefaultGlpmSeasonId(seasonList, readiness, competitionId);
    if (seasonId == null && competitionId != null) {
      seasonId = pickDefaultGlpmSeasonId(seasonList, readiness, null);
    }
  }

  const seasonMeta =
    seasonId != null ? seasonList.find((s) => s.smId === seasonId) ?? null : null;
  if (competitionId == null && seasonMeta) {
    competitionId = seasonMeta.competitionId;
  }
  const competitionMeta =
    competitionId != null
      ? competitionList.find((c) => c.smId === competitionId) ?? null
      : null;

  if (seasonId == null) {
    return {
      competition: competitionMeta,
      season: null,
      competitions: competitionList,
      seasons: seasonsForPayload,
      xgTable: [],
      mostlyProxyXg: false,
      updatedAt,
    };
  }

  const [standingsBuild, matchXg] = await Promise.all([
    buildSeasonStandingsFromMatches(client, seasonId),
    loadSeasonXgAggregates(client, seasonId),
  ]);
  const standingInputs = standingsBuild.rows.map((r) => ({
    teamSmId: r.teamSmId,
    teamName: r.teamName,
    played: r.played,
    goalsFor: r.goalsFor,
    goalsAgainst: r.goalsAgainst,
    points: r.points,
    rank: r.rank,
  }));

  const understatRows = loadUnderstatSeasonXgRows(seasonId);
  const preferUnderstat = shouldPreferUnderstatSeasonXg(
    understatRows,
    medianPlayed(standingInputs.map((s) => s.played))
  );

  // Prefer Understat season totals when they are deep enough and match-level
  // SportMonks provider coverage is sparse (a few real rows must not block
  // Understat, or force truncated provider-only sums).
  let xgByTeam = matchXg;
  const providerCoverage = matchProviderCoverage(matchXg);

  if (preferUnderstat && providerCoverage < 0.5) {
    xgByTeam = understatRowsToSeasonXgAgg(understatRows);
  }

  const xgTable = buildXgTableRows(standingInputs, xgByTeam);

  return {
    competition: competitionMeta,
    season: { smId: seasonId, name: seasonMeta?.name ?? null },
    competitions: competitionList,
    seasons: seasonsForPayload,
    xgTable,
    // Understat / provider aggregates set providerN; proxy-only seasons still warn.
    mostlyProxyXg: leagueIsMostlyProxy(xgTable),
    updatedAt,
  };
}
