"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { InsightCard, InsightChapter } from "@/components/glpm/insights/InsightCard";
import { ChartTooltip } from "@/components/glpm/insights/charts";
import { SingleTeamPitch } from "@/components/glpm/insights/LineupPitch";
import {
  PREDICT_AXIS_TICK,
  PREDICT_CHART_MARGIN,
  PredictChartAxes,
  PredictChartLegend,
  PredictChartShell,
  evenRankAxis,
  niceLinearAxis,
} from "@/components/glpm/insights/predict-chart-theme";
import { LineupChanges } from "@/components/glpm/insights/SquadAbsencesPanel";
import { DATA_TABLE_CLASS } from "@/components/glpm/insights/primitives";
import type { TeamAvailability } from "@/lib/glpm/availability";
import { resolveClubLogo } from "@/lib/glpm/club-logo";
import type { ResolvedXi, ResolvedXiPlayer } from "@/lib/glpm/resolve-default-xi";
import type { TeamSeasonProgress } from "@/lib/glpm/season-progress";
import { formatMatchDateLabel } from "@/lib/glpm/upcoming-fixtures";
import { TeamUpcomingFixturesRail } from "@/components/glpm/TeamUpcomingFixturesRail";
import type { GlpmHubUpcomingMatch } from "@/lib/glpm/hub-types";

type IdentityXi = ResolvedXi & {
  bench: ResolvedXiPlayer[];
  benchLabel: "Substitutes" | "Squad";
  match: {
    matchSmId: number;
    opponentName: string;
    opponentSmId: number;
    isHome: boolean;
    score: string | null;
    matchDate: string | null;
    kickoffAt: string | null;
  } | null;
};

type IdentityPayload = {
  team: {
    smId: number;
    name: string;
    slug: string;
    href: string;
    logoUrl: string;
    stadium: string | null;
    city: string | null;
    areaName: string | null;
  };
  league: { smId: number; name: string } | null;
  seasonId: number | null;
  standing: {
    rank: number;
    points: number;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalDifference: number;
    form: Array<"W" | "D" | "L">;
  } | null;
  lastMatch: {
    matchSmId: number;
    isHome: boolean;
    opponentName: string;
    score: string | null;
    matchDate: string | null;
    kickoffAt: string | null;
  } | null;
  upcoming: GlpmHubUpcomingMatch[];
  lastOfficialXi: IdentityXi | null;
  nextMatchXi: IdentityXi | null;
  formations: Array<{ formation: string; matches: number }>;
  recurringXis: Array<{ count: number; names: string[] }>;
  coach: { name: string; tenure: string | null; photoUrl: string | null } | null;
  style: {
    style_labels?: string[] | null;
    possession_avg?: number | null;
    ppda_avg?: number | null;
    directness_avg?: number | null;
  } | null;
  vsStyle: Array<{ style: string; liftPct: number; n: number }>;
  ratings: Array<{ key: string; label: string; value: number }>;
  metrics: {
    played: number;
    goalsFor: number | null;
    goalsAgainst: number | null;
    xgf: number | null;
    xga: number | null;
    xgScore: number | null;
    xpts: number | null;
    goalsVsXg: number | null;
    possessionAvg: number | null;
    ppdaAvg: number | null;
  };
  splits: {
    home: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number; xgf: number | null; xga: number | null };
    away: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number; xgf: number | null; xga: number | null };
  };
  matchXg: Array<{
    matchSmId: number;
    date: string | null;
    opponentName: string;
    isHome: boolean;
    xgFor: number | null;
    xgAgainst: number | null;
    goalsFor: number | null;
    goalsAgainst: number | null;
  }>;
  seasonProgress: TeamSeasonProgress | null;
  players: Array<{
    playerSmId: number;
    name: string;
    photoUrl: string | null;
    position: string | null;
    jersey: number | null;
    apps: number;
    starts: number;
    minutes: number | null;
    goals: number | null;
    assists: number | null;
    shots: number | null;
    keyPasses: number | null;
    xg: number | null;
    xa: number | null;
    xgPer90: number | null;
  }>;
  countingPresent: {
    goals: boolean;
    assists: boolean;
    shots: boolean;
    keyPasses: boolean;
    xa: boolean;
  };
  coverage: { coverage: number; finished: number; withXg: number } | null;
  showSeasonXg: boolean;
  availability: TeamAvailability;
};

function dash(value: string | number | null | undefined, digits?: number): string {
  if (value == null || value === "") return "-";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "-";
    return digits != null ? value.toFixed(digits) : String(value);
  }
  return value;
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function clampPct(value: number): number {
  return Math.max(4, Math.min(96, value));
}

function StyleAxis({
  label,
  value,
  caption,
  left,
  right,
  markerPct,
}: {
  label: string;
  value: string;
  caption: string;
  left: string;
  right: string;
  markerPct: number;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="min-w-0 text-right tabular-nums font-medium">
          {value}
          <span className="type-meta ml-2 font-normal">{caption}</span>
        </span>
      </div>
      <span className="relative block h-2 rounded-full bg-foreground/10">
        <span
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary shadow-sm"
          style={{ left: `${clampPct(markerPct)}%` }}
        />
      </span>
      <div className="flex items-center justify-between gap-2 type-meta">
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </div>
  );
}

function Crest({ name, src, size = 56 }: { name: string; src: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span
        className="flex items-center justify-center rounded-full bg-foreground/8 font-semibold"
        style={{ width: size, height: size }}
      >
        {name.slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className="object-contain"
      style={{ width: size, height: size }}
      onError={() => setBroken(true)}
    />
  );
}

function JerseyBadge({ jersey, size = 28 }: { jersey: number | null; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-foreground/8 text-[11px] font-semibold tabular-nums"
      style={{ width: size, height: size }}
    >
      {jersey ?? "-"}
    </span>
  );
}

function FormDots({ form }: { form: Array<"W" | "D" | "L"> }) {
  if (!form.length) return <span className="text-muted">-</span>;
  return (
    <span className="inline-flex gap-1">
      {form.map((r, i) => (
        <span
          key={`${r}-${i}`}
          className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold text-white ${
            r === "W" ? "bg-emerald-600" : r === "D" ? "bg-slate-400" : "bg-rose-600"
          }`}
        >
          {r}
        </span>
      ))}
    </span>
  );
}

function BenchList({
  players,
  label,
  unavailableIds,
}: {
  players: ResolvedXiPlayer[];
  label: string;
  unavailableIds: Set<number>;
}) {
  return (
    <div>
      <p className="type-meta mb-3 font-semibold uppercase tracking-wide">{label}</p>
      {players.length ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {players.map((player) => (
            <li key={player.playerSmId} className="flex items-center gap-2 truncate text-sm">
              <JerseyBadge jersey={player.jerseyNumber ?? null} size={24} />
              <span className="truncate">
                {player.playerName}
                {unavailableIds.has(player.playerSmId) ? " · Out" : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-meta">No substitutes listed.</p>
      )}
    </div>
  );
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

function SingleProgressCharts({
  progress,
  teamName,
}: {
  progress: TeamSeasonProgress | null;
  teamName: string;
}) {
  const data = progress?.points ?? [];
  if (!data.length) {
    return <p className="type-meta">Season graphs need finished regular-season matches.</p>;
  }
  const rankMax = Math.max(
    1,
    ...data.flatMap((row) => [row.actualRank, row.xgRank]).filter((v): v is number => v != null)
  );
  const rankAxis = evenRankAxis(rankMax);
  const momentumAxis = niceLinearAxis(
    data.map((row) => row.momentum).filter((v): v is number => v != null),
    { targetTicks: 4 }
  );
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="min-w-0">
        <PredictChartShell title="Table rank">
          <PredictChartAxes xLabel="Game week" yLabel="League position (rank)">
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
                    tick={PREDICT_AXIS_TICK}
                    axisLine={false}
                    tickLine={false}
                    width={28}
                    domain={rankAxis.domain}
                    ticks={rankAxis.ticks}
                    interval={0}
                  />
                  <Tooltip content={<GameWeekTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="actualRank"
                    name={`${teamName} table`}
                    stroke="var(--primary)"
                    strokeWidth={1.75}
                    dot={false}
                    activeDot={{ r: 3.5, strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </PredictChartAxes>
          <PredictChartLegend payload={[{ value: `${teamName} table`, color: "var(--primary)" }]} />
        </PredictChartShell>
      </div>
      <div className="min-w-0 border-t border-glass-border pt-6 lg:border-t-0 lg:pt-0">
        <PredictChartShell title="xG table rank">
          <PredictChartAxes xLabel="Game week" yLabel="xG table position (rank)">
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
                    tick={PREDICT_AXIS_TICK}
                    axisLine={false}
                    tickLine={false}
                    width={28}
                    domain={rankAxis.domain}
                    ticks={rankAxis.ticks}
                    interval={0}
                  />
                  <Tooltip content={<GameWeekTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="xgRank"
                    name={`${teamName} xG table`}
                    stroke="var(--accent)"
                    strokeWidth={1.75}
                    dot={false}
                    activeDot={{ r: 3.5, strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </PredictChartAxes>
          <PredictChartLegend payload={[{ value: `${teamName} xG table`, color: "var(--accent)" }]} />
        </PredictChartShell>
      </div>
      <div className="min-w-0 border-t border-glass-border pt-6 lg:col-span-2">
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
                  <Tooltip
                    content={
                      <ChartTooltip
                        formatter={(value) => (Number.isFinite(value) ? Number(value).toFixed(2) : "-")}
                      />
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="momentum"
                    name={teamName}
                    stroke="var(--primary)"
                    strokeWidth={1.75}
                    dot={false}
                    activeDot={{ r: 3.5, strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </PredictChartAxes>
          <PredictChartLegend payload={[{ value: teamName, color: "var(--primary)" }]} />
        </PredictChartShell>
      </div>
    </div>
  );
}

type SortKey = "name" | "apps" | "starts" | "minutes" | "goals" | "assists" | "shots" | "keyPasses" | "xg" | "xa" | "xgPer90";

const noopSubscribe = () => () => {};

export function TeamIdentityClient({
  teamSmId,
  initial = null,
}: {
  teamSmId: number;
  teamSlug: string;
  /** Server-loaded club data; without it the page fetches on mount. */
  initial?: IdentityPayload | null;
}) {
  const [data, setData] = useState<IdentityPayload | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [xiMode, setXiMode] = useState<"last" | "next">("last");
  const [sortKey, setSortKey] = useState<SortKey>("minutes");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  const hasInitial = initial != null;
  useEffect(() => {
    if (hasInitial) return;
    const qs = new URLSearchParams({ teamSmId: String(teamSmId) });
    fetch(`/api/glpm/team-identity?${qs.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Unable to load team");
        setData(json);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load team"));
  }, [teamSmId, hasInitial]);

  const unavailableIds = useMemo(
    () => new Set((data?.availability.players ?? []).map((p) => p.playerSmId)),
    [data]
  );

  const activeXi = xiMode === "next" ? data?.nextMatchXi ?? data?.lastOfficialXi : data?.lastOfficialXi ?? data?.nextMatchXi;

  const sortedPlayers = useMemo(() => {
    const rows = [...(data?.players ?? [])];
    rows.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string" || typeof bv === "string") {
        return String(av ?? "").localeCompare(String(bv ?? "")) * (sortDir === "asc" ? 1 : -1);
      }
      const an = av == null ? -Infinity : Number(av);
      const bn = bv == null ? -Infinity : Number(bv);
      return (an - bn) * (sortDir === "asc" ? 1 : -1);
    });
    return rows;
  }, [data, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "name" ? "asc" : "desc");
    }
  }

  if (error) return <p className="text-sm text-rose-600">{error}</p>;
  // Kickoff times use the reader's time zone, which the server does not know.
  if (!data || !hydrated) return <p className="type-meta">Loading club...</p>;

  const leaders = {
    xg: [...data.players].filter((p) => p.xg != null).sort((a, b) => (b.xg ?? 0) - (a.xg ?? 0))[0],
    minutes: [...data.players].filter((p) => p.minutes != null).sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0))[0],
    goals: [...data.players].filter((p) => p.goals != null).sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0))[0],
  };

  const formationMax = Math.max(1, ...data.formations.map((f) => f.matches));
  const styleLabels = (data.style?.style_labels ?? []).map((label) =>
    capitalizeFirst(label.replace(/_/g, " "))
  );
  const possessionAvg = data.style?.possession_avg ?? data.metrics.possessionAvg;
  const ppdaAvg = data.style?.ppda_avg ?? data.metrics.ppdaAvg;
  const directnessAvg = data.style?.directness_avg ?? null;
  const vsStyleMax = Math.max(1, ...data.vsStyle.map((row) => Math.abs(row.liftPct)));

  const metricItems = [
    { label: "xGF", value: dash(data.metrics.xgf, 2) },
    { label: "xGA", value: dash(data.metrics.xga, 2) },
    { label: "xG Score", value: dash(data.metrics.xgScore, 2) },
    { label: "xPTS", value: dash(data.metrics.xpts, 1) },
    { label: "Goals vs xG", value: dash(data.metrics.goalsVsXg, 2) },
    { label: "Possession", value: data.metrics.possessionAvg == null ? "-" : `${data.metrics.possessionAvg}%` },
    { label: "PPDA", value: dash(data.metrics.ppdaAvg, 2) },
  ];

  return (
    <div className="space-y-10">
      <section className="liquid-glass-panel rounded-2xl p-5 sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
          <Crest name={data.team.name} src={data.team.logoUrl} size={88} />
          <div className="min-w-0 flex-1 space-y-5">
            <div className="space-y-2">
              <p className="type-meta font-semibold uppercase tracking-wide">
                <Link href="/teams" className="hover:underline">
                  Teams
                </Link>
                {data.league ? ` · ${data.league.name}` : ""}
              </p>
              <h1 className="type-page-title">{data.team.name}</h1>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <p className="type-meta">Rank</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {data.standing ? data.standing.rank : "-"}
                </p>
              </div>
              <div>
                <p className="type-meta">Points</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {data.standing ? data.standing.points : "-"}
                </p>
              </div>
              <div>
                <p className="type-meta">W-D-L</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {data.standing
                    ? `${data.standing.won}-${data.standing.drawn}-${data.standing.lost}`
                    : "-"}
                </p>
              </div>
              <div>
                <p className="type-meta">Goal difference</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {data.standing
                    ? data.standing.goalDifference > 0
                      ? `+${data.standing.goalDifference}`
                      : data.standing.goalDifference
                    : "-"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
              <div>
                <p className="type-meta mb-2">Last 5</p>
                <FormDots form={data.standing?.form ?? []} />
              </div>
              <div>
                <p className="type-meta mb-2">Stadium</p>
                <p className="text-sm">
                  {[data.team.stadium, data.team.city].filter(Boolean).join(" · ") || "-"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {data.coach?.photoUrl ? <Crest name={data.coach.name} src={data.coach.photoUrl} size={40} /> : null}
                <div>
                  <p className="type-meta mb-1">Coach</p>
                  <p className="text-sm">
                    {data.coach?.name ?? "Coach unknown"}
                    {data.coach?.tenure ? ` · ${data.coach.tenure}` : ""}
                  </p>
                </div>
              </div>
            </div>
            {data.lastMatch ? (
              <p className="text-sm">
                Last result: {data.lastMatch.isHome ? "Home" : "Away"} vs {data.lastMatch.opponentName}{" "}
                {data.lastMatch.score ?? "-"}
                {data.lastMatch.matchDate ? ` · ${formatMatchDateLabel(data.lastMatch.matchDate, data.lastMatch.kickoffAt)}` : ""}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <InsightChapter title="Upcoming matches" overflowX="hidden">
        <div className="lg:col-span-2 min-w-0">
          {data.upcoming.length ? (
            <TeamUpcomingFixturesRail
              matches={data.upcoming}
              seasonId={data.seasonId}
              competitionId={data.league?.smId ?? null}
            />
          ) : (
            <p className="type-meta">No remaining fixtures for this season.</p>
          )}
        </div>
      </InsightChapter>

      <InsightChapter title="Starting XI">
        <div className="lg:col-span-2 space-y-5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                xiMode === "last" ? "bg-primary text-white" : "bg-foreground/8"
              }`}
              onClick={() => setXiMode("last")}
            >
              Last Official XI
            </button>
            <button
              type="button"
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                xiMode === "next" ? "bg-primary text-white" : "bg-foreground/8"
              }`}
              onClick={() => setXiMode("next")}
            >
              Next Match
            </button>
          </div>
          {activeXi ? (
            <>
              <p className="text-sm">
                {xiMode === "next" ? activeXi.sourceLabel : "Official"}
                {activeXi.formation ? ` · ${activeXi.formation}` : ""}
                {activeXi.match
                  ? ` · vs ${activeXi.match.opponentName}${activeXi.match.score ? ` · ${activeXi.match.score}` : ""}`
                  : ""}
              </p>
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                <SingleTeamPitch xi={activeXi} unavailableIds={unavailableIds} />
                <div className="space-y-5">
                  <BenchList
                    players={activeXi.bench}
                    label={activeXi.benchLabel}
                    unavailableIds={unavailableIds}
                  />
                  {data.recurringXis[0] ? (
                    <p className="type-meta">
                      Most-used XI ({data.recurringXis[0].count} times): {data.recurringXis[0].names.join(", ")}
                    </p>
                  ) : null}
                </div>
              </div>
            </>
          ) : (
            <p className="type-meta">No starting XI available yet.</p>
          )}
        </div>
      </InsightChapter>

      <InsightChapter title="Availability">
        <div className="lg:col-span-2 space-y-3">
          <p className="type-meta">{data.availability.statusLabel}</p>
          <LineupChanges
            availability={data.availability}
            xiPlayers={activeXi?.players ?? []}
          />
        </div>
      </InsightChapter>

      <InsightChapter title="Season performance">
        <div className="min-w-0 lg:col-span-2 space-y-8">
          <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4 xl:grid-cols-7">
            {metricItems.map((item) => (
              <div key={item.label} className="min-w-0">
                <p className="type-meta truncate">{item.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{item.value}</p>
              </div>
            ))}
          </div>
          <SingleProgressCharts progress={data.seasonProgress} teamName={data.team.name} />
          <InsightCard title="Match xG">
            {data.matchXg.length ? (
              <div className="table-h-scroll">
                <table className={`${DATA_TABLE_CLASS} min-w-[36rem]`}>
                  <thead>
                    <tr>
                      <th className="text-left">Date</th>
                      <th className="text-left">Opponent</th>
                      <th className="text-right">xG</th>
                      <th className="text-right">xGA</th>
                      <th className="text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.matchXg.map((row) => {
                      const result =
                        row.goalsFor == null || row.goalsAgainst == null
                          ? null
                          : row.goalsFor > row.goalsAgainst
                            ? "W"
                            : row.goalsFor < row.goalsAgainst
                              ? "L"
                              : "D";
                      return (
                        <tr key={row.matchSmId} className="border-b border-glass-border/60 last:border-0">
                          <td className="whitespace-nowrap text-muted">
                            {row.date
                              ? new Date(`${row.date}T12:00:00`).toLocaleDateString("en-GB", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })
                              : "-"}
                          </td>
                          <td>
                            <span className="inline-flex items-center gap-2">
                              <span
                                className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[10px] font-bold ${
                                  row.isHome ? "bg-primary/15 text-primary" : "bg-foreground/8 text-muted"
                                }`}
                              >
                                {row.isHome ? "H" : "A"}
                              </span>
                              <Crest name={row.opponentName} src={resolveClubLogo(row.opponentName)} size={22} />
                              <span>{row.opponentName}</span>
                            </span>
                          </td>
                          <td className="text-right">{dash(row.xgFor, 2)}</td>
                          <td className="text-right">{dash(row.xgAgainst, 2)}</td>
                          <td className="text-right">
                            <span className="inline-flex items-center justify-end gap-2">
                              {result ? (
                                <span
                                  className={`inline-flex h-5 w-5 items-center justify-center rounded-sm text-[10px] font-bold text-white ${
                                    result === "W" ? "bg-emerald-600" : result === "D" ? "bg-slate-400" : "bg-rose-600"
                                  }`}
                                >
                                  {result}
                                </span>
                              ) : null}
                              {row.goalsFor == null || row.goalsAgainst == null
                                ? "-"
                                : `${row.goalsFor} - ${row.goalsAgainst}`}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="type-meta">No finished matches yet.</p>
            )}
          </InsightCard>
          {data.ratings.length ? (
            <InsightCard title="GLPM ratings">
              <ul className="space-y-3">
                {data.ratings.map((row) => (
                  <li key={row.key} className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-3 text-sm">
                    <span>{row.label}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-foreground/10">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(0, Math.min(100, row.value))}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums">{Math.round(row.value)}</span>
                  </li>
                ))}
              </ul>
            </InsightCard>
          ) : null}
          <div className="grid gap-6 md:grid-cols-2">
            <InsightCard title="Style">
              {possessionAvg != null || ppdaAvg != null || directnessAvg != null || styleLabels.length ? (
                <div className="space-y-4">
                  {possessionAvg != null ? (
                    <StyleAxis
                      label="Possession"
                      value={`${possessionAvg.toFixed(1)}%`}
                      caption={
                        possessionAvg >= 55
                          ? "High possession"
                          : possessionAvg <= 42
                            ? "Low possession"
                            : "Balanced"
                      }
                      left="Low"
                      right="High"
                      markerPct={possessionAvg}
                    />
                  ) : null}
                  {ppdaAvg != null ? (
                    <StyleAxis
                      label="Pressing"
                      value={`${ppdaAvg.toFixed(1)} PPDA`}
                      caption={
                        ppdaAvg <= 9 ? "High press" : ppdaAvg > 14 ? "Low block" : "Mid block"
                      }
                      left="High press"
                      right="Low block"
                      markerPct={((ppdaAvg - 6) / 12) * 100}
                    />
                  ) : null}
                  {directnessAvg != null ? (
                    <StyleAxis
                      label="Approach"
                      value={directnessAvg < 0.35 ? "Patient" : "Direct"}
                      caption={
                        directnessAvg >= 0.35
                          ? "Direct play"
                          : possessionAvg != null && possessionAvg >= 55
                            ? "Build up play"
                            : "Patient"
                      }
                      left="Build-up"
                      right="Direct"
                      markerPct={((directnessAvg - 0.15) / 0.35) * 100}
                    />
                  ) : null}
                  {possessionAvg == null && ppdaAvg == null && directnessAvg == null && styleLabels.length ? (
                    <ul className="space-y-2 text-sm">
                      {styleLabels.map((label) => (
                        <li key={label}>{label}</li>
                      ))}
                    </ul>
                  ) : null}
                  {styleLabels.filter((label) =>
                    ["Counter attacking", "Crossing oriented", "Set piece reliant"].includes(label)
                  ).length ? (
                    <p className="type-meta">
                      Also{" "}
                      {styleLabels
                        .filter((label) =>
                          ["Counter attacking", "Crossing oriented", "Set piece reliant"].includes(label)
                        )
                        .join(", ")}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm">Style snapshot unavailable</p>
              )}
            </InsightCard>
            <InsightCard title="Home and away">
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["Home", data.splits.home],
                    ["Away", data.splits.away],
                  ] as const
                ).map(([label, split]) => (
                  <div key={label} className="rounded-xl bg-foreground/5 px-3 py-3">
                    <p className="type-meta">{label}</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {split.won}-{split.drawn}-{split.lost}
                    </p>
                    <p className="type-meta mt-1">
                      {split.xgf != null ? `xG ${split.xgf.toFixed(2)}` : "xG -"}
                    </p>
                  </div>
                ))}
              </div>
            </InsightCard>
          </div>
          {data.vsStyle.length ? (
            <InsightCard title="Vs style">
              <ul className="space-y-3">
                {data.vsStyle.slice(0, 8).map((row) => {
                  const positive = row.liftPct >= 0;
                  return (
                    <li key={row.style} className="grid grid-cols-[8.5rem_1fr_3.75rem] items-center gap-3 text-sm">
                      <span>{capitalizeFirst(row.style.replace(/_/g, " "))}</span>
                      <span className="relative h-2 overflow-hidden rounded-full bg-foreground/10">
                        <span
                          className={`absolute top-0 h-full rounded-full ${positive ? "left-1/2 bg-emerald-500" : "right-1/2 bg-rose-500"}`}
                          style={{ width: `${(Math.abs(row.liftPct) / vsStyleMax) * 50}%` }}
                        />
                      </span>
                      <span className={`text-right tabular-nums ${positive ? "text-emerald-500" : "text-rose-500"}`}>
                        {positive ? "+" : ""}
                        {row.liftPct}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            </InsightCard>
          ) : null}
          <InsightCard title="Formations">
            {data.formations.length ? (
              <ul className="space-y-3">
                {data.formations.map((row) => (
                  <li key={row.formation} className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-3 text-sm">
                    <span>{row.formation}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-foreground/10">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${(row.matches / formationMax) * 100}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums">{row.matches}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="type-meta">No regular-season formation history yet.</p>
            )}
          </InsightCard>
        </div>
      </InsightChapter>

      <InsightChapter title="Players">
        <div className="min-w-0 lg:col-span-2 space-y-5">
          {!data.showSeasonXg ? (
            <p className="type-meta">
              Season player xG stays hidden until coverage is checked
              {data.coverage
                ? ` (${data.coverage.withXg}/${data.coverage.finished} regular-season matches)`
                : ""}
              . Null is not zero.
            </p>
          ) : null}
          <div className="grid grid-cols-3 gap-4">
            {[
              {
                label: "Top xG",
                value: leaders.xg ? `${leaders.xg.name} (${leaders.xg.xg?.toFixed(2)})` : "-",
              },
              {
                label: "Top minutes",
                value: leaders.minutes ? `${leaders.minutes.name} (${leaders.minutes.minutes})` : "-",
              },
              {
                label: "Top goals",
                value:
                  leaders.goals && data.countingPresent.goals
                    ? `${leaders.goals.name} (${leaders.goals.goals})`
                    : "-",
              },
            ].map((item) => (
              <div key={item.label} className="min-w-0">
                <p className="type-meta truncate">{item.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{item.value}</p>
              </div>
            ))}
          </div>
          <div className="table-h-scroll">
            <table className={`${DATA_TABLE_CLASS} min-w-[48rem]`}>
              <thead>
                <tr>
                  {(
                    [
                      ["name", "Player"],
                      ["apps", "Apps"],
                      ["starts", "Starts"],
                      ["minutes", "Minutes"],
                      ...(data.countingPresent.goals ? ([["goals", "G"]] as const) : []),
                      ...(data.countingPresent.assists ? ([["assists", "A"]] as const) : []),
                      ...(data.countingPresent.shots ? ([["shots", "Shots"]] as const) : []),
                      ...(data.countingPresent.keyPasses ? ([["keyPasses", "KP"]] as const) : []),
                      ["xg", "xG"],
                      ...(data.countingPresent.xa ? ([["xa", "xA"]] as const) : []),
                      ["xgPer90", "xG/90"],
                    ] as Array<[SortKey, string]>
                  ).map(([key, label]) => (
                    <th key={key} className={key === "name" ? "text-left" : "text-right"} aria-sort={sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
                      <button
                        type="button"
                        className={`inline-flex items-center gap-1 font-medium hover:text-foreground ${
                          key === "name" ? "justify-start" : "ml-auto justify-end"
                        }`}
                        onClick={() => toggleSort(key)}
                      >
                        {label}
                        {sortKey === key ? (
                          <span
                            aria-hidden
                            className={`inline-block h-0 w-0 border-x-[3.5px] border-x-transparent ${
                              sortDir === "asc"
                                ? "border-b-[5px] border-b-current"
                                : "border-t-[5px] border-t-current"
                            }`}
                          />
                        ) : null}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedPlayers.map((p) => (
                  <tr key={p.playerSmId} className="border-b border-glass-border/60 last:border-0">
                    <td>
                      <span className="inline-flex items-center gap-2">
                        <JerseyBadge jersey={p.jersey} />
                        <span>
                          {p.name}
                          {p.position ? ` · ${p.position}` : ""}
                        </span>
                      </span>
                    </td>
                    <td className="text-right">{p.apps}</td>
                    <td className="text-right">{p.starts}</td>
                    <td className="text-right">{dash(p.minutes)}</td>
                    {data.countingPresent.goals ? <td className="text-right">{dash(p.goals)}</td> : null}
                    {data.countingPresent.assists ? <td className="text-right">{dash(p.assists)}</td> : null}
                    {data.countingPresent.shots ? <td className="text-right">{dash(p.shots)}</td> : null}
                    {data.countingPresent.keyPasses ? <td className="text-right">{dash(p.keyPasses)}</td> : null}
                    <td className="text-right">{dash(p.xg, 2)}</td>
                    {data.countingPresent.xa ? <td className="text-right">{dash(p.xa, 2)}</td> : null}
                    <td className="text-right">{dash(p.xgPer90, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </InsightChapter>
    </div>
  );
}
