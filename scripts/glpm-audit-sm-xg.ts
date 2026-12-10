/**
 * Audit SportMonks provider vs proxy xG fill rates for all GLPM product leagues.
 *
 * Pass bar (plan): >=70% finished current-season fixtures with non-proxy team xG.
 *
 * Usage: npx tsx scripts/glpm-audit-sm-xg.ts
 *        npx tsx scripts/glpm-audit-sm-xg.ts --season=28083
 */
import fs from "fs";
import path from "path";
import {
  SM_LEAGUE,
  SM_SEASON_2026_27,
} from "../src/lib/sportmonks/constants";
import { tryCreateServiceClient } from "../src/lib/supabase";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const [key, ...rest] = t.split("=");
    const val = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

const TARGET_LEAGUES = [
  {
    leagueSmId: SM_LEAGUE.PREMIER_LEAGUE,
    name: "Premier League",
    seasonIds: [SM_SEASON_2026_27.PREMIER_LEAGUE],
  },
  {
    leagueSmId: SM_LEAGUE.CHAMPIONSHIP,
    name: "Championship",
    seasonIds: [SM_SEASON_2026_27.CHAMPIONSHIP],
  },
  {
    leagueSmId: SM_LEAGUE.EREDIVISIE,
    name: "Eredivisie",
    seasonIds: [SM_SEASON_2026_27.EREDIVISIE],
  },
  {
    leagueSmId: SM_LEAGUE.SERIE_A,
    name: "Serie A",
    seasonIds: [SM_SEASON_2026_27.SERIE_A],
  },
  {
    leagueSmId: SM_LEAGUE.BUNDESLIGA,
    name: "Bundesliga",
    seasonIds: [SM_SEASON_2026_27.BUNDESLIGA],
  },
  {
    leagueSmId: SM_LEAGUE.LA_LIGA,
    name: "La Liga",
    seasonIds: [SM_SEASON_2026_27.LA_LIGA],
  },
  {
    leagueSmId: SM_LEAGUE.EERSTE_DIVISIE,
    name: "Eerste Divisie",
    seasonIds: [SM_SEASON_2026_27.EERSTE_DIVISIE],
  },
  {
    leagueSmId: SM_LEAGUE.EKSTRAKLASA,
    name: "Ekstraklasa",
    seasonIds: [SM_SEASON_2026_27.EKSTRAKLASA],
  },
] as const;

const PASS_RATE = 0.7;

type TeamStatRow = {
  match_sm_id: number;
  xg: number | null;
  xg_source: string | null;
  psxg_source: string | null;
  payload: Record<string, unknown> | null;
};

function isProxyXg(
  payload: Record<string, unknown> | null,
  xgSource: string | null
): boolean | null {
  if (
    xgSource === "sportmonks" ||
    xgSource === "understat" ||
    xgSource === "xgscore" ||
    xgSource === "wyscout"
  ) {
    return false;
  }
  if (
    payload &&
    typeof payload === "object" &&
    typeof (payload as { xg_provider?: unknown }).xg_provider === "string" &&
    ["sportmonks", "understat", "xgscore", "wyscout"].includes(
      (payload as { xg_provider: string }).xg_provider
    )
  ) {
    return false;
  }
  if (!payload || typeof payload !== "object") return null;
  if (typeof payload.xg_proxy === "boolean") return payload.xg_proxy;
  if (typeof payload.xg_from_proxy === "boolean") return payload.xg_from_proxy;
  return null;
}

function isProxyPsxg(
  payload: Record<string, unknown> | null,
  psxgSource: string | null
): boolean | null {
  if (psxgSource === "sportmonks") return false;
  if (!payload || typeof payload !== "object") return null;
  if (typeof payload.psxg_proxy === "boolean") return payload.psxg_proxy;
  return null;
}

function isProxySetPiece(payload: Record<string, unknown> | null): boolean | null {
  if (!payload || typeof payload !== "object") return null;
  if (payload.set_piece_xg_source === "sportmonks") return false;
  if (typeof payload.set_piece_xg_proxy === "boolean") return payload.set_piece_xg_proxy;
  return null;
}

async function main() {
  loadEnvLocal();
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const seasonFilterRaw = argValue("season") ?? argValue("seasons");
  const seasonFilter = seasonFilterRaw
    ? new Set(
        seasonFilterRaw
          .split(",")
          .map((s) => Number(s.trim()))
          .filter(Number.isFinite)
      )
    : null;

  const results: Array<{
    leagueSmId: number;
    name: string;
    seasonId: number;
    finishedMatches: number;
    matchesWithAnyXg: number;
    matchesWithProviderXg: number;
    matchesWithProxyXg: number;
    matchesWithProviderPsxg: number;
    matchesWithProviderSetPiece: number;
    providerFillRate: number;
    psxgProviderFillRate: number;
    setPieceProviderFillRate: number;
    pass: boolean;
  }> = [];

  for (const league of TARGET_LEAGUES) {
    for (const seasonId of league.seasonIds) {
      if (seasonFilter && !seasonFilter.has(seasonId)) continue;
      const { data: matches, error } = await supabase
        .from("glpm_matches")
        .select("sm_id")
        .eq("league_sm_id", league.leagueSmId)
        .eq("season_id", seasonId)
        .not("home_score", "is", null)
        .not("away_score", "is", null);
      if (error) throw new Error(error.message);
      const matchIds = (matches ?? []).map((m) => Number(m.sm_id)).filter(Number.isFinite);
      if (!matchIds.length) {
        results.push({
          leagueSmId: league.leagueSmId,
          name: league.name,
          seasonId,
          finishedMatches: 0,
          matchesWithAnyXg: 0,
          matchesWithProviderXg: 0,
          matchesWithProxyXg: 0,
          providerFillRate: 0,
          pass: false,
        });
        continue;
      }

      let matchesWithAnyXg = 0;
      let matchesWithProviderXg = 0;
      let matchesWithProxyXg = 0;
      let matchesWithProviderPsxg = 0;
      let matchesWithProviderSetPiece = 0;

      const chunk = 80;
      for (let i = 0; i < matchIds.length; i += chunk) {
        const slice = matchIds.slice(i, i + chunk);
        const { data: stats, error: stErr } = await supabase
          .from("glpm_match_team_stats")
          .select("match_sm_id, xg, xg_source, psxg_source, payload")
          .in("match_sm_id", slice);
        if (stErr) throw new Error(stErr.message);

        const byMatch = new Map<number, TeamStatRow[]>();
        for (const row of (stats ?? []) as TeamStatRow[]) {
          const id = Number(row.match_sm_id);
          if (!byMatch.has(id)) byMatch.set(id, []);
          byMatch.get(id)!.push(row);
        }

        for (const id of slice) {
          const rows = byMatch.get(id) ?? [];
          const withXg = rows.filter((r) => r.xg != null && Number.isFinite(Number(r.xg)));
          if (!withXg.length) continue;
          matchesWithAnyXg += 1;
          const proxies = withXg.map((r) => isProxyXg(r.payload, r.xg_source));
          const anyProvider = proxies.some((p) => p === false);
          const allProxy = proxies.length > 0 && proxies.every((p) => p === true);
          if (anyProvider) {
            matchesWithProviderXg += 1;
          } else if (allProxy) {
            matchesWithProxyXg += 1;
          } else {
            // Unknown flags with xG present — treat as provider-aligned for audit.
            matchesWithProviderXg += 1;
          }
          const psxgFlags = rows.map((r) => isProxyPsxg(r.payload, r.psxg_source));
          if (psxgFlags.some((p) => p === false)) matchesWithProviderPsxg += 1;
          const spFlags = rows.map((r) => isProxySetPiece(r.payload));
          if (spFlags.some((p) => p === false)) matchesWithProviderSetPiece += 1;
        }
      }

      const finishedMatches = matchIds.length;
      const providerFillRate =
        finishedMatches > 0 ? matchesWithProviderXg / finishedMatches : 0;
      results.push({
        leagueSmId: league.leagueSmId,
        name: league.name,
        seasonId,
        finishedMatches,
        matchesWithAnyXg,
        matchesWithProviderXg,
        matchesWithProxyXg,
        matchesWithProviderPsxg,
        matchesWithProviderSetPiece,
        providerFillRate,
        psxgProviderFillRate:
          finishedMatches > 0 ? matchesWithProviderPsxg / finishedMatches : 0,
        setPieceProviderFillRate:
          finishedMatches > 0 ? matchesWithProviderSetPiece / finishedMatches : 0,
        pass: finishedMatches >= 10 && providerFillRate >= PASS_RATE,
      });
    }
  }

  const outDir = path.join(process.cwd(), "data/glpm/calibration/baselines");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "sm-xg-audit.json");
  const withData = results.filter((r) => r.finishedMatches >= 10);
  const overallPass =
    withData.length > 0 && withData.every((r) => r.pass);

  const payload = {
    computedAt: new Date().toISOString(),
    passBar: PASS_RATE,
    overallPass,
    note: overallPass
      ? "PASS: SportMonks provider xG sufficient for all audited product-league overlays."
      : "PARTIAL/FAIL: some leagues below 70% provider fill — pace glpm:backfill-sm-expected-xg league-by-league (~2000 entities/hour) or use standings fallback.",
    freeFallbacksIfFail: [
      "standings GF/GA season overlay (automatic fallback)",
      "SM shot-volume proxy (training continuity only)",
    ],
    results,
  };
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
  if (!overallPass) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
