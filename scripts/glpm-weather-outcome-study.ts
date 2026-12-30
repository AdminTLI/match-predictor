import { writeFileSync } from "node:fs";
import { loadEnvLocal } from "./load-env-local";
import { tryCreateServiceClient } from "../src/lib/supabase";
import { filterRegularSeasonMatches } from "../src/lib/glpm/regular-season";
import {
  chronologicalSplit,
  recommendWeatherWeight,
  scoreWeatherStudy,
  studyWeatherMultiplier,
  type WeatherStudyMatch,
} from "../src/lib/glpm/weather-outcome-study";

function fmt(n: number | null): string {
  return n == null ? "-" : n.toFixed(4);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  const rec = asRecord(value);
  if (!rec) return null;
  return num(rec.temp ?? rec.day ?? rec.speed ?? rec.value);
}

function parseObservedWeather(payload: unknown): {
  present: boolean;
  precipMm: number | null;
  windKph: number | null;
  tempC: number | null;
} {
  const root = asRecord(payload);
  const report =
    asRecord(root?.weatherReport) ??
    asRecord(root?.weatherreport) ??
    asRecord(root?.weather_report);
  if (!report) return { present: false, precipMm: null, windKph: null, tempC: null };
  const current = asRecord(report.current);
  return {
    present: true,
    precipMm: num(report.precipitation ?? report.rain ?? report.precip ?? current?.precipitation),
    windKph: num(report.wind ?? report.wind_speed ?? current?.wind),
    tempC: num(report.temperature ?? report.temp ?? current?.temp),
  };
}

async function fetchArchiveHour(input: {
  latitude: number;
  longitude: number;
  kickoffAt: string;
}): Promise<{ precipMm: number | null; windKph: number | null; tempC: number | null } | null> {
  const kickoff = new Date(input.kickoffAt);
  if (!Number.isFinite(kickoff.getTime())) return null;
  const day = kickoff.toISOString().slice(0, 10);
  const hour = `${day}T${String(kickoff.getUTCHours()).padStart(2, "0")}:00`;
  const url = new URL("https://archive-api.open-meteo.com/v1/archive");
  url.searchParams.set("latitude", String(input.latitude));
  url.searchParams.set("longitude", String(input.longitude));
  url.searchParams.set("start_date", day);
  url.searchParams.set("end_date", day);
  url.searchParams.set("hourly", "temperature_2m,precipitation,wind_speed_10m");
  url.searchParams.set("timezone", "UTC");
  url.searchParams.set("wind_speed_unit", "kmh");
  url.searchParams.set("precipitation_unit", "mm");
  const res = await fetch(url);
  if (!res.ok) return null;
  const json = (await res.json()) as {
    hourly?: { time?: string[]; precipitation?: number[]; wind_speed_10m?: number[]; temperature_2m?: number[] };
  };
  const idx = json.hourly?.time?.indexOf(hour) ?? -1;
  if (idx < 0) return null;
  return {
    precipMm: json.hourly?.precipitation?.[idx] ?? null,
    windKph: json.hourly?.wind_speed_10m?.[idx] ?? null,
    tempC: json.hourly?.temperature_2m?.[idx] ?? null,
  };
}

async function main() {
  loadEnvLocal();
  const notes: string[] = [];
  const rows: WeatherStudyMatch[] = [];
  const client = tryCreateServiceClient();

  if (!client) {
    notes.push("No service client in this environment. Live match rows were not loaded.");
  } else {
    const { data: matches, error } = await client
      .from("glpm_matches")
      .select(
        "sm_id,league_sm_id,kickoff_at,home_score,away_score,home_team_sm_id,away_team_sm_id,venue_sm_id"
      )
      .not("home_score", "is", null)
      .not("away_score", "is", null)
      .order("kickoff_at", { ascending: false })
      .limit(600);
    if (error) notes.push(`Match load failed: ${error.message}`);

    const payloadById = new Map<number, unknown>();
    for (let i = 0; i < (matches ?? []).length; i += 40) {
      const chunk = (matches ?? []).slice(i, i + 40).map((m) => m.sm_id);
      const { data: payloadRows, error: payloadErr } = await client
        .from("glpm_matches")
        .select("sm_id,payload")
        .in("sm_id", chunk);
      if (payloadErr) notes.push(`Payload chunk failed: ${String(payloadErr.message).slice(0, 180)}`);
      for (const row of payloadRows ?? []) payloadById.set(row.sm_id, row.payload);
    }

    const regular = filterRegularSeasonMatches(
      (matches ?? []).map((m) => ({ ...m, payload: payloadById.get(m.sm_id) }))
    );
    const ids = regular.map((m) => m.sm_id);
    const { data: stats } = ids.length
      ? await client
          .from("glpm_match_team_stats")
          .select("match_sm_id,team_sm_id,xg")
          .in("match_sm_id", ids.slice(0, 400))
      : { data: [] };
    const { data: cxHistory } = ids.length
      ? await client
          .from("glpm_cx_prediction_history")
          .select("match_sm_id,home_xg,away_xg,home_win_pct,draw_pct,away_win_pct,executed_at")
          .in("match_sm_id", ids.slice(0, 400))
          .order("executed_at", { ascending: false })
      : { data: [] };
    const { data: baseHistory } = ids.length
      ? await client
          .from("glpm_prediction_history")
          .select("match_sm_id,home_xg,away_xg,home_win_pct,draw_pct,away_win_pct,executed_at")
          .in("match_sm_id", ids.slice(0, 400))
          .order("executed_at", { ascending: false })
      : { data: [] };
    const history = (cxHistory?.length ? cxHistory : baseHistory) ?? [];
    let snapshots: Array<{
      match_sm_id: number | null;
      precip_mm: number | null;
      wind_kph: number | null;
      temp_c: number | null;
      observed_proxy: boolean;
    }> = [];
    try {
      const snap = await client
        .from("glpm_weather_forecast_snapshots")
        .select("match_sm_id,precip_mm,wind_kph,temp_c,observed_proxy,retrieved_at")
        .in("match_sm_id", ids.slice(0, 400))
        .order("retrieved_at", { ascending: false });
      snapshots = snap.data ?? [];
    } catch {
      notes.push("Weather snapshot table is not available yet.");
    }

    const predByMatch = new Map<number, (typeof history extends Array<infer T> | null ? T : never)>();
    for (const row of history ?? []) {
      if (row.match_sm_id != null && !predByMatch.has(row.match_sm_id)) {
        predByMatch.set(row.match_sm_id, row);
      }
    }
    const snapByMatch = new Map<number, (typeof snapshots)[number]>();
    for (const row of snapshots) {
      if (row.match_sm_id != null && !snapByMatch.has(row.match_sm_id)) {
        snapByMatch.set(row.match_sm_id, row);
      }
    }

    const venueIds = [
      ...new Set(regular.map((m) => m.venue_sm_id).filter((id): id is number => id != null)),
    ];
    const { data: venues } = venueIds.length
      ? await client.from("glpm_venues").select("sm_id,latitude,longitude").in("sm_id", venueIds)
      : { data: [] };
    const venueById = new Map((venues ?? []).map((v) => [v.sm_id, v] as const));
    const archiveCache = new Map<string, { precipMm: number | null; windKph: number | null; tempC: number | null } | null>();

    for (const match of regular) {
      const pred = predByMatch.get(match.sm_id);
      if (!pred || match.home_score == null || match.away_score == null || !match.kickoff_at) continue;
      const homeStat = (stats ?? []).find(
        (s) => s.match_sm_id === match.sm_id && s.team_sm_id === match.home_team_sm_id
      );
      const awayStat = (stats ?? []).find(
        (s) => s.match_sm_id === match.sm_id && s.team_sm_id === match.away_team_sm_id
      );
      const snap = snapByMatch.get(match.sm_id);
      const observed = parseObservedWeather(match.payload);
      const payloadVenue = asRecord(asRecord(match.payload)?.venue);
      const storedVenue = match.venue_sm_id != null ? venueById.get(match.venue_sm_id) : undefined;
      const latitude = num(payloadVenue?.latitude) ?? (storedVenue ? Number(storedVenue.latitude) : null);
      const longitude = num(payloadVenue?.longitude) ?? (storedVenue ? Number(storedVenue.longitude) : null);
      let archive: { precipMm: number | null; windKph: number | null; tempC: number | null } | null = null;
      if (latitude != null && longitude != null) {
        const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)},${match.kickoff_at.slice(0, 13)}`;
        if (!archiveCache.has(cacheKey)) {
          try {
            archiveCache.set(
              cacheKey,
              await fetchArchiveHour({ latitude, longitude, kickoffAt: match.kickoff_at })
            );
          } catch {
            archiveCache.set(cacheKey, null);
          }
        }
        archive = archiveCache.get(cacheKey) ?? null;
      }
      rows.push({
        matchSmId: match.sm_id,
        leagueSmId: match.league_sm_id,
        kickoffAt: match.kickoff_at,
        homeXgActual: homeStat?.xg != null ? Number(homeStat.xg) : null,
        awayXgActual: awayStat?.xg != null ? Number(awayStat.xg) : null,
        homeGoals: Number(match.home_score),
        awayGoals: Number(match.away_score),
        predHomeXg: Number(pred.home_xg),
        predAwayXg: Number(pred.away_xg),
        predHomeWin: Number(pred.home_win_pct),
        predDraw: Number(pred.draw_pct),
        predAwayWin: Number(pred.away_win_pct),
        precipMm:
          snap?.precip_mm != null
            ? Number(snap.precip_mm)
            : archive?.precipMm ?? observed.precipMm,
        windKph:
          snap?.wind_kph != null ? Number(snap.wind_kph) : archive?.windKph ?? observed.windKph,
        tempC: snap?.temp_c != null ? Number(snap.temp_c) : archive?.tempC ?? observed.tempC,
        weatherSource: snap
          ? snap.observed_proxy
            ? "observed-proxy"
            : "snapshot"
          : archive || observed.present
            ? "observed-proxy"
            : "missing",
      });
    }
  }

  const split = chronologicalSplit(rows);
  const test = split.test.length ? split.test : rows;
  const base = scoreWeatherStudy(test, "base");
  const current = scoreWeatherStudy(test, "current");
  const rich = scoreWeatherStudy(test, "rich");
  const recommendation = recommendWeatherWeight(base, current);

  const byLeague = new Map<number, WeatherStudyMatch[]>();
  for (const row of test) {
    if (row.leagueSmId == null) continue;
    const list = byLeague.get(row.leagueSmId) ?? [];
    list.push(row);
    byLeague.set(row.leagueSmId, list);
  }

  const weatherUsed = rows.filter((r) => r.precipMm != null || r.windKph != null).length;
  const observed = rows.filter((r) => r.weatherSource === "observed-proxy").length;
  const rainHits = rows.filter((r) => (r.precipMm ?? 0) >= 0.5).length;
  const meanCurrentMult =
    rows.reduce((sum, r) => {
      return (
        sum +
        studyWeatherMultiplier({
          precipitationMm: r.precipMm,
          windSpeedKph: r.windKph,
        })
      );
    }, 0) / Math.max(1, rows.length);

  const report = `# Weather outcome study

Club predictions do not use weather. This study scores the retired CX weather multipliers offline, and "current" below refers to those retired values.

## Sample

- Regular-season matches with stored predictions: ${rows.length}
- Chronological train / test: ${split.train.length} / ${test.length}
- Matches with precip/wind features: ${weatherUsed}
- Observed-proxy weather rows: ${observed}
- Rain at or above 0.5 mm: ${rainHits}
- Mean current CX weather multiplier on the sample: ${meanCurrentMult.toFixed(4)}

Historical Open-Meteo hours, when used as a proxy, are observed weather rather than forecasts issued before kickoff. Stored forecast snapshots are preferred going forward.

## Held-out metrics

| Model | n | xG MAE | xG RMSE | 1X2 log loss | 1X2 Brier |
| --- | --- | --- | --- | --- | --- |
| Current model, weather off | ${base.n} | ${fmt(base.xgMae)} | ${fmt(base.xgRmse)} | ${fmt(base.logLoss1x2)} | ${fmt(base.brier1x2)} |
| Current weather features | ${current.n} | ${fmt(current.xgMae)} | ${fmt(current.xgRmse)} | ${fmt(current.logLoss1x2)} | ${fmt(current.brier1x2)} |
| Richer kickoff fields | ${rich.n} | ${fmt(rich.xgMae)} | ${fmt(rich.xgRmse)} | ${fmt(rich.logLoss1x2)} | ${fmt(rich.brier1x2)} |

CX mean-preserve largely cancels equal home/away weather multipliers, so this study scores actual outcome metrics rather than waterfall cosmetics.

## League breakdown (current weather features)

${
  [...byLeague.entries()]
    .map(([league, list]) => {
      const m = scoreWeatherStudy(list, "current");
      return `- League ${league}: n=${m.n}, log loss ${fmt(m.logLoss1x2)}, Brier ${fmt(m.brier1x2)}, xG MAE ${fmt(m.xgMae)}`;
    })
    .join("\n") || "- No league rows."
}

## Recommendation

${recommendation}

${notes.length ? `## Notes\n\n${notes.map((n) => `- ${n}`).join("\n")}` : ""}
`;

  writeFileSync("docs/WEATHER_OUTCOME_STUDY.md", report);
  console.log(report);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
