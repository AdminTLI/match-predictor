/**
 * Quantify glpm_odds_snapshots ↔ finished match coverage (id + fuzzy).
 * Usage: npx tsx scripts/diagnose-odds-join.ts
 */
import fs from "fs";
import path from "path";
import {
  PRIOR_GLPM_SEASON_IDS_2025_26,
  DEFAULT_GLPM_SEASON_IDS_2026_27,
} from "../src/lib/sportmonks/constants";
import { fetchAllRows } from "../src/lib/nations-league/fetch-all-rows";
import { tryCreateServiceClient } from "../src/lib/supabase";
import {
  buildPreMatchOddsIndex,
  type MatchJoinTarget,
  type OddsSnapshotRow,
} from "../src/lib/value-opportunities/odds-join";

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

async function main() {
  loadEnvLocal();
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const seasons = [
    ...PRIOR_GLPM_SEASON_IDS_2025_26,
    ...DEFAULT_GLPM_SEASON_IDS_2026_27,
  ];

  const matches = await fetchAllRows<{
    sm_id: number;
    season_id: number;
    match_date: string | null;
    kickoff_at: string | null;
    home_team_sm_id: number;
    away_team_sm_id: number;
    league_sm_id: number;
    home_score: number | null;
    away_score: number | null;
  }>({
    supabase,
    table: "glpm_matches",
    select:
      "sm_id,season_id,match_date,kickoff_at,home_team_sm_id,away_team_sm_id,league_sm_id,home_score,away_score",
    filter: (q) => q.in("season_id", [...seasons]),
  });

  const finished = matches.filter(
    (m) => m.home_score != null && m.away_score != null
  );
  const teamIds = [
    ...new Set(finished.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id])),
  ];
  const teams = await fetchAllRows<{ sm_id: number; name: string }>({
    supabase,
    table: "glpm_teams",
    select: "sm_id,name",
    filter: (q) => q.in("sm_id", teamIds),
  });
  const nameById = new Map(teams.map((t) => [t.sm_id, t.name]));

  const targets: MatchJoinTarget[] = finished
    .map((m) => ({
      sm_id: m.sm_id,
      home_name: nameById.get(m.home_team_sm_id) ?? "",
      away_name: nameById.get(m.away_team_sm_id) ?? "",
      kickoff_at: m.kickoff_at,
      match_date: m.match_date,
      season_id: m.season_id,
      league_sm_id: m.league_sm_id,
    }))
    .filter((m) => m.home_name && m.away_name);

  const snapshots = await fetchAllRows<OddsSnapshotRow>({
    supabase,
    table: "glpm_odds_snapshots",
    select:
      "match_sm_id,selection,decimal_odds,captured_at,home_team,away_team,commence_time,league_sm_id,book,source",
  });

  const { index, coverage } = buildPreMatchOddsIndex(snapshots, targets);

  const s2526 = new Set(PRIOR_GLPM_SEASON_IDS_2025_26);
  const s2627 = new Set(DEFAULT_GLPM_SEASON_IDS_2026_27);
  let matches2526 = 0;
  let matches2627 = 0;
  let sel2526 = 0;
  let sel2627 = 0;
  for (const [seasonId, bucket] of Object.entries(coverage.bySeason)) {
    const sid = Number(seasonId);
    if (s2526.has(sid)) {
      matches2526 += bucket.matches;
      sel2526 += bucket.selections;
    }
    if (s2627.has(sid)) {
      matches2627 += bucket.matches;
      sel2627 += bucket.selections;
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    finishedMatches: finished.length,
    ...coverage,
    seasonSplit: {
      "25/26": { matchesWithOdds: matches2526, selections: sel2526 },
      "26/27": { matchesWithOdds: matches2627, selections: sel2627 },
    },
    indexSize: index.size,
  };

  const outDir = path.join(process.cwd(), "data/glpm/backtests");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "odds-join-coverage.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  console.log(`Wrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
