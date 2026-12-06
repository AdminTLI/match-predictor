/**
 * Fast walk-forward CX predict: as-of vectors → Graham xG → Dixon–Coles →
 * current market calibration (no satellites). Form cutoff prevents leakage.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase";
import { estimateExpectedGoals, predictMatch } from "@/lib/glpm/engine";
import type { LoadedRatingVector } from "@/lib/glpm/load-vectors";
import { toRatingVectorInput } from "@/lib/glpm/load-vectors";
import {
  applyLambdaGapScale,
  competitionMuFromCalibration,
  homeAdvantageFromCalibration,
  lambdaGapScaleFromCalibration,
  loadScoreGridCalibration,
  predictionConfigFromCalibration,
} from "@/lib/glpm/score-grid-calibration";
import {
  applySharpShrink,
  calibrateBinaryProb,
  calibrateBttsYes,
  calibrateOverProb,
  resolveGlpmMarketModels,
  resolveGlpmSharpShrink,
  resolveKeyedStack,
  temper1x2Probs,
} from "@/lib/glpm/market-models";
import {
  GLPM_1X2_TEMPERATURE_DEFAULT,
  loadGlpmCalibrationConfig,
} from "@/lib/glpm/glpm-calibration-config";
import { deriveMarketsFromScoreMatrix } from "@/lib/glpm-cx/derived-markets";
import { CX_MODEL_VERSION } from "@/lib/glpm-cx/apply-cx";
import {
  applyFormToXg,
  loadFormFactors,
} from "@/lib/glpm-cx/form-factor";

type Client = SupabaseClient<Database>;

const calibrationCache = new Map<
  number,
  Awaited<ReturnType<typeof loadGlpmCalibrationConfig>>
>();

async function loadCalibrationCached(
  client: Client,
  competitionId: number | null
) {
  if (competitionId == null) return null;
  const hit = calibrationCache.get(competitionId);
  if (hit !== undefined) return hit;
  const loaded = await loadGlpmCalibrationConfig(competitionId, client);
  calibrationCache.set(competitionId, loaded);
  return loaded;
}

export type WalkforwardCxMarkets = {
  homeXg: number;
  awayXg: number;
  homeWin: number;
  draw: number;
  awayWin: number;
  bttsYes: number;
  bttsNo: number;
  overUnder: Record<string, { over: number; under: number }>;
  scoreMatrix: number[][];
  derived: ReturnType<typeof deriveMarketsFromScoreMatrix>;
  modelVersion: string;
  asOfDate: string;
  formApplied: boolean;
};

export async function runWalkforwardCxPredict(
  client: Client,
  input: {
    home: LoadedRatingVector;
    away: LoadedRatingVector;
    competitionId: number | null;
    homeTeamSmId: number;
    awayTeamSmId: number;
    beforeKickoffIso: string | null;
    /** Skip form DB lookups (faster smoke). */
    skipForm?: boolean;
  }
): Promise<WalkforwardCxMarkets> {
  const calibration = loadScoreGridCalibration(input.competitionId);
  const calibratedMu = competitionMuFromCalibration(calibration);
  const predConfig = predictionConfigFromCalibration(calibration);
  const calibratedHa = homeAdvantageFromCalibration(calibration);

  const xg = estimateExpectedGoals(
    toRatingVectorInput(input.home),
    toRatingVectorInput(input.away),
    {
      isNeutralVenue: false,
      ...(calibratedMu != null ? { competitionMu: calibratedMu } : {}),
    },
    calibratedHa != null ? { homeAdvantage: calibratedHa } : undefined
  );
  const scaled = applyLambdaGapScale(
    xg.homeXg,
    xg.awayXg,
    lambdaGapScaleFromCalibration(calibration)
  );

  let formHomeXg = scaled.homeXg;
  let formAwayXg = scaled.awayXg;
  let formApplied = false;
  if (!input.skipForm) {
    try {
      const loaded = await loadFormFactors({
        client,
        homeTeamSmId: input.homeTeamSmId,
        awayTeamSmId: input.awayTeamSmId,
        beforeKickoffIso: input.beforeKickoffIso,
      });
      if (loaded.nHome >= 3 && loaded.nAway >= 3) {
        const formed = applyFormToXg(scaled.homeXg, scaled.awayXg, loaded);
        formHomeXg = formed.homeXg;
        formAwayXg = formed.awayXg;
        formApplied = true;
      }
    } catch {
      // non-fatal
    }
  }

  const raw = predictMatch(formHomeXg, formAwayXg, predConfig);

  const leagueCalibration = await loadCalibrationCached(
    client,
    input.competitionId
  );
  const marketModels = resolveGlpmMarketModels(leagueCalibration);
  const sharpShrink = resolveGlpmSharpShrink(leagueCalibration);

  const calibratedBttsYes = calibrateBttsYes({
    rawYes: raw.bttsYes,
    homeXg: formHomeXg,
    awayXg: formAwayXg,
    coeffs: marketModels.btts,
  });
  const calibratedOverUnder: Record<string, { over: number; under: number }> =
    {};
  for (const [line, ou] of Object.entries(raw.overUnder)) {
    const coeffs = marketModels.overUnder[line];
    let over = calibrateOverProb({ rawOver: ou.over, coeffs });
    over = applySharpShrink(
      over,
      null,
      sharpShrink.alphaByMarket[`ou-${line}`] ??
        sharpShrink.alphaByMarket.ou ??
        0
    );
    calibratedOverUnder[line] = { over, under: Math.max(0, 1 - over) };
  }
  const bttsYesFinal = applySharpShrink(
    calibratedBttsYes,
    null,
    sharpShrink.alphaByMarket.btts ?? 0
  );

  const oneXTwoTemperature =
    leagueCalibration?.oneXTwoTemperature ?? GLPM_1X2_TEMPERATURE_DEFAULT;
  const tempered1x2 = temper1x2Probs(
    raw.homeWin,
    raw.draw,
    raw.awayWin,
    oneXTwoTemperature
  );

  const ahAlpha =
    sharpShrink.alphaByMarket.ah ??
    sharpShrink.alphaByMarket.asian_handicap ??
    0;
  const ehAlpha =
    sharpShrink.alphaByMarket.eh ??
    sharpShrink.alphaByMarket.european_handicap ??
    0;
  const dcAlpha =
    sharpShrink.alphaByMarket.dc ??
    sharpShrink.alphaByMarket.double_chance ??
    0;

  const derivedRaw = deriveMarketsFromScoreMatrix({
    scoreMatrix: raw.scoreMatrix,
    homeWin: tempered1x2.homeWin,
    draw: tempered1x2.draw,
    awayWin: tempered1x2.awayWin,
    bttsYes: bttsYesFinal,
    bttsNo: Math.max(0, 1 - bttsYesFinal),
    overUnder: calibratedOverUnder,
  });

  const calibratedAh = derivedRaw.asianHandicap.map((row) => {
    const homeKey = `home_${row.line}`;
    const awayKey = `away_${row.line}`;
    let homeCover = calibrateBinaryProb(
      row.homeCover,
      resolveKeyedStack(marketModels.asianHandicap, homeKey) ??
        resolveKeyedStack(marketModels.asianHandicap, String(row.line))
    );
    let awayCover = calibrateBinaryProb(
      row.awayCover,
      resolveKeyedStack(marketModels.asianHandicap, awayKey) ??
        resolveKeyedStack(marketModels.asianHandicap, String(row.line))
    );
    homeCover = applySharpShrink(homeCover, null, ahAlpha);
    awayCover = applySharpShrink(awayCover, null, ahAlpha);
    const sum = homeCover + awayCover || 1;
    return {
      ...row,
      homeCover: homeCover / sum,
      awayCover: awayCover / sum,
    };
  });

  const calibratedEh = derivedRaw.europeanHandicap.map((row) => {
    const tag = row.line > 0 ? `+${row.line}` : String(row.line);
    let home = calibrateBinaryProb(
      row.home,
      resolveKeyedStack(marketModels.europeanHandicap, `${tag}_home`)
    );
    let draw = calibrateBinaryProb(
      row.draw,
      resolveKeyedStack(marketModels.europeanHandicap, `${tag}_draw`)
    );
    let away = calibrateBinaryProb(
      row.away,
      resolveKeyedStack(marketModels.europeanHandicap, `${tag}_away`)
    );
    home = applySharpShrink(home, null, ehAlpha);
    draw = applySharpShrink(draw, null, ehAlpha);
    away = applySharpShrink(away, null, ehAlpha);
    const sum = home + draw + away || 1;
    return {
      ...row,
      home: home / sum,
      draw: draw / sum,
      away: away / sum,
    };
  });

  let dc1x = calibrateBinaryProb(
    derivedRaw.doubleChance.homeOrDraw,
    resolveKeyedStack(marketModels.doubleChance, "1x")
  );
  let dc12 = calibrateBinaryProb(
    derivedRaw.doubleChance.homeOrAway,
    resolveKeyedStack(marketModels.doubleChance, "12")
  );
  let dcX2 = calibrateBinaryProb(
    derivedRaw.doubleChance.drawOrAway,
    resolveKeyedStack(marketModels.doubleChance, "x2")
  );
  dc1x = applySharpShrink(dc1x, null, dcAlpha);
  dc12 = applySharpShrink(dc12, null, dcAlpha);
  dcX2 = applySharpShrink(dcX2, null, dcAlpha);

  const derived = {
    ...derivedRaw,
    asianHandicap: calibratedAh,
    europeanHandicap: calibratedEh,
    doubleChance: {
      homeOrDraw: dc1x,
      homeOrAway: dc12,
      drawOrAway: dcX2,
    },
  };

  return {
    homeXg: formHomeXg,
    awayXg: formAwayXg,
    homeWin: tempered1x2.homeWin,
    draw: tempered1x2.draw,
    awayWin: tempered1x2.awayWin,
    bttsYes: bttsYesFinal,
    bttsNo: Math.max(0, 1 - bttsYesFinal),
    overUnder: calibratedOverUnder,
    scoreMatrix: raw.scoreMatrix,
    derived,
    modelVersion: `${CX_MODEL_VERSION}_wf`,
    asOfDate: input.home.asOfDate,
    formApplied,
  };
}
