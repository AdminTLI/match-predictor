/**
 * Seed empty GLPM confidence layers from a donor league.
 *
 * New leagues have no locked market evaluations yet, so Reliability / Confidence
 * stay empty until night refresh scores finished locks. This copies a mature
 * donor layer so the Value board is usable immediately.
 *
 * Usage:
 *   npx tsx scripts/glpm-seed-confidence-from-donor.ts
 *   npx tsx scripts/glpm-seed-confidence-from-donor.ts --force
 */
import {
  GLPM_HOME_LEAGUE_IDS,
  glpmConfidenceVersionPrefix,
  loadGlpmCalibrationConfig,
  mergeGlpmCalibration,
} from "../src/lib/glpm/glpm-calibration-config";
import { GLPM_LEAGUE_META } from "../src/lib/glpm/live-scores/league-meta";
import { SM_LEAGUE } from "../src/lib/sportmonks/constants";
import { tryCreateServiceClient } from "../src/lib/supabase";
import type { ConfidenceLayerConfig } from "../src/lib/value-opportunities/confidence-layer";

/** Closest mature donor for each newly onboarded league. */
const DEFAULT_DONORS: Record<number, number> = {
  [SM_LEAGUE.LA_LIGA]: SM_LEAGUE.SERIE_A,
  [SM_LEAGUE.EERSTE_DIVISIE]: SM_LEAGUE.EREDIVISIE,
  [SM_LEAGUE.EKSTRAKLASA]: SM_LEAGUE.CHAMPIONSHIP,
};

function loadEnvLocal() {
  const fs = require("fs") as typeof import("fs");
  const path = require("path") as typeof import("path");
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

function leagueName(id: number): string {
  return GLPM_LEAGUE_META[id]?.name ?? `league ${id}`;
}

function cloneLayer(
  donor: ConfidenceLayerConfig,
  targetLeagueSmId: number
): ConfidenceLayerConfig {
  const now = new Date().toISOString();
  return {
    ...donor,
    version: `${glpmConfidenceVersionPrefix(targetLeagueSmId)}-seeded-${Date.now()}`,
    computedAt: now,
  };
}

async function seedOne(
  targetLeagueSmId: number,
  donorLeagueSmId: number,
  force: boolean
) {
  const supabase = tryCreateServiceClient();
  if (!supabase) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

  const targetName = leagueName(targetLeagueSmId);
  const donorName = leagueName(donorLeagueSmId);
  const current = await loadGlpmCalibrationConfig(targetLeagueSmId, supabase);
  const marketCount = Object.keys(current.confidenceLayer.markets ?? {}).length;
  if (marketCount > 0 && !force) {
    console.log(
      `[${targetName}] Already has ${marketCount} confidence market(s) (${current.confidenceLayer.version}) - skip (pass --force to overwrite).`
    );
    return;
  }

  const donor = await loadGlpmCalibrationConfig(donorLeagueSmId, supabase);
  const donorMarkets = Object.keys(donor.confidenceLayer.markets ?? {}).length;
  if (!donorMarkets) {
    console.log(
      `[${targetName}] Donor ${donorName} has an empty confidence layer - skip.`
    );
    return;
  }

  const seededLayer = cloneLayer(donor.confidenceLayer, targetLeagueSmId);
  const merged = mergeGlpmCalibration({
    ...current,
    confidenceLayer: seededLayer,
  });

  const { error } = await supabase.from("glpm_calibration_config").insert({
    league_sm_id: targetLeagueSmId,
    version: seededLayer.version,
    constants: merged,
    metrics: {
      note: `Seeded confidence layer from ${donorName} (${donor.confidenceLayer.version}) until local locked evaluations exist.`,
      seeded_from_league_sm_id: donorLeagueSmId,
      seeded_from_version: donor.confidenceLayer.version,
      confidence_markets: donorMarkets,
      confidence_train_n: seededLayer.trainN,
      confidence_holdout_n: seededLayer.holdoutN,
    },
    effective_from: new Date().toISOString(),
  });
  if (error) throw new Error(`[${targetName}] ${error.message}`);

  console.log(
    `[${targetName}] Seeded ${donorMarkets} market(s) from ${donorName} → ${seededLayer.version}`
  );
}

async function main() {
  loadEnvLocal();
  const force = process.argv.includes("--force");
  const argv = process.argv.slice(2);
  const leagueIdx = argv.indexOf("--league");
  const only =
    leagueIdx >= 0 && argv[leagueIdx + 1] != null
      ? [Number(argv[leagueIdx + 1])].filter(Number.isFinite)
      : Object.keys(DEFAULT_DONORS).map(Number);

  for (const target of only) {
    if (!GLPM_HOME_LEAGUE_IDS.includes(target)) {
      console.log(`Skip unsupported league ${target}`);
      continue;
    }
    const donor = DEFAULT_DONORS[target];
    if (donor == null) {
      console.log(`[${leagueName(target)}] No default donor configured - skip.`);
      continue;
    }
    await seedOne(target, donor, force);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
