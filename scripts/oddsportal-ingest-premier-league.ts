/**
 * Ingest OddsPortal closing-style odds for Premier League results (current season listing).
 *
 * Usage:
 *   npx tsx scripts/oddsportal-ingest-premier-league.ts
 *   npx tsx scripts/oddsportal-ingest-premier-league.ts --limit 5 --dry-run
 *   npx tsx scripts/oddsportal-ingest-premier-league.ts --from-export data/epl-oddsportal-odds.jsonl
 */

import { parseLineFromRowId } from "@/lib/glpm/parse-odds-row-line";
import {
  persistOddsSnapshots,
  type OddsSnapshotInsert,
} from "@/lib/glpm/odds-snapshots";
import { fetchAllRows } from "@/lib/nations-league/fetch-all-rows";
import {
  fetchMatchEventDat,
  loadAllArchiveRows,
  loadProviderNames,
  OP_BETTING_TYPE,
  type ArchiveRow,
} from "@/lib/oddsportal/client";
import { findMatchingEvent } from "@/lib/odds-api/match-teams";
import {
  SM_LEAGUE,
  SM_SEASON_2025_26,
  SM_SEASON_2026_27,
} from "@/lib/sportmonks/constants";
import { tryCreateServiceClient } from "@/lib/supabase";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const EPL_RESULTS =
  "https://www.oddsportal.com/football/england/premier-league/results/";
const SPORT_KEY = "soccer_epl";
const LEAGUE_SM_ID = SM_LEAGUE.PREMIER_LEAGUE;
const SOURCE = "oddsportal";

const MARKETS = [
  OP_BETTING_TYPE.DNB,
  OP_BETTING_TYPE.DC,
  OP_BETTING_TYPE["1X2"],
  OP_BETTING_TYPE.OU,
  OP_BETTING_TYPE.AH,
  OP_BETTING_TYPE.EH,
  OP_BETTING_TYPE.BTTS,
] as const;

const REQUEST_GAP_MS = 280;

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const [key, ...rest] = t.split("=");
    const val = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

function parseArgs(argv: string[]) {
  let limit: number | null = null;
  let dryRun = false;
  let exportPath: string | null = null;
  let fromExport: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--limit" && argv[i + 1]) {
      limit = Number(argv[i + 1]);
      i++;
    } else if (argv[i] === "--dry-run") dryRun = true;
    else if (argv[i] === "--export" && argv[i + 1]) {
      exportPath = argv[i + 1]!;
      i++;
    } else if (argv[i] === "--from-export" && argv[i + 1]) {
      fromExport = argv[i + 1]!;
      i++;
    }
  }
  return { limit, dryRun, exportPath, fromExport };
}

function loadSnapshotsFromJsonl(filePath: string): OddsSnapshotInsert[] {
  const text = readFileSync(filePath, "utf8");
  const rows: OddsSnapshotInsert[] = [];
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    rows.push(JSON.parse(t) as OddsSnapshotInsert);
  }
  return rows;
}

function kickoffIso(ts: number): string {
  return new Date(ts * 1000).toISOString();
}

function dedupeRows(rows: ArchiveRow[]): ArchiveRow[] {
  const seen = new Set<string>();
  const out: ArchiveRow[] = [];
  for (const r of rows) {
    const id = r.encodeEventId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if ((r["tournament-name"] ?? "").toLowerCase() !== "premier league") {
      continue;
    }
    out.push(r);
  }
  return out;
}

async function loadPremierLeagueIndex(): Promise<ArchiveRow[]> {
  const paginated = await loadAllArchiveRows(EPL_RESULTS, REQUEST_GAP_MS);
  console.log(`  Archive rows fetched: ${paginated.length}`);
  return dedupeRows(paginated);
}

type NamedMatch = {
  sm_id: number;
  home_team: string;
  away_team: string;
  commence_time?: string;
};

async function loadPremierLeagueJoinTargets(): Promise<NamedMatch[]> {
  const supabase = tryCreateServiceClient();
  if (!supabase) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY (needed to join match_sm_id)");
  }
  const seasonIds = [
    SM_SEASON_2026_27.PREMIER_LEAGUE,
    SM_SEASON_2025_26.PREMIER_LEAGUE,
  ];
  const matches = await fetchAllRows<{
    sm_id: number;
    kickoff_at: string | null;
    home_team_sm_id: number;
    away_team_sm_id: number;
  }>({
    supabase,
    table: "glpm_matches",
    select: "sm_id,kickoff_at,home_team_sm_id,away_team_sm_id",
    filter: (q) =>
      q.eq("league_sm_id", LEAGUE_SM_ID).in("season_id", seasonIds),
  });
  const teamIds = [
    ...new Set(matches.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id])),
  ];
  const teams = await fetchAllRows<{ sm_id: number; name: string }>({
    supabase,
    table: "glpm_teams",
    select: "sm_id,name",
    filter: (q) => q.in("sm_id", teamIds),
  });
  const nameById = new Map(teams.map((t) => [t.sm_id, t.name]));
  return matches
    .map((m) => ({
      sm_id: m.sm_id,
      home_team: nameById.get(m.home_team_sm_id) ?? "",
      away_team: nameById.get(m.away_team_sm_id) ?? "",
      commence_time: m.kickoff_at ?? undefined,
    }))
    .filter((m) => m.home_team && m.away_team);
}

function attachMatchSmIds(
  snapshots: OddsSnapshotInsert[],
  pool: NamedMatch[]
): { linkedEvents: number; unresolvedEvents: number; unresolvedLabels: string[] } {
  const byEvent = new Map<string, OddsSnapshotInsert[]>();
  for (const row of snapshots) {
    const k = row.odds_event_id ?? `${row.home_team}|${row.away_team}|${row.commence_time}`;
    const list = byEvent.get(k) ?? [];
    list.push(row);
    byEvent.set(k, list);
  }
  let linkedEvents = 0;
  let unresolvedEvents = 0;
  const unresolvedLabels: string[] = [];
  for (const rows of byEvent.values()) {
    const sample = rows[0]!;
    const hit = findMatchingEvent(
      pool,
      sample.home_team ?? "",
      sample.away_team ?? "",
      sample.commence_time
    );
    if (hit && hit.score >= 0.55) {
      linkedEvents += 1;
      for (const row of rows) row.match_sm_id = hit.event.sm_id;
    } else {
      unresolvedEvents += 1;
      unresolvedLabels.push(
        `${sample.home_team} vs ${sample.away_team} (${sample.odds_event_id ?? "?"})`
      );
    }
  }
  return { linkedEvents, unresolvedEvents, unresolvedLabels };
}

function toSnapshots(
  match: ArchiveRow,
  lines: { rowId: string; price: number; book: string }[]
): OddsSnapshotInsert[] {
  const capturedAt = kickoffIso(match["date-start-timestamp"]);
  const home = match["home-name"];
  const away = match["away-name"];
  return lines.map((line) => ({
    match_sm_id: null,
    league_sm_id: LEAGUE_SM_ID,
    sport_key: SPORT_KEY,
    odds_event_id: match.encodeEventId,
    home_team: home,
    away_team: away,
    commence_time: capturedAt,
    captured_at: capturedAt,
    book: line.book,
    market_key: line.rowId.split("-")[0] ?? line.rowId,
    selection: line.rowId,
    line: parseLineFromRowId(line.rowId),
    decimal_odds: line.price,
    implied_prob: 1 / line.price,
    fair_prob: null,
    source: SOURCE,
  }));
}

async function scrapeSnapshots(limit: number | null): Promise<OddsSnapshotInsert[]> {
  console.log("Loading Premier League match index from OddsPortal…");
  const matches = await loadPremierLeagueIndex();
  const slice = limit != null ? matches.slice(0, limit) : matches;
  console.log(`Matches to process: ${slice.length} (unique PL rows: ${matches.length})`);

  const providerNames = await loadProviderNames();
  console.log(`Provider name hints: ${Object.keys(providerNames).length}`);

  const allSnapshots: OddsSnapshotInsert[] = [];
  let errors = 0;

  for (let i = 0; i < slice.length; i++) {
    const m = slice[i]!;
    const label = `${m["home-name"]} vs ${m["away-name"]} (${m.encodeEventId})`;
    process.stdout.write(`[${i + 1}/${slice.length}] ${label}… `);
    const matchLines: { rowId: string; price: number; book: string }[] = [];

    try {
      for (const bt of MARKETS) {
        const dat = await fetchMatchEventDat(
          m.encodeEventId,
          bt,
          2,
          REQUEST_GAP_MS
        );
        const back = dat.d?.oddsdata?.back;
        if (!back || !Object.keys(back).length) continue;
        matchLines.push(...parseDatToRowLines(back, bt, providerNames));
      }
      console.log(`${matchLines.length} selections`);
      allSnapshots.push(...toSnapshots(m, matchLines));
    } catch (e) {
      errors++;
      console.log(`error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  console.log(
    `Prepared ${allSnapshots.length} snapshot rows (${errors} match errors).`
  );
  return allSnapshots;
}

async function main() {
  loadEnvLocal();
  const { limit, dryRun, exportPath, fromExport } = parseArgs(process.argv.slice(2));

  const allSnapshots = fromExport
    ? loadSnapshotsFromJsonl(fromExport)
    : await scrapeSnapshots(limit);

  if (fromExport) {
    console.log(`Loaded ${allSnapshots.length} rows from ${fromExport}`);
  }

  console.log("Joining SportMonks match_sm_id…");
  const pool = await loadPremierLeagueJoinTargets();
  console.log(`  SportMonks PL fixtures in pool: ${pool.length}`);
  const join = attachMatchSmIds(allSnapshots, pool);
  console.log(
    `  Linked events: ${join.linkedEvents}; unresolved: ${join.unresolvedEvents}`
  );
  if (join.unresolvedLabels.length) {
    console.log("  Unresolved (likely cup / non-league on OddsPortal listing):");
    for (const label of join.unresolvedLabels.slice(0, 25)) {
      console.log(`    - ${label}`);
    }
    if (join.unresolvedLabels.length > 25) {
      console.log(`    … ${join.unresolvedLabels.length - 25} more`);
    }
  }

  if (dryRun) {
    const byMatch = new Map<string, number>();
    for (const s of allSnapshots) {
      const k = s.odds_event_id ?? "?";
      byMatch.set(k, (byMatch.get(k) ?? 0) + 1);
    }
    console.log(`Dry run: would upsert ${byMatch.size} events. Sample rows:`);
    console.log(allSnapshots.slice(0, 8));
    return;
  }

  const writePath = exportPath ?? fromExport;
  if (writePath) {
    const lines = allSnapshots.map((r) => JSON.stringify(r));
    writeFileSync(writePath, `${lines.join("\n")}\n`, "utf8");
    console.log(`Wrote ${allSnapshots.length} rows to ${writePath}`);
  }

  const BATCH = 400;
  let inserted = 0;
  for (let i = 0; i < allSnapshots.length; i += BATCH) {
    const batch = allSnapshots.slice(i, i + BATCH);
    const res = await persistOddsSnapshots(batch);
    if (res.error) {
      console.error("Persist error:", res.error);
      if (writePath) {
        console.log("Snapshots were saved locally; skipping DB failure.");
        return;
      }
      console.error(
        "Tip: re-run with --export /path/to/epl-odds.jsonl to save locally without Supabase."
      );
      process.exit(1);
    }
    inserted += res.inserted;
  }
  console.log(`Inserted ${inserted} rows into glpm_odds_snapshots (source=${SOURCE}).`);

  const supabase = tryCreateServiceClient();
  if (supabase) {
    const byEvent = new Map<string, number>();
    for (const row of allSnapshots) {
      if (row.odds_event_id && row.match_sm_id != null) {
        byEvent.set(row.odds_event_id, row.match_sm_id);
      }
    }
    let patched = 0;
    for (const [oddsEventId, matchSmId] of byEvent) {
      const { error, count } = await supabase
        .from("glpm_odds_snapshots")
        .update({ match_sm_id: matchSmId }, { count: "exact" })
        .eq("source", SOURCE)
        .eq("odds_event_id", oddsEventId)
        .is("match_sm_id", null);
      if (error) {
        console.error(`match_sm_id patch failed for ${oddsEventId}:`, error.message);
        continue;
      }
      patched += count ?? 0;
    }
    console.log(`Patched match_sm_id on existing snapshot rows: ${patched} (events=${byEvent.size}).`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});