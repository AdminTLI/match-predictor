/**
 * Expanding-window weekly retrain (no SportMonks fetch).
 *
 * For each ISO week start W, trains engines on matches with match_date < W
 * and persists primaries/overlay at as_of = W-1 day.
 *
 * Usage:
 *   npx tsx scripts/glpm-weekly-expanding-retrain.ts --season-id 28083
 *   npx tsx scripts/glpm-weekly-expanding-retrain.ts --all --min-matches 6
 *   npx tsx scripts/glpm-weekly-expanding-retrain.ts --season-id 28083 --max-weeks 3 --dry-run
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { reapplySeasonRatingOverlay } from "../src/lib/glpm/understat-season-overlay";
import { fetchAllRows } from "../src/lib/nations-league/fetch-all-rows";
import {
  SM_SEASON_2026_27,
} from "../src/lib/sportmonks/constants";
import { tryCreateServiceClient } from "../src/lib/supabase";

const ROOT = process.cwd();

const PRODUCT_SEASONS = [
  SM_SEASON_2026_27.PREMIER_LEAGUE,
  SM_SEASON_2026_27.CHAMPIONSHIP,
  SM_SEASON_2026_27.EREDIVISIE,
  SM_SEASON_2026_27.EERSTE_DIVISIE,
  SM_SEASON_2026_27.BUNDESLIGA,
  SM_SEASON_2026_27.SERIE_A,
  SM_SEASON_2026_27.LA_LIGA,
];

const TRAIN_SCRIPTS = [
  "glpm:attack-train",
  "glpm:defence-train",
  "glpm:goalkeeper-train",
  "glpm:build-up-train",
  "glpm:possession-train",
  "glpm:pressing-train",
  "glpm:finishing-train",
];

function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const [key, ...rest] = t.split("=");
    const val = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1] ?? null;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function isoWeekStartUtc(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d.toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 5): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!/521|502|503|JSON could not be generated|fetch failed/i.test(msg) && i > 0) {
        throw err;
      }
      const wait = 4000 * (i + 1);
      console.warn(`retry ${i + 1}/${attempts} after ${wait}ms (${msg.slice(0, 80)})`);
      await sleep(wait);
    }
  }
  throw last;
}

function run(cmd: string, args: string[]): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: ROOT,
      env: process.env,
      stdio: ["inherit", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk: Buffer | string) => {
      const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
      stdout += text;
      process.stdout.write(text);
    });
    child.stderr?.on("data", (chunk: Buffer | string) => {
      const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
      stderr += text;
      process.stderr.write(text);
    });
    child.on("close", (status) => resolve({ status, stdout, stderr }));
    child.on("error", (err) =>
      resolve({
        status: 1,
        stdout,
        stderr: err instanceof Error ? err.message : String(err),
      })
    );
  });
}

async function weekStartsForSeason(seasonId: number): Promise<string[]> {
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  const matches = await fetchAllRows<{ match_date: string | null }>({
    supabase,
    table: "glpm_matches",
    select: "match_date",
    filter: (q) =>
      q
        .eq("season_id", seasonId)
        .not("home_score", "is", null)
        .not("away_score", "is", null),
  });
  const days = matches
    .map((m) => (m.match_date ? String(m.match_date).slice(0, 10) : ""))
    .filter(Boolean)
    .sort();
  if (!days.length) return [];
  const first = isoWeekStartUtc(days[0]!);
  const lastMatch = days[days.length - 1]!;
  const today = new Date().toISOString().slice(0, 10);
  const end = lastMatch < today ? addDays(isoWeekStartUtc(today), 7) : addDays(isoWeekStartUtc(today), 7);
  const out: string[] = [];
  let cursor = first;
  while (cursor <= end) {
    out.push(cursor);
    cursor = addDays(cursor, 7);
  }
  return out;
}

async function finishedCountBefore(seasonId: number, untilDate: string): Promise<number> {
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  const rows = await withRetry(() =>
    fetchAllRows<{ sm_id: number; match_date: string | null }>({
      supabase,
      table: "glpm_matches",
      select: "sm_id,match_date",
      filter: (q) =>
        q.eq("season_id", seasonId).not("home_score", "is", null),
    })
  );
  return rows.filter((r) => String(r.match_date ?? "").slice(0, 10) < untilDate)
    .length;
}

async function retrainWeek(input: {
  seasonId: number;
  untilDate: string;
  asOfDate: string;
  skipEngines: boolean;
  skipBayesian: boolean;
  dryRun: boolean;
}): Promise<Record<string, unknown>> {
  const extra = [
    "--season-id",
    String(input.seasonId),
    "--until-date",
    input.untilDate,
    "--as-of-date",
    input.asOfDate,
    "--no-artifacts",
  ];
  const summary: Record<string, unknown> = {
    seasonId: input.seasonId,
    untilDate: input.untilDate,
    asOfDate: input.asOfDate,
  };
  if (input.dryRun) {
    summary.dryRun = true;
    return summary;
  }
  if (!input.skipEngines) {
    for (const script of TRAIN_SCRIPTS) {
      console.log(`\n  train ${script}`);
      const out = await run("npm", ["run", script, "--", ...extra]);
      if (out.status !== 0) {
        throw new Error(`${script} failed for season ${input.seasonId} until ${input.untilDate}`);
      }
    }
  }
  const assemble = await run("npm", [
    "run",
    "glpm:assemble-vectors",
    "--",
    "--season-id",
    String(input.seasonId),
    "--as-of",
    input.asOfDate,
  ]);
  if (assemble.status !== 0) {
    throw new Error(`assemble failed for ${input.seasonId} @ ${input.asOfDate}`);
  }
  if (!input.skipBayesian) {
    const bayes = await run("npm", [
      "run",
      "glpm:bayesian-update",
      "--",
      "--season-id",
      String(input.seasonId),
      "--until-date",
      input.untilDate,
    ]);
    if (bayes.status !== 0) {
      console.warn(`bayesian failed (continuing): season ${input.seasonId}`);
    }
  }
  const overlay = await reapplySeasonRatingOverlay(input.seasonId, ROOT, {
    untilDate: input.untilDate,
    asOfDate: input.asOfDate,
  });
  summary.overlay = overlay;
  return summary;
}

async function main() {
  loadEnvLocal();
  const oneSeason = argValue("--season-id");
  const maxWeeks = argValue("--max-weeks") ? Number(argValue("--max-weeks")) : null;
  const minMatches = Number(argValue("--min-matches") ?? "6");
  const skipEnginesFlag = hasFlag("--skip-engines");
  const engineStride = Math.max(1, Number(argValue("--engine-stride") ?? "1"));
  const skipBayesian = !hasFlag("--bayesian");
  const dryRun = hasFlag("--dry-run");
  const all = hasFlag("--all") || !oneSeason;
  const seasons = oneSeason && !hasFlag("--all")
    ? [Number(oneSeason)]
    : PRODUCT_SEASONS;

  const logDir = path.join(ROOT, "data/glpm/backtests/weekly-expanding");
  fs.mkdirSync(logDir, { recursive: true });
  const jobs: Record<string, unknown>[] = [];

  for (const seasonId of seasons) {
    const weeks = await weekStartsForSeason(seasonId);
    const sliced = maxWeeks != null ? weeks.slice(0, maxWeeks) : weeks;
    console.log(`\n=== Season ${seasonId} weeks=${sliced.length} minMatches=${minMatches} engineStride=${engineStride} ===`);
    let trainedWeekIndex = 0;
    for (const untilDate of sliced) {
      const asOfDate = addDays(untilDate, -1);
      const n = await finishedCountBefore(seasonId, untilDate);
      if (n < minMatches) {
        console.log(`skip ${untilDate} (finished=${n} < ${minMatches})`);
        continue;
      }
      const skipEngines =
        skipEnginesFlag || (trainedWeekIndex % engineStride !== 0);
      trainedWeekIndex += 1;
      console.log(`\nweek until ${untilDate} as_of ${asOfDate} finished=${n} engines=${skipEngines ? "skip" : "train"}`);
      const t0 = Date.now();
      try {
        const summary = await retrainWeek({
          seasonId,
          untilDate,
          asOfDate,
          skipEngines,
          skipBayesian,
          dryRun,
        });
        summary.finishedBefore = n;
        summary.ms = Date.now() - t0;
        jobs.push(summary);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`week failed ${seasonId} ${untilDate}: ${message}`);
        jobs.push({
          seasonId,
          untilDate,
          asOfDate,
          error: message,
          ms: Date.now() - t0,
        });
      }
    }
  }

  const outPath = path.join(logDir, `retrain-log-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), jobs }, null, 2));
  console.log(`\nWrote ${outPath} (${jobs.length} week jobs)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
