import { describe, expect, it } from "vitest";
import type { OpenMeteoForecastResponse } from "@/lib/api/open-meteo/types";
import {
  MATCH_WEATHER_DURATION_MIN,
  MATCH_WEATHER_PAD_MIN,
  buildMatchWeatherTimeline,
} from "@/lib/prediction/match-weather-timeline";

function forecastFixture(): OpenMeteoForecastResponse {
  return {
    latitude: 52.5,
    longitude: -1.9,
    timezone: "UTC",
    hourly: {
      time: [
        "2026-12-24T14:00",
        "2026-12-24T15:00",
        "2026-12-24T16:00",
        "2026-12-24T17:00",
        "2026-12-24T18:00",
      ],
      temperature_2m: [10, 12, 11, 9, 8],
      relative_humidity_2m: [70, 72, 80, 84, 86],
      precipitation: [0, 0.2, 1.4, 0.6, 0],
      weather_code: [3, 3, 61, 61, 3],
      wind_speed_10m: [20, 22, 28, 26, 24],
    },
  };
}

describe("buildMatchWeatherTimeline", () => {
  it("spans 15 minutes before kickoff through 15 minutes after +2.5 hours", () => {
    const timeline = buildMatchWeatherTimeline(
      forecastFixture(),
      "2026-12-24T15:00:00.000Z"
    );
    expect(timeline).not.toBeNull();
    expect(timeline?.kickoffAt).toBe("2026-12-24T15:00:00.000Z");
    expect(timeline?.endsAt).toBe("2026-12-24T17:30:00.000Z");
    expect(timeline?.slots.map((slot) => slot.offsetMin)).toEqual([
      -15, 0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165,
    ]);
    expect(timeline?.slots[0]?.role).toBe("pre");
    expect(timeline?.slots[1]?.role).toBe("kickoff");
    expect(timeline?.slots.find((slot) => slot.offsetMin === MATCH_WEATHER_DURATION_MIN)?.role).toBe(
      "end"
    );
    expect(timeline?.slots.at(-1)?.role).toBe("post");
    expect(timeline?.slots.at(-1)?.offsetMin).toBe(
      MATCH_WEATHER_DURATION_MIN + MATCH_WEATHER_PAD_MIN
    );
  });

  it("interpolates temperature and precipitation between hourly points", () => {
    const timeline = buildMatchWeatherTimeline(
      forecastFixture(),
      "2026-12-24T15:00:00.000Z"
    );
    const kickoff = timeline?.slots.find((slot) => slot.offsetMin === 0);
    const quarterHour = timeline?.slots.find((slot) => slot.offsetMin === 15);
    const halfHour = timeline?.slots.find((slot) => slot.offsetMin === 30);
    expect(kickoff?.tempC).toBe(12);
    expect(kickoff?.precipMm).toBe(0.2);
    expect(quarterHour?.tempC).toBe(11.8);
    expect(quarterHour?.precipMm).toBe(0.5);
    expect(halfHour?.tempC).toBe(11.5);
    expect(halfHour?.precipMm).toBe(0.8);
    expect(halfHour?.condition).toBe("Slight rain");
  });

  it("returns null when kickoff is invalid", () => {
    expect(buildMatchWeatherTimeline(forecastFixture(), "not-a-date")).toBeNull();
  });
});
