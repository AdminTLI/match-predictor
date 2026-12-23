"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  PREDICT_AXIS_TICK,
  PREDICT_DUAL_AXIS_MARGIN,
  PredictChartAxes,
  PredictChartLegend,
  PredictChartShell,
  niceLinearAxis,
} from "@/components/glpm/insights/predict-chart-theme";
import {
  MATCH_WEATHER_DURATION_MIN,
  type MatchWeatherSlot,
} from "@/lib/prediction/match-weather-timeline";

type WeatherDisplay = {
  status: "available" | "unavailable" | "estimated";
  condition: string | null;
  tempC: number | null;
  precipMm: number | null;
  windKph: number | null;
  modelEffect: string;
  source: string | null;
  kickoffAt?: string | null;
  endsAt?: string | null;
  timeline?: MatchWeatherSlot[] | null;
};

type ChartPoint = {
  time: string;
  caption: string;
  offsetMin: number;
  tempC: number;
  precipMm: number;
  windKph: number;
  condition: string;
};

const TEMP_COLOR = "var(--color-primary, #0ea5e9)";
const PRECIP_COLOR = "var(--color-accent, #a78bfa)";

function formatClock(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "-";
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatPrecip(mm: number): string {
  if (mm <= 0) return "0 mm";
  if (mm < 0.1) return "<0.1 mm";
  return `${mm.toFixed(mm >= 1 ? 1 : 2)} mm`;
}

function slotCaption(slot: MatchWeatherSlot): string {
  if (slot.role === "pre") return "15 min before kickoff";
  if (slot.role === "kickoff") return "Kickoff";
  if (slot.role === "end") return "End";
  if (slot.role === "post") return "15 min after the match window";
  if (slot.offsetMin % 60 === 0) return `+${slot.offsetMin / 60}h`;
  return `+${slot.offsetMin} min`;
}

function snapshotLine(weather: WeatherDisplay | undefined, summary: string | null): string {
  if (weather?.status === "available") {
    return `${weather.condition ?? "Forecast"}${
      weather.tempC != null ? ` · ${weather.tempC}°C` : ""
    }${weather.precipMm != null ? ` · ${weather.precipMm} mm` : ""}${
      weather.windKph != null ? ` · ${weather.windKph} km/h` : ""
    }`;
  }
  return summary ?? "Weather unavailable";
}

function WeatherTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ChartPoint }>;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div
      className="chart-float-tooltip min-w-[10rem] rounded-xl px-3 py-2.5 text-xs"
      style={{
        background: "var(--chart-tooltip-bg)",
        color: "var(--chart-tooltip-fg)",
        border: "1px solid var(--chart-tooltip-border)",
        boxShadow: "var(--chart-tooltip-shadow)",
      }}
    >
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
        {point.caption} · {point.time}
      </p>
      <p>{point.condition}</p>
      <p className="mt-1 tabular-nums">Temperature {point.tempC.toFixed(1)}°C</p>
      <p className="tabular-nums">Precipitation {formatPrecip(point.precipMm)}</p>
      <p className="tabular-nums">Wind {point.windKph} km/h</p>
    </div>
  );
}

export function MatchWeatherForecast({
  weather,
  weatherSummary,
}: {
  weather: WeatherDisplay | undefined;
  weatherSummary: string | null;
}) {
  const slots = weather?.timeline ?? [];
  const data = useMemo<ChartPoint[]>(
    () =>
      slots.map((slot) => ({
        time: formatClock(slot.at),
        caption: slotCaption(slot),
        offsetMin: slot.offsetMin,
        tempC: slot.tempC,
        precipMm: slot.precipMm,
        windKph: slot.windKph,
        condition: slot.condition,
      })),
    [slots]
  );
  const tempAxis = useMemo(
    () => niceLinearAxis(data.map((point) => point.tempC), { integer: true, targetTicks: 4 }),
    [data]
  );
  const precipAxis = useMemo(
    () =>
      niceLinearAxis(
        data.map((point) => point.precipMm),
        { minFloor: 0, targetTicks: 4 }
      ),
    [data]
  );
  const labeledTimes = useMemo(
    () =>
      data
        .filter(
          (point) =>
            point.offsetMin >= 0 &&
            point.offsetMin <= MATCH_WEATHER_DURATION_MIN &&
            point.offsetMin % 30 === 0
        )
        .map((point) => point.time),
    [data]
  );

  return (
    <div className="border-t border-glass-border pt-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h5 className="type-meta font-semibold uppercase tracking-wide">Weather</h5>
        {slots.length && weather?.kickoffAt && weather.endsAt ? (
          <p className="type-meta">
            {formatClock(weather.kickoffAt)} kickoff to {formatClock(weather.endsAt)}
          </p>
        ) : null}
      </div>

      {data.length ? (
        <PredictChartShell title="Match weather">
        <PredictChartAxes
          xLabel="Time"
          yLabel="Temperature (°C)"
          yRightLabel="Precipitation (mm)"
        >
        <div className="h-72 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={PREDICT_DUAL_AXIS_MARGIN}>
              <CartesianGrid stroke="var(--divider)" vertical={false} />
              <XAxis
                dataKey="time"
                tick={PREDICT_AXIS_TICK}
                axisLine={false}
                tickLine={false}
                ticks={labeledTimes}
                interval={0}
                minTickGap={8}
                padding={{ left: 10, right: 10 }}
              />
              <YAxis
                yAxisId="temp"
                tick={PREDICT_AXIS_TICK}
                axisLine={false}
                tickLine={false}
                width={36}
                domain={tempAxis.domain}
                ticks={tempAxis.ticks}
                interval={0}
                tickFormatter={(value: number) => `${Math.round(value)}°`}
              />
              <YAxis
                yAxisId="precip"
                orientation="right"
                tick={PREDICT_AXIS_TICK}
                axisLine={false}
                tickLine={false}
                width={36}
                domain={precipAxis.domain}
                ticks={precipAxis.ticks}
                interval={0}
                tickFormatter={(value: number) => value.toFixed(1)}
              />
              <Tooltip
                content={<WeatherTooltip />}
                cursor={{ stroke: "var(--muted-subtle, #64748b)", strokeDasharray: "3 3" }}
              />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="tempC"
                name="Temperature °C"
                stroke={TEMP_COLOR}
                strokeWidth={1.75}
                dot={false}
                activeDot={{ r: 3.5, strokeWidth: 0 }}
              />
              <Line
                yAxisId="precip"
                type="monotone"
                dataKey="precipMm"
                name="Precipitation mm"
                stroke={PRECIP_COLOR}
                strokeWidth={1.75}
                dot={false}
                activeDot={{ r: 3.5, strokeWidth: 0 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        </PredictChartAxes>
        <PredictChartLegend
          payload={[
            { value: "Temperature (°C)", color: TEMP_COLOR },
            { value: "Precipitation (mm)", color: PRECIP_COLOR },
          ]}
        />
        </PredictChartShell>
      ) : (
        <p className="type-meta">{snapshotLine(weather, weatherSummary)}</p>
      )}
    </div>
  );
}
