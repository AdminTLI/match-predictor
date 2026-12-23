"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0">
        <p className="mb-2 text-sm font-semibold">Table rank</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="gameweek" tick={{ fontSize: 11 }} />
              <YAxis reversed allowDecimals={false} domain={[1, "dataMax"]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="homeActual" name={`${home.teamName} table`} stroke={HOME} dot={false} />
              <Line type="monotone" dataKey="awayActual" name={`${away.teamName} table`} stroke={AWAY} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="min-w-0">
        <p className="mb-2 text-sm font-semibold">xG table rank</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="gameweek" tick={{ fontSize: 11 }} />
              <YAxis reversed allowDecimals={false} domain={[1, "dataMax"]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="homeXg" name={`${home.teamName} xG table`} stroke={HOME} dot={false} />
              <Line type="monotone" dataKey="awayXg" name={`${away.teamName} xG table`} stroke={AWAY} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="min-w-0 lg:col-span-2">
        <p className="mb-2 text-sm font-semibold">Momentum (rolling 5-match xG difference)</p>
        <p className="type-meta mb-2">Display only. This is not a model input. Last-6 form remains the CX form factor.</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="gameweek" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="homeMomentum" name={home.teamName} stroke={HOME} dot={false} />
              <Line type="monotone" dataKey="awayMomentum" name={away.teamName} stroke={AWAY} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
