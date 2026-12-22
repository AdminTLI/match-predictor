/**
 * Re-ingest finished fixtures so Expected metrics come from `/expected/fixtures`
 * (xG Basic): team xG (5304), xGoT/PSxG (5305), set/open-play (7944/7945), etc.
 *
 * SportMonks budgets ~2000 entities/hour — run league-by-league with chunks.
 *
 * Usage:
 *   npx tsx scripts/glpm-backfill-sm-expected-xg.ts --season=28083 --limit=40
 *   npx tsx scripts/glpm-backfill-sm-expected-xg.ts --leagues=8 --chunk-size=30
 *   npx tsx scripts/glpm-backfill-sm-expected-xg.ts --proxy-only --season=27965
 *   npx tsx scripts/glpm-backfill-sm-expected-xg.ts --refresh-expected --season=28083
 *   npx tsx scripts/glpm-backfill-sm-expected-xg.ts --since-days=5 --proxy-only
 *   npx tsx scripts/glpm-backfill-sm-expected-xg.ts --dry-run
 */
import fs from "fs";
import path from "path";
import { ingestFixturesByIds } from "../src/lib/glpm/sportmonks/ingestFixturesBatch";
import {
  DEFAULT_GLPM_LEAGUE_IDS,
  DEFAULT_GLPM_SEASON_IDS_2026_27,
  chunkIds,
} from "../src/lib/sportmonks/constants";
import { createSportmonksClient } from "../src/lib/sportmonks/client";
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

const DEFAULT_LEAGUES = DEFAULT_GLPM_LEAGUE_IDS;
/** Current season only — xG Basic feed is newest-first and covers 26/27 well. */
const DEFAULT_SEASONS = DEFAULT_GLPM_SEASON_IDS_2026_27;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  loadEnvLocal();
  process.env.SPORTMONKS_BULK_MODE = process.env.SPORTMONKS_BULK_MODE ?? "1";

  const dryRun = process.argv.includes("--dry-run");
  const proxyOnly = process.argv.includes("--proxy-only");
  /** Include matches missing provider xG, PSxG, or set-piece/open-play split. */
  const refreshExpected = process.argv.includes("--refresh-expected");
  const leagueRaw = argValue("leagues");
  const seasonRaw = argValue("season") ?? argValue("seasons");
  const limitRaw = argValue("limit");
  const chunkRaw = argValue("chunk-size");
  const pauseRaw = argValue("pause-ms");
  const sinceDaysRaw = argValue("since-days");

  const leagueIds = leagueRaw
    ? leagueRaw.split(",").map((s) => Number(s.trim())).filter(Number.isFinite)
    : DEFAULT_LEAGUES;
  const seasonIds = seasonRaw
    ? seasonRaw.split(",").map((s) => Number(s.trim())).filter(Number.isFinite)
    : DEFAULT_SEASONS;
  const limit = limitRaw ? Number(limitRaw) : undefined;
  const chunkSize =
    chunkRaw && Number.isFinite(Number(chunkRaw)) ? Math.max(5, Number(chunkRaw)) : 30;
  const pauseMs =
    pauseRaw && Number.isFinite(Number(pauseRaw)) ? Math.max(0, Number(pauseRaw)) : 15_000;
  const sinceDays =
    sinceDaysRaw && Number.isFinite(Number(sinceDaysRaw))
      ? Math.max(1, Number(sinceDaysRaw))
      : undefined;

  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  const client = createSportmonksClient({ bulkMode: true });

  const sinceDate =
    sinceDays != null
      ? new Date(Date.now() - (sinceDays - 1) * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10)
      : undefined;

  console.log(
    JSON.stringify(
      {
        dryRun,
        proxyOnly,
        refreshExpected,
        leagueIds,
        seasonIds,
        sinceDays: sinceDays ?? null,
        sinceDate: sinceDate ?? null,
        limit: limit ?? null,
        chunkSize,
        pauseMs,
        note: "Pace under ~2000 SportMonks entities/hour; prefer --season + --refresh-expected / --proxy-only",
      },
      null,
      2
    )
  );

  let totalAttempted = 0;
  let totalOk = 0;
  let totalFlagged = 0;
  let totalFailed = 0;

  for (const seasonId of seasonIds) {
    let query = supabase
      .from("glpm_matches")
      .select("sm_id, league_sm_id, season_id, match_date")
      .eq("season_id", seasonId)
      .in("league_sm_id", leagueIds)
      .not("home_score", "is", null)
      .order("match_date", { ascending: false });

    if (sinceDate) {
      query = query.gte("match_date", sinceDate);
    }

    // Load every finished fixture first. Applying --limit here used to drop the
    // oldest Championship / Eerste / Ekstraklasa weeks that still only have proxy xG.
    const { data: matches, error } = await query.limit(2000);
    if (error) throw new Error(error.message);

    let ids = [
      ...new Set((matches ?? []).map((m) => Number(m.sm_id)).filter(Number.isFinite)),
    ];

    if ((proxyOnly || refreshExpected) && ids.length) {
      const gapIds: number[] = [];
      for (const slice of chunkIds(ids, 80)) {
        const { data: stats, error: stErr } = await supabase
          .from("glpm_match_team_stats")
          .select("match_sm_id, xg_source, psxg_source, payload")
          .in("match_sm_id", slice);
        if (stErr) throw new Error(stErr.message);
        const byMatch = new Map<
          number,
          Array<{
            xg_source: string | null;
            psxg_source: string | null;
            payload: unknown;
          }>
        >();
        for (const row of stats ?? []) {
          const mid = Number(row.match_sm_id);
          if (!byMatch.has(mid)) byMatch.set(mid, []);
          byMatch.get(mid)!.push({
            xg_source: (row.xg_source as string | null) ?? null,
            psxg_source: (row.psxg_source as string | null) ?? null,
            payload: row.payload,
          });
        }
        for (const mid of slice) {
          const rows = byMatch.get(mid) ?? [];
          const hasProviderXg = rows.some((r) => {
            if (
              r.xg_source === "sportmonks" ||
              r.xg_source === "understat" ||
              r.xg_source === "xgscore" ||
              r.xg_source === "wyscout"
            ) {
              return true;
            }
            const provider = (r.payload as { xg_provider?: string } | null)?.xg_provider;
            if (
              provider === "sportmonks" ||
              provider === "understat" ||
              provider === "xgscore" ||
              provider === "wyscout"
            ) {
              return true;
            }
            const p = r.payload as { xg_proxy?: boolean } | null;
            return p?.xg_proxy === false;
          });
          if (proxyOnly && !refreshExpected) {
            if (!hasProviderXg) gapIds.push(mid);
            continue;
          }
          // --refresh-expected: any missing provider Expected metric.
          const hasProviderPsxg = rows.some((r) => {
            if (r.psxg_source === "sportmonks") return true;
            const p = r.payload as { psxg_proxy?: boolean } | null;
            return p?.psxg_proxy === false;
          });
          const hasProviderSetPiece = rows.some((r) => {
            const p = r.payload as {
              set_piece_xg_proxy?: boolean;
              set_piece_xg_source?: string;
            } | null;
            if (p?.set_piece_xg_source === "sportmonks") return true;
            return p?.set_piece_xg_proxy === false;
          });
          if (!hasProviderXg || !hasProviderPsxg || !hasProviderSetPiece) {
            gapIds.push(mid);
          }
        }
      }
      ids = gapIds;
    }

    if (limit && Number.isFinite(limit) && limit > 0) {
      ids = ids.slice(0, limit);
    }

    console.log(
      JSON.stringify(
        {
          seasonId,
          finishedMatches: ids.length,
          sample: (matches ?? []).slice(0, 3).map((m) => ({
            sm_id: m.sm_id,
            league: m.league_sm_id,
            date: m.match_date,
          })),
        },
        null,
        2
      )
    );

    if (!ids.length) continue;

    const chunks = chunkIds(ids, chunkSize);
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i]!;
      console.log(
        `season ${seasonId}: chunk ${i + 1}/${chunks.length} (${chunk.length} fixtures)`
      );
      const summary = await ingestFixturesByIds(supabase, chunk, {
        client,
        buildFeatures: false,
        dryRun,
        // Deep scan: older Expected rows sit far down the newest-first feed.
        // 80 pages was enough for same-week FT but wiped mid-season coverage
        // when re-ingest missed 5304 and preserve had to carry the row.
        expectedXgMaxScanPages: Number(argValue("scan-pages") ?? 400),
      });
      totalAttempted += summary.attempted;
      totalOk += summary.ok;
      totalFlagged += summary.flagged;
      totalFailed += summary.failed;
      if (summary.errors.length) {
        console.warn(summary.errors.slice(0, 10).join("\n"));
      }
      if (i < chunks.length - 1 && pauseMs > 0 && !dryRun) {
        console.log(`pausing ${pauseMs}ms before next chunk (rate budget)`);
        await sleep(pauseMs);
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        attempted: totalAttempted,
        ok: totalOk,
        flagged: totalFlagged,
        failed: totalFailed,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
