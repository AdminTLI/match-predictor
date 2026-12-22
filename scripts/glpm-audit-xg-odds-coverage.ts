/**
 * Phase 0 coverage audit: finished matches, provider xG, odds snapshots.
 * Usage: npx tsx scripts/glpm-audit-xg-odds-coverage.ts
 */
import fs from "node:fs";
import path from "node:path";
import { fetchAllRows } from "../src/lib/nations-league/fetch-all-rows";
import { SM_SEASON_2026_27 } from "../src/lib/sportmonks/constants";
import { tryCreateServiceClient } from "../src/lib/supabase";
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";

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

const PRODUCT = [
  SM_SEASON_2026_27.PREMIER_LEAGUE,
  SM_SEASON_2026_27.CHAMPIONSHIP,
  SM_SEASON_2026_27.EREDIVISIE,
  SM_SEASON_2026_27.EERSTE_DIVISIE,
  SM_SEASON_2026_27.BUNDESLIGA,
  SM_SEASON_2026_27.SERIE_A,
  SM_SEASON_2026_27.LA_LIGA,
];

async function main() {
  loadEnvLocal();
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("no supabase");

  const matches = await fetchAllRows<{
    sm_id: number;
    season_id: number;
    league_sm_id: number;
    match_date: string | null;
    home_score: number | null;
  }>({
    supabase,
    table: "glpm_matches",
    select: "sm_id,season_id,league_sm_id,match_date,home_score",
    filter: (q) => q.in("season_id", PRODUCT),
  });
  const finished = matches.filter((m) => m.home_score != null);
  const matchIds = finished.map((m) => m.sm_id);

  const stats = await fetchAllRows<{
    match_sm_id: number;
    xg: number | null;
    xg_source: string | null;
  }>({
    supabase,
    table: "glpm_match_team_stats",
    select: "match_sm_id,xg,xg_source",
    filter: (q) => q.in("match_sm_id", matchIds.slice(0, 8000)),
  });

  const xgByMatch = new Map<number, { any: boolean; provider: boolean }>();
  for (const s of stats) {
    const cur = xgByMatch.get(s.match_sm_id) ?? { any: false, provider: false };
    if (s.xg != null) cur.any = true;
    const src = String(s.xg_source ?? "").toLowerCase();
    if (s.xg != null && src && !src.includes("proxy")) cur.provider = true;
    xgByMatch.set(s.match_sm_id, cur);
  }

  const odds = await fetchAllRows<{
    source: string | null;
    book: string | null;
    captured_at: string | null;
    match_sm_id: number | null;
    league_sm_id: number;
  }>({
    supabase,
    table: "glpm_odds_snapshots",
    select: "source,book,captured_at,match_sm_id,league_sm_id",
  });

  const bySeason: Record<string, unknown> = {};
  for (const sid of PRODUCT) {
    const rows = finished.filter((m) => m.season_id === sid);
    const withXg = rows.filter((m) => xgByMatch.get(m.sm_id)?.any).length;
    const withProvider = rows.filter((m) => xgByMatch.get(m.sm_id)?.provider).length;
    const dates = rows.map((m) => String(m.match_date ?? "").slice(0, 10)).filter(Boolean).sort();
    const league = rows[0]?.league_sm_id;
    bySeason[String(sid)] = {
      league: league != null ? GLPM_LEAGUE_META[league]?.name ?? league : null,
      finished: rows.length,
      withAnyXg: withXg,
      withProviderXg: withProvider,
      fill: rows.length ? withProvider / rows.length : 0,
      first: dates[0] ?? null,
      last: dates.at(-1) ?? null,
    };
  }

  const bySource: Record<string, { rows: number; matches: number; min: string | null; max: string | null }> = {};
  for (const o of odds) {
    const src = (o.source || o.book || "unknown").toLowerCase();
    const bucket = bySource[src] ?? { rows: 0, matches: 0, min: null, max: null };
    bucket.rows += 1;
    const cap = o.captured_at ? o.captured_at.slice(0, 10) : null;
    if (cap && (!bucket.min || cap < bucket.min)) bucket.min = cap;
    if (cap && (!bucket.max || cap > bucket.max)) bucket.max = cap;
    bySource[src] = bucket;
  }
  for (const src of Object.keys(bySource)) {
    const ids = new Set(
      odds.filter((o) => (o.source || o.book || "unknown").toLowerCase() === src && o.match_sm_id != null).map((o) => o.match_sm_id)
    );
    bySource[src]!.matches = ids.size;
  }

  const out = {
    generatedAt: new Date().toISOString(),
    finishedMatches: finished.length,
    oddsRows: odds.length,
    bySeason,
    oddsBySource: bySource,
  };
  const dir = path.join(process.cwd(), "data/glpm/backtests/weekly-expanding");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "coverage-audit.json");
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  console.log(`Wrote ${file}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
