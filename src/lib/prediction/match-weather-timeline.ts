import { describeWeatherCode } from "@/lib/api/open-meteo/weather-codes";
import type { OpenMeteoForecastResponse } from "@/lib/api/open-meteo/types";

/** Football matches typically finish about 2.5 hours after kickoff. */
export const MATCH_WEATHER_DURATION_MIN = 150;
export const MATCH_WEATHER_STEP_MIN = 15;
export const MATCH_WEATHER_PAD_MIN = 15;

export type MatchWeatherSlotRole = "pre" | "kickoff" | "mid" | "end" | "post";

export type MatchWeatherSlot = {
  at: string;
  offsetMin: number;
  role: MatchWeatherSlotRole;
  condition: string;
  weatherCode: number | null;
  tempC: number;
  humidity: number | null;
  windKph: number;
  precipMm: number;
};

export type MatchWeatherTimeline = {
  kickoffAt: string;
  endsAt: string;
  slots: MatchWeatherSlot[];
};

type HourlyPoint = {
  ms: number;
  tempC: number;
  humidity: number;
  precipMm: number;
  windKph: number;
  weatherCode: number;
};

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function parseHourlyMs(time: string): number {
  if (!time) return NaN;
  if (time.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(time)) {
    return Date.parse(time);
  }
  return Date.parse(`${time}Z`);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hourlyPoints(forecast: OpenMeteoForecastResponse): HourlyPoint[] {
  const hourly = forecast.hourly;
  const points: HourlyPoint[] = [];
  for (let i = 0; i < hourly.time.length; i += 1) {
    const ms = parseHourlyMs(hourly.time[i] ?? "");
    if (!Number.isFinite(ms)) continue;
    points.push({
      ms,
      tempC: hourly.temperature_2m[i] ?? 0,
      humidity: hourly.relative_humidity_2m[i] ?? 0,
      precipMm: hourly.precipitation[i] ?? 0,
      windKph: hourly.wind_speed_10m[i] ?? 0,
      weatherCode: hourly.weather_code[i] ?? 3,
    });
  }
  return points.sort((a, b) => a.ms - b.ms);
}

function sampleHourly(points: HourlyPoint[], ms: number): HourlyPoint | null {
  if (!points.length) return null;
  if (ms <= points[0].ms) return { ...points[0], ms };
  const last = points[points.length - 1];
  if (ms >= last.ms) return { ...last, ms };

  let i = 0;
  while (i < points.length - 1 && points[i + 1].ms < ms) i += 1;
  const a = points[i];
  const b = points[i + 1];
  const span = b.ms - a.ms || 1;
  const t = Math.min(1, Math.max(0, (ms - a.ms) / span));
  const nearest = t < 0.5 ? a : b;
  return {
    ms,
    tempC: lerp(a.tempC, b.tempC, t),
    humidity: lerp(a.humidity, b.humidity, t),
    precipMm: lerp(a.precipMm, b.precipMm, t),
    windKph: lerp(a.windKph, b.windKph, t),
    weatherCode: nearest.weatherCode,
  };
}

function slotRole(offsetMin: number): MatchWeatherSlotRole {
  if (offsetMin < 0) return "pre";
  if (offsetMin === 0) return "kickoff";
  if (offsetMin === MATCH_WEATHER_DURATION_MIN) return "end";
  if (offsetMin > MATCH_WEATHER_DURATION_MIN) return "post";
  return "mid";
}

/** Build weather slots from 15 min before kickoff through 15 min after +2.5h. */
export function buildMatchWeatherTimeline(
  forecast: OpenMeteoForecastResponse,
  kickoffAt: string
): MatchWeatherTimeline | null {
  const startMs = Date.parse(kickoffAt);
  if (!Number.isFinite(startMs)) return null;

  const points = hourlyPoints(forecast);
  if (!points.length) return null;

  const endMs = startMs + MATCH_WEATHER_DURATION_MIN * 60_000;
  const slots: MatchWeatherSlot[] = [];

  for (
    let offsetMin = -MATCH_WEATHER_PAD_MIN;
    offsetMin <= MATCH_WEATHER_DURATION_MIN + MATCH_WEATHER_PAD_MIN;
    offsetMin += MATCH_WEATHER_STEP_MIN
  ) {
    const ms = startMs + offsetMin * 60_000;
    const sample = sampleHourly(points, ms);
    if (!sample) return null;
    const weatherCode = Number.isFinite(sample.weatherCode)
      ? sample.weatherCode
      : null;
    slots.push({
      at: new Date(ms).toISOString(),
      offsetMin,
      role: slotRole(offsetMin),
      condition: describeWeatherCode(weatherCode ?? undefined),
      weatherCode,
      tempC: roundTo(sample.tempC, 1),
      humidity: Number.isFinite(sample.humidity)
        ? roundTo(sample.humidity, 0)
        : null,
      windKph: roundTo(sample.windKph, 1),
      precipMm: roundTo(Math.max(0, sample.precipMm), 2),
    });
  }

  if (slots.length < 2) return null;

  return {
    kickoffAt: new Date(startMs).toISOString(),
    endsAt: new Date(endMs).toISOString(),
    slots,
  };
}
