"use client";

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
  PREDICT_CHART_MARGIN,
  PredictChartAxes,
  PredictChartLegend,
  PredictChartShell,
  niceLinearAxis,
} from "@/components/glpm/insights/predict-chart-theme";

const PRIMARY = "var(--color-primary, #0ea5e9)";
const ACCENT = "var(--color-accent, #f97316)";

export type PerformanceChartSeries = {
  key: string;
  name: string;
  color?: string;
};

function seriesColor(series: PerformanceChartSeries, index: number): string {
  if (series.color) return series.color;
  return index === 0 ? PRIMARY : ACCENT;
}

function ChartTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: unknown;
    color?: string;
    dataKey?: string | number;
  }>;
  label?: string | number;
  formatter?: (value: number, name: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="chart-float-tooltip min-w-[10rem] max-w-[16rem] rounded-xl px-3 py-2.5 text-xs"
      style={{
        background: "var(--chart-tooltip-bg)",
        color: "var(--chart-tooltip-fg)",
        border: "1px solid var(--chart-tooltip-border)",
        boxShadow: "var(--chart-tooltip-shadow)",
      }}
    >
      {label != null && String(label).length > 0 ? (
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
          {label}
        </p>
      ) : null}
      <ul className="space-y-1">
        {payload.map((item, i) => {
          const name = String(item.name ?? item.dataKey ?? "Value");
          const raw = Number(item.value);
          const text = formatter
            ? formatter(raw, name)
            : Number.isFinite(raw)
              ? raw.toFixed(2)
              : String(item.value ?? "-");
          return (
            <li
              key={`${name}-${i}`}
              className="flex items-center justify-between gap-3"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-foreground">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color ?? PRIMARY }}
                />
                <span className="truncate">{name}</span>
              </span>
              <span className="tabular-nums font-semibold text-foreground">
                {text}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function finiteValues(
  data: Array<Record<string, string | number | null>>,
  keys: string[]
): number[] {
  const values: number[] = [];
  for (const row of data) {
    for (const key of keys) {
      const value = row[key];
      if (typeof value === "number" && Number.isFinite(value)) values.push(value);
    }
  }
  return values;
}

export function PerformanceLineChart({
  data,
  xKey,
  xLabel,
  yLabel,
  series,
  emptyMessage,
  yTickFormatter,
  tooltipFormatter,
  tooltipLabelFormatter,
  xTickFormatter,
  xType = "category",
  xReversed = false,
  yMinFloor,
  yWidth = 40,
}: {
  data: Array<Record<string, string | number | null>>;
  xKey: string;
  xLabel: string;
  yLabel: string;
  series: PerformanceChartSeries[];
  emptyMessage: string;
  yTickFormatter?: (value: number) => string;
  tooltipFormatter?: (value: number, name: string) => string;
  tooltipLabelFormatter?: (label: string | number) => string;
  xTickFormatter?: (value: string | number) => string;
  xType?: "category" | "number";
  xReversed?: boolean;
  yMinFloor?: number;
  yWidth?: number;
}) {
  const keys = series.map((item) => item.key);
  const axis = niceLinearAxis(finiteValues(data, keys), {
    minFloor: yMinFloor,
    targetTicks: 4,
  });
  const legend = series.map((item, index) => ({
    value: item.name,
    color: seriesColor(item, index),
  }));
  const xValues =
    xType === "number"
      ? data
          .map((row) => row[xKey])
          .filter((value): value is number => typeof value === "number")
      : [];
  const xDomain =
    xType === "number" && xValues.length
      ? ([Math.min(...xValues), Math.max(...xValues)] as [number, number])
      : undefined;

  if (!data.length) {
    return (
      <PredictChartShell>
        <p className="type-meta">{emptyMessage}</p>
      </PredictChartShell>
    );
  }

  return (
    <PredictChartShell>
      <PredictChartAxes xLabel={xLabel} yLabel={yLabel}>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={PREDICT_CHART_MARGIN}>
              <CartesianGrid stroke="var(--divider)" vertical={false} />
              <XAxis
                dataKey={xKey}
                type={xType}
                domain={xDomain}
                tick={PREDICT_AXIS_TICK}
                axisLine={false}
                tickLine={false}
                reversed={xReversed}
                minTickGap={16}
                padding={{ left: 18, right: 18 }}
                tickFormatter={xTickFormatter}
              />
              <YAxis
                tick={PREDICT_AXIS_TICK}
                axisLine={false}
                tickLine={false}
                width={yWidth}
                domain={axis.domain}
                ticks={axis.ticks}
                interval={0}
                tickFormatter={yTickFormatter}
              />
              <Tooltip
                content={(props) => (
                  <ChartTooltip
                    active={props.active}
                    payload={props.payload?.map((item) => ({
                      name: item.name != null ? String(item.name) : undefined,
                      value: item.value,
                      color: item.color,
                      dataKey:
                        item.dataKey != null ? String(item.dataKey) : undefined,
                    }))}
                    label={
                      tooltipLabelFormatter && props.label != null
                        ? tooltipLabelFormatter(props.label)
                        : props.label
                    }
                    formatter={
                      tooltipFormatter ??
                      ((value) =>
                        Number.isFinite(value) ? value.toFixed(2) : "-")
                    }
                  />
                )}
              />
              {series.map((item, index) => (
                <Line
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  name={item.name}
                  stroke={seriesColor(item, index)}
                  strokeWidth={1.75}
                  dot={false}
                  activeDot={{ r: 3.5, strokeWidth: 0 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </PredictChartAxes>
      <PredictChartLegend payload={legend} />
    </PredictChartShell>
  );
}
