/**
 * Chronological weather outcome study. Offline only: club predictions do not use weather.
 */

/** Retired CX weather multiplier, kept here so the study can still score it. */
export function studyWeatherMultiplier(weather: {
  precipitationMm?: number | null;
  windSpeedKph?: number | null;
}): number {
  const rain = weather.precipitationMm ?? 0;
  const wind = weather.windSpeedKph ?? 0;
  let m = 1;
  // Heavier rain replaces light rain (do not stack both precip tiers).
  if (rain >= 2) m *= 0.96;
  else if (rain >= 0.5) m *= 0.99;
  if (wind >= 35) m *= 0.97;
  return m;
}

export type WeatherStudyMatch = {
  matchSmId: number;
  leagueSmId: number | null;
  kickoffAt: string;
  homeXgActual: number | null;
  awayXgActual: number | null;
  homeGoals: number;
  awayGoals: number;
  predHomeXg: number;
  predAwayXg: number;
  predHomeWin: number;
  predDraw: number;
  predAwayWin: number;
  precipMm: number | null;
  windKph: number | null;
  tempC: number | null;
  weatherSource: "snapshot" | "observed-proxy" | "missing";
};

export type WeatherStudyMetrics = {
  n: number;
  xgMae: number | null;
  xgRmse: number | null;
  logLoss1x2: number | null;
  brier1x2: number | null;
};

function outcome(homeGoals: number, awayGoals: number): 0 | 1 | 2 {
  if (homeGoals > awayGoals) return 0;
  if (homeGoals === awayGoals) return 1;
  return 2;
}

function safeLog(p: number): number {
  return Math.log(Math.max(1e-6, Math.min(1 - 1e-6, p)));
}

export function scoreWeatherStudy(rows: WeatherStudyMatch[], mode: "base" | "current" | "rich"): WeatherStudyMetrics {
  if (!rows.length) {
    return { n: 0, xgMae: null, xgRmse: null, logLoss1x2: null, brier1x2: null };
  }
  let abs = 0;
  let sq = 0;
  let xgN = 0;
  let logLoss = 0;
  let brier = 0;
  for (const row of rows) {
    let home = row.predHomeXg;
    let away = row.predAwayXg;
    if (mode !== "base" && (row.precipMm != null || row.windKph != null)) {
      const current = studyWeatherMultiplier({
        precipitationMm: row.precipMm,
        windSpeedKph: row.windKph,
      });
      let rich = current;
      if (mode === "rich" && row.tempC != null) {
        if (row.tempC <= 2) rich *= 0.99;
        if (row.tempC >= 28) rich *= 0.99;
      }
      home *= mode === "rich" ? rich : current;
      away *= mode === "rich" ? rich : current;
    }
    if (row.homeXgActual != null && row.awayXgActual != null) {
      const errH = home - row.homeXgActual;
      const errA = away - row.awayXgActual;
      abs += Math.abs(errH) + Math.abs(errA);
      sq += errH * errH + errA * errA;
      xgN += 2;
    }
    const y = outcome(row.homeGoals, row.awayGoals);
    const probs = [row.predHomeWin, row.predDraw, row.predAwayWin];
    logLoss += -safeLog(probs[y] ?? 1 / 3);
    for (let i = 0; i < 3; i++) {
      const t = i === y ? 1 : 0;
      brier += (probs[i]! - t) ** 2;
    }
  }
  return {
    n: rows.length,
    xgMae: xgN ? abs / xgN : null,
    xgRmse: xgN ? Math.sqrt(sq / xgN) : null,
    logLoss1x2: logLoss / rows.length,
    brier1x2: brier / rows.length,
  };
}

export function chronologicalSplit<T extends { kickoffAt: string }>(rows: T[], trainShare = 0.7) {
  const ordered = [...rows].sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt));
  const cut = Math.max(1, Math.floor(ordered.length * trainShare));
  return { train: ordered.slice(0, cut), test: ordered.slice(cut) };
}

export function recommendWeatherWeight(base: WeatherStudyMetrics, current: WeatherStudyMetrics): string {
  if (base.logLoss1x2 == null || current.logLoss1x2 == null) {
    return "Keep current weather multipliers. The study did not have enough scored matches to justify a change.";
  }
  const delta = current.logLoss1x2 - base.logLoss1x2;
  if (delta > 0.005) {
    return "Current weather features made 1X2 log loss worse on the held-out chronological split. Reduce weather influence only after this report is reviewed. Do not increase weather weight.";
  }
  if (delta < -0.005) {
    return "Current weather features slightly improved held-out 1X2 log loss. Keep the live multipliers unchanged; this plan does not increase weather influence.";
  }
  return "Weather impact on held-out outcomes is small. Keep current multipliers and do not overweight this variable.";
}
