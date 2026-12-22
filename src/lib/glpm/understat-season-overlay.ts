/**
 * Re-apply season A/D/FR overlays after ML assemble.
 *
 * Unified path for all GLPM product leagues (2026/27):
 *   1. SportMonks provider xG percentiles (when fill ≥70%)
 *   2. Standings GF/GA percentiles (fallback)
 *
 * Understat is no longer used for rating-vector A/D/FR (kept only for
 * unrelated hub/PPDA tooling elsewhere).
 */

import { spawn } from "node:child_process";
import {
  SM_SEASON_2025_26,
  SM_SEASON_2026_27,
} from "@/lib/sportmonks/constants";

/** @deprecated Understat is demoted for A/D/FR; left empty so router never selects it. */
export const UNDERSTAT_SEASON_OVERLAY_IDS = new Set<number>([]);

/** All current-season product leagues: SM provider xG when fill is high enough. */
export const SM_XG_SEASON_OVERLAY_IDS = new Set<number>(
  Object.values(SM_SEASON_2026_27)
);

/** Standings GF/GA fallback for every current product season (+ prior Champ/Ere). */
export const STANDINGS_SEASON_OVERLAY_IDS = new Set<number>([
  ...Object.values(SM_SEASON_2026_27),
  SM_SEASON_2025_26.EREDIVISIE,
  SM_SEASON_2025_26.CHAMPIONSHIP,
]);

export function understatSeasonOverlayAvailable(seasonId: number): boolean {
  return UNDERSTAT_SEASON_OVERLAY_IDS.has(seasonId);
}

export function smXgSeasonOverlayAvailable(seasonId: number): boolean {
  return SM_XG_SEASON_OVERLAY_IDS.has(seasonId);
}

export function standingsSeasonOverlayAvailable(seasonId: number): boolean {
  return STANDINGS_SEASON_OVERLAY_IDS.has(seasonId);
}

export function seasonRatingOverlayAvailable(seasonId: number): boolean {
  return (
    smXgSeasonOverlayAvailable(seasonId) ||
    standingsSeasonOverlayAvailable(seasonId) ||
    understatSeasonOverlayAvailable(seasonId)
  );
}

export type SeasonOverlayResult = {
  attempted: boolean;
  ok: boolean;
  detail?: string;
  source?: "understat" | "sm_xg" | "standings";
};

function runPython(
  cwd: string,
  scriptRel: string,
  args: string[]
): Promise<SeasonOverlayResult & { exitCode: number }> {
  return new Promise((resolve) => {
    const script = `${cwd}/${scriptRel}`;
    const child = spawn("python3", [script, ...args], {
      cwd,
      env: process.env,
      shell: process.platform === "win32",
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += String(d);
    });
    child.stderr.on("data", (d) => {
      stderr += String(d);
    });
    child.on("close", (code) => {
      const exitCode = code ?? 1;
      const ok = exitCode === 0;
      resolve({
        attempted: true,
        ok,
        exitCode,
        detail: ok
          ? stdout.trim().split("\n").slice(-4).join(" | ")
          : (stderr || stdout).slice(-500),
      });
    });
  });
}

export function reapplyUnderstatSeasonOverlay(
  seasonId: number,
  cwd: string,
  opts?: { fromCache?: boolean; minMatches?: number }
): Promise<SeasonOverlayResult> {
  if (!understatSeasonOverlayAvailable(seasonId)) {
    return Promise.resolve({ attempted: false, ok: true });
  }
  const args = ["--season-id", String(seasonId)];
  if (opts?.fromCache) args.push("--from-cache");
  if (opts?.minMatches != null) {
    args.push("--min-matches", String(opts.minMatches));
  }
  return runPython(cwd, "scripts/glpm_import_understat_season.py", args).then(
    (r) => ({ ...r, source: "understat" as const })
  );
}

export type OverlayCutoffOpts = {
  untilDate?: string;
  asOfDate?: string;
};

function cutoffArgs(opts?: OverlayCutoffOpts): string[] {
  const args: string[] = [];
  if (opts?.untilDate) args.push("--until-date", opts.untilDate);
  if (opts?.asOfDate) args.push("--as-of-date", opts.asOfDate);
  return args;
}

export function reapplySmXgSeasonOverlay(
  seasonId: number,
  cwd: string,
  opts?: OverlayCutoffOpts
): Promise<SeasonOverlayResult> {
  if (!smXgSeasonOverlayAvailable(seasonId)) {
    return Promise.resolve({ attempted: false, ok: true });
  }
  return runPython(cwd, "scripts/glpm_import_sm_xg_season_ratings.py", [
    "--season-id",
    String(seasonId),
    ...cutoffArgs(opts),
  ]).then((r) => ({ ...r, source: "sm_xg" as const }));
}

export function reapplyStandingsSeasonOverlay(
  seasonId: number,
  cwd: string,
  opts?: OverlayCutoffOpts
): Promise<SeasonOverlayResult> {
  if (!standingsSeasonOverlayAvailable(seasonId)) {
    return Promise.resolve({ attempted: false, ok: true });
  }
  return runPython(cwd, "scripts/glpm_import_standings_season_ratings.py", [
    "--season-id",
    String(seasonId),
    ...cutoffArgs(opts),
  ]).then((r) => ({ ...r, source: "standings" as const }));
}

/**
 * Apply season A/D/FR overlay for this SportMonks season.
 * All product leagues 26/27: stored team xG (SportMonks, xGscore, FootyStats,
 * Understat, Wyscout) first; standings GF/GA only if usable fill is still low.
 */
export async function reapplySeasonRatingOverlay(
  seasonId: number,
  cwd: string,
  _opts?: { fromCache?: boolean; minMatches?: number } & OverlayCutoffOpts
): Promise<SeasonOverlayResult> {
  const cutoff: OverlayCutoffOpts = {
    untilDate: _opts?.untilDate,
    asOfDate: _opts?.asOfDate,
  };
  if (smXgSeasonOverlayAvailable(seasonId)) {
    const sm = await reapplySmXgSeasonOverlay(seasonId, cwd, cutoff);
    if (sm.ok) return sm;
    // Fill bar miss (exit 2) or hard failure - try standings fallback.
    if (standingsSeasonOverlayAvailable(seasonId)) {
      const standings = await reapplyStandingsSeasonOverlay(seasonId, cwd, cutoff);
      if (standings.attempted) {
        return {
          ...standings,
          detail: `sm_xg failed (${sm.detail ?? "unknown"}); standings fallback: ${standings.detail ?? ""}`,
        };
      }
    }
    return sm;
  }
  if (standingsSeasonOverlayAvailable(seasonId)) {
    return reapplyStandingsSeasonOverlay(seasonId, cwd, cutoff);
  }
  if (understatSeasonOverlayAvailable(seasonId)) {
    return reapplyUnderstatSeasonOverlay(seasonId, cwd, _opts);
  }
  return { attempted: false, ok: true };
}

/** @deprecated Prefer seasonRatingOverlayAvailable / reapplySeasonRatingOverlay */
export type UnderstatOverlayResult = SeasonOverlayResult;
