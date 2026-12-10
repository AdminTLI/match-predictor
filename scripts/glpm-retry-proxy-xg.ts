/**
 * Re-ingest finished fixtures that still only have shot-proxy xG.
 *
 * Usage:
 *   npx tsx scripts/glpm-retry-proxy-xg.ts
 *   npx tsx scripts/glpm-retry-proxy-xg.ts --season=28083
 *   npx tsx scripts/glpm-retry-proxy-xg.ts --limit=40
 */
import fs from "fs";
import path from "path";
import { ingestFixturesByIds } from "../src/lib/glpm/sportmonks/ingestFixturesBatch";
import {
  SM_SEASON_2026_27,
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

function isProxyStat(row: {
  xg_source: string | null;
  payload: unknown;
}): boolean {
  if (
    row.xg_source === "sportmonks" ||
    row.xg_source === "understat" ||
    row.xg_source === "xgscore" ||
    row.xg_source === "wyscout"
  ) {
    return false;
  }
  const provider =
    row.payload && typeof row.payload === "object"
      ? (row.payload as { xg_provider?: string }).xg_provider
      : undefined;
  if (
    provider === "sportmonks" ||
    provider === "understat" ||
    provider === "xgscore" ||
    provider === "wyscout"
  ) {
    return false;
  }
  if (!row.payload || typeof row.payload !== "object") return true;
  const payload = row.payload as { xg_proxy?: boolean };
  if (typeof payload.xg_proxy === "boolean") return payload.xg_proxy;
  return row.xg_source == null;
}

async function main() {
  loadEnvLocal();
  const seasonRaw = argValue("season") ?? argValue("seasons");
  const limitRaw = argValue("limit");
  const seasonIds = seasonRaw
    ? seasonRaw
        .split(",")
        .map((s) => Number(s.trim()))
        .filter(Number.isFinite)
    : Object.values(SM_SEASON_2026_27);
  const limit = limitRaw ? Number(limitRaw) : undefined;

  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const { data: matches, error } = await supabase
    .from("glpm_matches")
    .select("sm_id, season_id, match_date")
    .in("season_id", seasonIds)
    .not("home_score", "is", null)
    .not("away_score", "is", null)
    .order("match_date", { ascending: false });
  if (error) throw new Error(error.message);

  const matchIds = [...new Set((matches ?? []).map((m) => Number(m.sm_id)))];
  const proxyIds: number[] = [];

  for (const chunk of chunkIds(matchIds, 100)) {
    const { data: stats } = await supabase
      .from("glpm_match_team_stats")
      .select("match_sm_id,xg_source,payload")
      .in("match_sm_id", chunk);
    const byMatch = new Map<number, Array<{ xg_source: string | null; payload: unknown }>>();
    for (const row of stats ?? []) {
      const list = byMatch.get(row.match_sm_id) ?? [];
      list.push(row);
      byMatch.set(row.match_sm_id, list);
    }
    for (const [mid, rows] of byMatch) {
      if (!rows.length) continue;
      if (rows.every(isProxyStat)) proxyIds.push(mid);
    }
  }

  const target =
    limit && Number.isFinite(limit) && limit > 0
      ? proxyIds.slice(0, limit)
      : proxyIds;

  console.log(
    JSON.stringify(
      {
        seasonIds,
        proxyRemaining: proxyIds.length,
        ingesting: target.length,
        sample: target.slice(0, 8),
      },
      null,
      2
    )
  );

  if (!target.length) {
    console.log("Nothing to retry.");
    return;
  }

  const client = createSportmonksClient();
  const summary = await ingestFixturesByIds(supabase, target, {
    client,
    buildFeatures: false,
    expectedXgMaxScanPages: 400,
  });

  console.log(
    JSON.stringify(
      {
        attempted: summary.attempted,
        ok: summary.ok,
        failed: summary.failed,
        errors: summary.errors.slice(0, 10).map((e) => String(e).slice(0, 160)),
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
