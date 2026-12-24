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
import { ChartTooltip } from "@/components/glpm/insights/charts";
import {
  PREDICT_AXIS_TICK,
  PREDICT_CHART_MARGIN,
  PredictChartAxes,
  PredictChartLegend,
  PredictChartShell,
  evenRankAxis,
  niceLinearAxis,
} from "@/components/glpm/insights/predict-chart-theme";
import type { TeamSeasonProgress } from "@/lib/glpm/season-progress";

const HOME = "var(--color-primary, #0ea5e9)";
const AWAY = "var(--color-accent, #f97316)";

function mergeProgress(home: TeamSeasonProgress, away: TeamSeasonProgress) {
  const gws = [...new Set([...home.points, ...away.points].map((p) => p.gameweek))].sort(
    (a, b) => a - b
  );
  return gws.map((gw) => {
    const h = home.points.find((p) => p.gameweek === gw);
    const a = away.points.find((p) => p.gameweek === gw);
    return {
      gameweek: gw,
      homeActual: h?.actualRank ?? null,
      awayActual: a?.actualRank ?? null,
      homeXg: h?.xgRank ?? null,
      awayXg: a?.xgRank ?? null,
      homeMomentum: h?.momentum ?? null,
      awayMomentum: a?.momentum ?? null,
    };
  });
}

function maxRank(values: Array<number | null>): number {
  const ranks = values.filter((value): value is number => value != null && Number.isFinite(value));
  return ranks.length ? Math.max(...ranks) : 20;
}

function GameWeekTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: unknown; color?: string; dataKey?: string | number }>;
  label?: string | number;
}) {
  return (
    <ChartTooltip
      active={active}
      payload={payload}
      label={label != null ? `Game Week ${label}` : undefined}
      formatter={(value) => (Number.isFinite(value) ? String(value) : "-")}
    />
  );
}

function RankChart({
  data,
  homeKey,
  awayKey,
  homeName,
  awayName,
  title,
  yLabel,
}: {
  data: ReturnType<typeof mergeProgress>;
  homeKey: "homeActual" | "homeXg";
  awayKey: "awayActual" | "awayXg";
  homeName: string;
  awayName: string;
  yLabel: string;
  title: string;
}) {
  const axis = evenRankAxis(
    maxRank(data.flatMap((row) => [row[homeKey], row[awayKey]]))
  );

  return (
    <PredictChartShell title={title}>
    <PredictChartAxes xLabel="Game week" yLabel={yLabel}>
    <div className="h-80">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={PREDICT_CHART_MARGIN}>
          <CartesianGrid stroke="var(--divider)" vertical={false} />
          <XAxis
            dataKey="gameweek"
            tick={PREDICT_AXIS_TICK}
            axisLine={false}
            tickLine={false}
            interval={0}
            minTickGap={0}
            padding={{ left: 18, right: 18 }}
            tickFormatter={(value: number) => String(value)}
          />
          <YAxis
            reversed
            allowDecimals={false}
            domain={axis.domain}
            ticks={axis.ticks}
            interval={0}
            tick={PREDICT_AXIS_TICK}
            axisLine={false}
            tickLine={false}
            width={28}
          />
          <Tooltip content={<GameWeekTooltip />} />
          <Line
            type="monotone"
            dataKey={homeKey}
            name={homeName}
            stroke={HOME}
            strokeWidth={1.75}
            dot={false}
            activeDot={{ r: 3.5, strokeWidth: 0 }}
          />
          <Line
            type="monotone"
            dataKey={awayKey}
            name={awayName}
            stroke={AWAY}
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
        { value: homeName, color: HOME },
        { value: awayName, color: AWAY },
      ]}
    />
    </PredictChartShell>
  );
}

export function SeasonProgressCharts({
  home,
  away,
}: {
  home: TeamSeasonProgress;
  away: TeamSeasonProgress;
}) {
  const data = mergeProgress(home, away);
  if (!data.length) {
    return <p className="type-meta">Season graphs need finished regular-season matches.</p>;
  }

  const momentumAxis = niceLinearAxis(
    data.flatMap((row) => [row.homeMomentum, row.awayMomentum]).filter(
      (value): value is number => value != null
    ),
    { targetTicks: 4 }
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0">
        <RankChart
          data={data}
          homeKey="homeActual"
          awayKey="awayActual"
          homeName={`${home.teamName} table`}
          awayName={`${away.teamName} table`}
          title="Table rank"
          yLabel="League position (rank)"
        />
      </div>
      <div className="min-w-0 border-t border-glass-border pt-5 lg:border-t-0 lg:pt-0">
        <RankChart
          data={data}
          homeKey="homeXg"
          awayKey="awayXg"
          homeName={`${home.teamName} xG table`}
          awayName={`${away.teamName} xG table`}
          title="xG table rank"
          yLabel="xG table position (rank)"
        />
      </div>
      <div className="min-w-0 border-t border-glass-border pt-5 lg:col-span-2">
        <PredictChartShell title="Momentum (rolling 5-match xG difference)">
        <PredictChartAxes xLabel="Game week" yLabel="xG difference (xG)">
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={PREDICT_CHART_MARGIN}>
              <CartesianGrid stroke="var(--divider)" vertical={false} />
              <XAxis
                dataKey="gameweek"
                tick={PREDICT_AXIS_TICK}
                axisLine={false}
                tickLine={false}
                interval={0}
                minTickGap={0}
                padding={{ left: 18, right: 18 }}
                tickFormatter={(value: number) => String(value)}
              />
              <YAxis
                tick={PREDICT_AXIS_TICK}
                axisLine={false}
                tickLine={false}
                width={40}
                domain={momentumAxis.domain}
                ticks={momentumAxis.ticks}
                interval={0}
                tickFormatter={(value: number) => value.toFixed(1)}
              />
              <Tooltip content={<GameWeekTooltip />} />
              <Line
                type="monotone"
                dataKey="homeMomentum"
                name={home.teamName}
                stroke={HOME}
                strokeWidth={1.75}
                dot={false}
                activeDot={{ r: 3.5, strokeWidth: 0 }}
              />
              <Line
                type="monotone"
                dataKey="awayMomentum"
                name={away.teamName}
                stroke={AWAY}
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
            { value: home.teamName, color: HOME },
            { value: away.teamName, color: AWAY },
          ]}
        />
        </PredictChartShell>
      </div>
    </div>
  );
}
