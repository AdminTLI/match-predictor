/**
 * Ingest OddsPortal closing-style odds for one GLPM league (results listing).
 *
 * Usage:
 *   npx tsx scripts/oddsportal-ingest-league.ts --league laliga
 *   npx tsx scripts/oddsportal-ingest-league.ts --league serie-a --limit 3 --dry-run
 *   npx tsx scripts/oddsportal-ingest-league.ts --league bundesliga --from-export data/op-bundesliga.jsonl
 */

import { parseLineFromRowId } from "@/lib/glpm/parse-odds-row-line";
import {
  persistOddsSnapshots,
  type OddsSnapshotInsert,
} from "@/lib/glpm/odds-snapshots";
import { fetchAllRows } from "@/lib/nations-league/fetch-all-rows";
import {
  fetchMatchEventDat,
  loadArchiveIndex,
  loadProviderNames,
  OP_BETTING_TYPE,
  type ArchiveRow,
} from "@/lib/oddsportal/client";
import {
  ODDSPORTAL_LEAGUES,
  oddsPortalLeagueBySlug,
  type OddsPortalLeagueConfig,
} from "@/lib/oddsportal/leagues";
import { parseDatToRowLines } from "@/lib/oddsportal/parse-markets";
import { findMatchingEvent } from "@/lib/odds-api/match-teams";
import { tryCreateServiceClient } from "@/lib/supabase";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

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
const REQUIRED_PREFIXES = ["1x2", "dnb", "dc", "ou", "ah", "eh", "btts"] as const;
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
  let league: string | null = null;
  let limit: number | null = null;
  let dryRun = false;
  let exportPath: string | null = null;
  let fromExport: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--league" && argv[i + 1]) {
      league = argv[i + 1]!;
      i++;
    } else if (argv[i] === "--limit" && argv[i + 1]) {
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
  return { league, limit, dryRun, exportPath, fromExport };
}

function kickoffIso(ts: number): string {
  return new Date(ts * 1000).toISOString();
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

function dedupeRows(
  rows: ArchiveRow[],
  tournamentNames: string[]
): ArchiveRow[] {
  const allowed = new Set(tournamentNames.map((n) => n.toLowerCase()));
  const seen = new Set<string>();
  const out: ArchiveRow[] = [];
  for (const r of rows) {
    const id = r.encodeEventId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const t = (r["tournament-name"] ?? "").toLowerCase();
    if (t && allowed.size) {
      const ok = [...allowed].some((a) => t.includes(a) || a.includes(t));
      if (!ok) continue;
    }
    out.push(r);
  }
  return out;
}

type NamedMatch = {
  sm_id: number;
  home_team: string;
  away_team: string;
  commence_time?: string;
};

async function loadJoinTargets(cfg: OddsPortalLeagueConfig): Promise<NamedMatch[]> {
  const supabase = tryCreateServiceClient();
  if (!supabase) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY (needed to join match_sm_id)");
  }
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
      q.eq("league_sm_id", cfg.leagueSmId).in("season_id", cfg.seasonIds),
  });
  const teamIds = [
    ...new Set(matches.flatMap((m) => [m.home_team_sm_id, m.away_team_sm_id])),
  ];
  if (!teamIds.length) return [];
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
    const k =
      row.odds_event_id ?? `${row.home_team}|${row.away_team}|${row.commence_time}`;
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
  cfg: OddsPortalLeagueConfig,
  match: ArchiveRow,
  lines: { rowId: string; price: number; book: string }[]
): OddsSnapshotInsert[] {
  const capturedAt = kickoffIso(match["date-start-timestamp"]);
  return lines.map((line) => ({
    match_sm_id: null,
    league_sm_id: cfg.leagueSmId,
    sport_key: cfg.sportKey,
    odds_event_id: match.encodeEventId,
    home_team: match["home-name"],
    away_team: match["away-name"],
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

async function fetchMarketWithRetry(
  encodeEventId: string,
  bettingTypeId: number
) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fetchMatchEventDat(
        encodeEventId,
        bettingTypeId,
        2,
        REQUEST_GAP_MS
      );
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  throw lastErr;
}

function coverageForEvent(rowIds: string[]): string[] {
  const prefixes = new Set(rowIds.map((id) => id.split("-")[0] ?? id));
  return REQUIRED_PREFIXES.filter((p) => !prefixes.has(p));
}

async function scrapeSnapshots(
  cfg: OddsPortalLeagueConfig,
  limit: number | null
): Promise<OddsSnapshotInsert[]> {
  console.log(`Loading ${cfg.label} match index from OddsPortal…`);
  const index = await loadArchiveIndex(cfg.resultsUrl, REQUEST_GAP_MS);
  const matches = dedupeRows(index.rows, cfg.tournamentNames);
  console.log(
    `  Archive pages=${index.pageCount} reportedTotal=${index.reportedTotal} fetched=${index.rows.length} uniqueLeague=${matches.length}`
  );
  if (index.reportedTotal > 0 && index.rows.length < index.reportedTotal) {
    throw new Error(
      `Pagination incomplete: fetched ${index.rows.length} of ${index.reportedTotal} rows`
    );
  }

  const slice = limit != null ? matches.slice(0, limit) : matches;
  console.log(`Matches to process: ${slice.length}`);

  const providerNames = await loadProviderNames();
  const allSnapshots: OddsSnapshotInsert[] = [];
  let errors = 0;
  const missingMarkets: string[] = [];
  const emptyEvents: string[] = [];

  for (let i = 0; i < slice.length; i++) {
    const m = slice[i]!;
    const label = `${m["home-name"]} vs ${m["away-name"]} (${m.encodeEventId})`;
    process.stdout.write(`[${i + 1}/${slice.length}] ${label}… `);
    const matchLines: { rowId: string; price: number; book: string }[] = [];

    try {
      for (const bt of MARKETS) {
        const dat = await fetchMarketWithRetry(m.encodeEventId, bt);
        const back = dat.d?.oddsdata?.back;
        if (!back || !Object.keys(back).length) continue;
        matchLines.push(...parseDatToRowLines(back, bt, providerNames));
      }
      const missing = coverageForEvent(matchLines.map((l) => l.rowId));
      if (!matchLines.length) emptyEvents.push(label);
      if (missing.length) {
        missingMarkets.push(`${label}: missing ${missing.join(",")}`);
      }
      console.log(
        `${matchLines.length} selections${missing.length ? ` (gap: ${missing.join(",")})` : ""}`
      );
      allSnapshots.push(...toSnapshots(cfg, m, matchLines));
    } catch (e) {
      errors++;
      emptyEvents.push(label);
      console.log(`error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  console.log(
    `Prepared ${allSnapshots.length} snapshot rows (${errors} match errors, ${emptyEvents.length} empty, ${missingMarkets.length} with market gaps).`
  );
  if (missingMarkets.length) {
    console.log("Market gaps:");
    for (const line of missingMarkets.slice(0, 20)) console.log(`  ${line}`);
    if (missingMarkets.length > 20) {
      console.log(`  … ${missingMarkets.length - 20} more`);
    }
  }
  if (emptyEvents.length) {
    console.log("Empty / failed events:");
    for (const line of emptyEvents.slice(0, 20)) console.log(`  ${line}`);
  }
  if (errors > 0 || emptyEvents.length > 0) {
    throw new Error(
      `${cfg.label}: ${errors} fetch errors and ${emptyEvents.length} empty events — aborting upload`
    );
  }
  return allSnapshots;
}

async function persistSnapshots(allSnapshots: OddsSnapshotInsert[], writePath: string | null) {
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
      process.exit(1);
    }
    inserted += res.inserted;
  }
  console.log(`Inserted ${inserted} rows into glpm_odds_snapshots (source=${SOURCE}).`);

  const supabase = tryCreateServiceClient();
  if (!supabase) return;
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
  console.log(
    `Patched match_sm_id on existing snapshot rows: ${patched} (events=${byEvent.size}).`
  );
}

async function main() {
  loadEnvLocal();
  const { league, limit, dryRun, exportPath, fromExport } = parseArgs(
    process.argv.slice(2)
  );
  const cfg = league ? oddsPortalLeagueBySlug(league) : undefined;
  if (!cfg) {
    console.error(
      `Unknown --league. Use one of: ${ODDSPORTAL_LEAGUES.map((l) => l.slug).join(", ")}`
    );
    process.exit(1);
  }

  const defaultExport = path.join(
    process.cwd(),
    "data",
    `oddsportal-${cfg.slug}.jsonl`
  );
  const writePath = exportPath ?? fromExport ?? defaultExport;

  const allSnapshots = fromExport
    ? loadSnapshotsFromJsonl(fromExport)
    : await scrapeSnapshots(cfg, limit);

  if (fromExport) {
    console.log(`Loaded ${allSnapshots.length} rows from ${fromExport}`);
  }

  console.log("Joining SportMonks match_sm_id…");
  const pool = await loadJoinTargets(cfg);
  console.log(`  SportMonks fixtures in pool: ${pool.length}`);
  const join = attachMatchSmIds(allSnapshots, pool);
  console.log(
    `  Linked events: ${join.linkedEvents}; unresolved: ${join.unresolvedEvents}`
  );
  if (join.unresolvedLabels.length) {
    console.log("  Unresolved:");
    for (const label of join.unresolvedLabels.slice(0, 40)) {
      console.log(`    - ${label}`);
    }
    if (join.unresolvedLabels.length > 40) {
      console.log(`    … ${join.unresolvedLabels.length - 40} more`);
    }
  }

  if (dryRun) {
    console.log(`Dry run: ${allSnapshots.length} rows, no upload.`);
    return;
  }

  mkdirSync(path.dirname(writePath), { recursive: true });
  writeFileSync(
    writePath,
    `${allSnapshots.map((r) => JSON.stringify(r)).join("\n")}\n`,
    "utf8"
  );
  console.log(`Wrote ${allSnapshots.length} rows to ${writePath}`);

  await persistSnapshots(allSnapshots, writePath);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
