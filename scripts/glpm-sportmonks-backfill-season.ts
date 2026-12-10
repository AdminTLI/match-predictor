/**
 * Backfill SportMonks fixtures for a season into GLPM.
 *
 * Uses multi-fixture fetch (50/chunk) + batched expected-xG + limited
 * concurrent DB ingest (same data as the old one-by-one path, fewer API round-trips).
 *
 * Usage:
 *   npx tsx scripts/glpm-sportmonks-backfill-season.ts <seasonId>
 *   npx tsx scripts/glpm-sportmonks-backfill-season.ts <seasonId> --limit 10
 *   npx tsx scripts/glpm-sportmonks-backfill-season.ts <seasonId> --completed-only
 *   npx tsx scripts/glpm-sportmonks-backfill-season.ts <seasonId> --completed-only --concurrency 4
 */
import fs from "node:fs";
import path from "node:path";
import { extractFixtureIds } from "../src/lib/glpm/sportmonks/fixtureSchedule";
import { ingestMatchFromSportmonksPayload } from "../src/lib/glpm/ingestMatch";
import { tryCreateServiceClient } from "../src/lib/supabase";
import {
  chunkIds,
  createSportmonksClient,
  PLAN_FIXTURE_INCLUDE,
} from "../src/lib/sportmonks/client";
import type { SmFixture } from "../src/lib/sportmonks/types";

const DEFAULT_FETCH_CHUNK = 50;
const DEFAULT_CONCURRENCY = 4;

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

function parseNumberFlag(args: string[], name: string): number | undefined {
  const idx = args.indexOf(name);
  if (idx < 0) return undefined;
  const n = Number(args[idx + 1]);
  return Number.isFinite(n) ? n : undefined;
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await worker(items[i]!, i);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  loadEnvLocal();
  const args = process.argv.slice(2);
  const forceFeatures = args.includes("--force-features");
  const completedOnly = args.includes("--completed-only");
  const skipFeatures = args.includes("--skip-features");
  const limit = parseNumberFlag(args, "--limit");
  const concurrency = Math.max(1, parseNumberFlag(args, "--concurrency") ?? DEFAULT_CONCURRENCY);
  const fetchChunk = Math.min(
    50,
    Math.max(1, parseNumberFlag(args, "--fetch-chunk") ?? DEFAULT_FETCH_CHUNK)
  );

  const valueFlags = new Set(["--limit", "--concurrency", "--fetch-chunk"]);
  const seasonArg = args.find((a, i) => {
    if (a.startsWith("-")) return false;
    const prev = args[i - 1];
    if (prev && valueFlags.has(prev)) return false;
    return a !== "true" && a !== "false";
  });

  if (!seasonArg) {
    console.error(
      "Usage: npx tsx scripts/glpm-sportmonks-backfill-season.ts <seasonId> [--limit N] [--completed-only] [--concurrency 4] [--fetch-chunk 50]"
    );
    process.exit(1);
  }

  const seasonId = Number(seasonArg);
  if (!Number.isFinite(seasonId)) {
    console.error(`Invalid seasonId: ${seasonArg}`);
    process.exit(1);
  }

  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const client = createSportmonksClient();
  const schedule = await client.getSeasonSchedule(seasonId);
  let fixtureIds = extractFixtureIds(schedule, { completedOnly });
  if (limit != null && Number.isFinite(limit)) fixtureIds = fixtureIds.slice(0, limit);

  const filterNote = completedOnly ? " (completed fixtures only)" : "";
  console.log(
    `Season ${seasonId}: ingesting ${fixtureIds.length} fixture(s)${filterNote}` +
      ` [multi-fetch ${fetchChunk}/chunk, concurrency ${concurrency}]...`
  );

  if (fixtureIds.length === 0) {
    console.warn(
      completedOnly
        ? "No completed fixtures found in the schedule. Future seasons have nothing to train on yet."
        : "No fixtures found in schedule payload."
    );
    return;
  }

  let ok = 0;
  let flagged = 0;
  let failed = 0;
  let processed = 0;
  const chunks = chunkIds(fixtureIds, fetchChunk);
  const t0 = Date.now();

  for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
    const chunk = chunks[chunkIndex]!;
    const chunkStart = Date.now();
    console.log(
      `\nChunk ${chunkIndex + 1}/${chunks.length}: fetching ${chunk.length} fixture(s) from SportMonks...`
    );

    const fetchStarted = Date.now();
    const res = await client.getFixturesMulti(chunk, PLAN_FIXTURE_INCLUDE);
    console.log(
      `  multi-fetch returned ${Array.isArray(res.data) ? res.data.length : 0} payload(s) in ${((Date.now() - fetchStarted) / 1000).toFixed(1)}s`
    );
    const page = Array.isArray(res.data) ? res.data : [];
    const byId = new Map<number, SmFixture>();
    for (const f of page) {
      if (f?.id != null) byId.set(Number(f.id), f);
    }

    const missing = chunk.filter((id) => !byId.has(id));
    if (missing.length) {
      console.warn(
        `  multi-fetch missed ${missing.length} id(s); falling back to single GET for those.`
      );
      for (const id of missing) {
        try {
          const one = await client.getFixture(id);
          const fixture =
            one && typeof one === "object" && "data" in one
              ? (one as { data: SmFixture }).data
              : (one as SmFixture);
          if (fixture?.id == null) fixture.id = id;
          byId.set(id, fixture);
        } catch (err) {
          failed += 1;
          processed += 1;
          console.error(
            `  fixture ${id} FETCH FAILED:`,
            err instanceof Error ? err.message : err
          );
        }
      }
    }

    // xG: prefer include=xGFixture on the multi-fetch. Skipping the separate
    // /expected/fixtures crawl avoids rate-limit stalls (~2000 entities/hour).
    // Provider xG already in DB is preserved on upsert when this path is proxy-only;
    // use `glpm:backfill-sm-expected-xg` (paced, league-by-league) to fill gaps.
    const fixtures = chunk
      .map((id) => byId.get(id))
      .filter((f): f is SmFixture => Boolean(f));
    console.log(`  ingesting ${fixtures.length} fixture(s) into Supabase...`);

    await mapPool(fixtures, concurrency, async (fixture) => {
      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const result = await ingestMatchFromSportmonksPayload(supabase, fixture, {
            forceFeatures,
            skipFeatures,
          });
          processed += 1;
          if (result.validationStatus === "flagged") flagged += 1;
          else ok += 1;
          console.log(
            `  fixture ${fixture.id}: ${result.validationStatus} (events=${result.eventCount}, features=${result.featuresBuilt}) [${processed}/${fixtureIds.length}]`
          );
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const retryable = /deadlock|could not serialize|40001/i.test(msg);
          if (retryable && attempt < maxAttempts) {
            console.warn(
              `  fixture ${fixture.id} retry ${attempt}/${maxAttempts}: ${msg}`
            );
            await new Promise((r) => setTimeout(r, 250 * attempt));
            continue;
          }
          failed += 1;
          processed += 1;
          console.error(`  fixture ${fixture.id} FAILED:`, msg);
        }
      }
    });

    const elapsedSec = ((Date.now() - chunkStart) / 1000).toFixed(1);
    console.log(`  chunk done in ${elapsedSec}s`);
  }

  const totalSec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(
    `\nDone: ok=${ok}, flagged=${flagged}, failed=${failed} (${totalSec}s total)`
  );
  // Allow a tiny number of fixture failures (rate limits / transient DB errors)
  // so a full season train is not aborted when the rest of the slate ingested.
  if (failed > 0 && (failed > 2 || ok < 30)) {
    process.exit(1);
  }
  if (failed > 0) {
    console.warn(
      `  warning: ${failed} fixture(s) failed but ok=${ok}; continuing so league-run can train`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
