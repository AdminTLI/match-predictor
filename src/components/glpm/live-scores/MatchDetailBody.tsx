"use client";

import { useEffect, useState } from "react";
import { countryFlagUrl } from "@/lib/glpm/live-scores/league-meta";
import { isGoalLikeKind, type LiveTimelineKind } from "@/lib/glpm/live-scores/event-types";
import { timelineKindLabel } from "@/lib/glpm/live-scores/map-timeline";
import type {
  LiveScoreMatch,
  LiveScoreSideMetrics,
  LiveScoreTimelineEvent,
} from "@/lib/glpm/live-scores/types";
import { FollowMatchButton } from "@/components/portfolio/FollowMatchButton";
import { TrackedEventsPanel } from "@/components/portfolio/EventChips";
import { matchClockLabel } from "@/lib/glpm/live-scores/clock";
import { NationalTeamFlag } from "@/components/world-cup/NationalTeamFlag";
import type { NationalMatchExtras } from "@/lib/world-cup/tournament-match-view";
import { PredictedVsActualPanel } from "../PredictedVsActualPanel";
import { TimelineEventIcon } from "./TimelineEventIcon";

export function MatchCrest({
  name,
  logoUrl,
  size = "md",
}: {
  name: string;
  logoUrl: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const box =
    size === "lg" ? "h-12 w-12 sm:h-14 sm:w-14" : size === "sm" ? "h-7 w-7" : "h-9 w-9";
  const initials = name.slice(0, 2).toUpperCase();

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  if (!logoUrl || failed) {
    return (
      <div
        className={`flex ${box} shrink-0 items-center justify-center text-[10px] font-bold text-muted`}
        aria-hidden
      >
        {initials}
      </div>
    );
  }

  return (
    <div className={`flex ${box} shrink-0 items-center justify-center`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local + SportMonks CDN logos */}
      <img
        src={logoUrl}
        alt=""
        width={size === "lg" ? 56 : size === "sm" ? 28 : 36}
        height={size === "lg" ? 56 : size === "sm" ? 28 : 36}
        className="h-full w-full object-contain"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export function LeagueFlag({ iso }: { iso: string }) {
  if (!iso) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote flag CDN
    <img
      src={countryFlagUrl(iso)}
      alt=""
      width={20}
      height={14}
      className="h-3.5 w-5 shrink-0 rounded-sm object-cover shadow-sm"
    />
  );
}

const RAIL_KIND_PRIORITY: LiveTimelineKind[] = [
  "goal",
  "penalty",
  "pen_shootout_goal",
  "own_goal",
  "red_card",
  "yellow_red_card",
  "yellow_card",
  "missed_penalty",
  "pen_shootout_miss",
  "var",
  "substitution",
];

type RailCluster = {
  id: string;
  /** Display position on the rail (may be nudged apart from neighbors). */
  minute: number;
  events: LiveScoreTimelineEvent[];
  kind: LiveTimelineKind;
  count: number;
};

/**
 * Same-kind events within this window collapse into one counted marker.
 * Different kinds always stay as separate icons.
 */
const RAIL_KIND_WINDOW_MINUTES = 8;
/** Minimum gap between different-kind markers so they do not sit on top of each other. */
const RAIL_MIN_SEPARATION_PCT = 6.5;

function eventRailMinute(event: LiveScoreTimelineEvent): number {
  return event.minute + (event.extraMinute ?? 0) / 10;
}

/**
 * Group only matching event types (e.g. yellows with yellows).
 * Never drops a kind in favor of another - goals, cards, and subs all stay visible.
 * If two different kinds would overlap on a phone rail, nudge them apart horizontally.
 */
function clusterEventsForRail(
  events: LiveScoreTimelineEvent[],
  scale: number
): RailCluster[] {
  // Cluster each kind independently so late yellows are not absorbed by nearby subs.
  const byKind = new Map<LiveTimelineKind, LiveScoreTimelineEvent[]>();
  for (const event of events) {
    const list = byKind.get(event.kind) ?? [];
    list.push(event);
    byKind.set(event.kind, list);
  }

  const clusters: RailCluster[] = [];

  for (const [kind, kindEvents] of byKind) {
    const sorted = [...kindEvents].sort(
      (a, b) => eventRailMinute(a) - eventRailMinute(b) || a.id - b.id
    );

    let bucket: LiveScoreTimelineEvent[] = [];
    let bucketEnd = Number.NEGATIVE_INFINITY;

    const flush = () => {
      if (bucket.length === 0) return;
      const minute =
        bucket.reduce((sum, e) => sum + eventRailMinute(e), 0) / bucket.length;
      const first = bucket[0]!;
      clusters.push({
        id: `rail-${kind}-${first.id}`,
        minute,
        events: bucket,
        kind,
        count: bucket.length,
      });
      bucket = [];
      bucketEnd = Number.NEGATIVE_INFINITY;
    };

    for (const event of sorted) {
      const t = eventRailMinute(event);
      if (bucket.length > 0 && t - bucketEnd > RAIL_KIND_WINDOW_MINUTES) {
        flush();
      }
      bucket.push(event);
      bucketEnd = t;
    }
    flush();
  }

  // Place markers, then nudge overlapping different-kind icons apart on the line.
  type Placed = RailCluster & { pct: number };
  const placed: Placed[] = clusters
    .map((cluster) => ({
      ...cluster,
      pct: Math.min(98, Math.max(2, (cluster.minute / scale) * 100)),
    }))
    .sort((a, b) => a.pct - b.pct || kindPriority(a.kind) - kindPriority(b.kind));

  for (let i = 1; i < placed.length; i++) {
    const prev = placed[i - 1]!;
    const cur = placed[i]!;
    const gap = cur.pct - prev.pct;
    if (gap >= RAIL_MIN_SEPARATION_PCT) continue;
    const need = RAIL_MIN_SEPARATION_PCT - gap;
    const pushLeft = need / 2;
    const pushRight = need / 2;
    prev.pct = Math.max(2, prev.pct - pushLeft);
    cur.pct = Math.min(98, cur.pct + pushRight);
    // If still too close (hit rail edge), push the freer side.
    if (cur.pct - prev.pct < RAIL_MIN_SEPARATION_PCT) {
      if (prev.pct <= 2.05) {
        cur.pct = Math.min(98, prev.pct + RAIL_MIN_SEPARATION_PCT);
      } else if (cur.pct >= 97.95) {
        prev.pct = Math.max(2, cur.pct - RAIL_MIN_SEPARATION_PCT);
      }
    }
  }

  // Resolve cascading overlaps left-to-right once more after edge clamps.
  for (let i = 1; i < placed.length; i++) {
    const prev = placed[i - 1]!;
    const cur = placed[i]!;
    if (cur.pct - prev.pct < RAIL_MIN_SEPARATION_PCT) {
      cur.pct = Math.min(98, prev.pct + RAIL_MIN_SEPARATION_PCT);
    }
  }

  return placed.map((item) => ({
    id: item.id,
    minute: (item.pct / 100) * scale,
    events: item.events,
    kind: item.kind,
    count: item.count,
  }));
}

function kindPriority(kind: LiveTimelineKind): number {
  const idx = RAIL_KIND_PRIORITY.indexOf(kind);
  return idx === -1 ? 99 : idx;
}

function eventMomentSummary(event: LiveScoreTimelineEvent): string {
  if (event.kind === "substitution") {
    return `Sub ${event.playerName ?? "Player on"}`;
  }
  if (isGoalLikeKind(event.kind)) {
    return event.playerName ?? "Goal";
  }
  return event.playerName ?? timelineKindLabel(event.kind);
}

function clusterTitle(cluster: RailCluster): string {
  if (cluster.events.length === 1) {
    const event = cluster.events[0]!;
    return `${event.clockLabel} ${eventMomentSummary(event)}`;
  }
  const label = timelineKindLabel(cluster.kind);
  const clocks = cluster.events.map((e) => e.clockLabel).join(", ");
  return `${cluster.count}× ${label} (${clocks})`;
}

type MomentBlock =
  | { type: "single"; event: LiveScoreTimelineEvent }
  | {
      type: "subs";
      id: string;
      side: LiveScoreTimelineEvent["side"];
      clockLabel: string;
      minute: number;
      swaps: LiveScoreTimelineEvent[];
    };

/** Group same-minute, same-side substitutions into one moments block. */
function buildMomentBlocks(events: LiveScoreTimelineEvent[]): MomentBlock[] {
  const blocks: MomentBlock[] = [];

  for (const event of events) {
    if (event.kind !== "substitution") {
      blocks.push({ type: "single", event });
      continue;
    }

    const last = blocks.at(-1);
    if (
      last?.type === "subs" &&
      last.side === event.side &&
      last.minute === event.minute
    ) {
      last.swaps.push(event);
      continue;
    }

    blocks.push({
      type: "subs",
      id: `subs-${event.id}`,
      side: event.side,
      clockLabel: event.clockLabel,
      minute: event.minute,
      swaps: [event],
    });
  }

  return blocks;
}

function SubSwapRows({
  swaps,
  alignEnd,
}: {
  swaps: LiveScoreTimelineEvent[];
  alignEnd: boolean;
}) {
  return (
    <ul className="mt-1.5 space-y-2">
      {swaps.map((swap) => {
        const on = swap.playerName ?? "Player on";
        const off = swap.relatedPlayerName;
        return (
          <li
            key={swap.id}
            className={`flex flex-col gap-0.5 ${alignEnd ? "items-end" : "items-start"}`}
          >
            <p
              className={`flex max-w-full items-center gap-1.5 text-sm font-medium text-foreground ${
                alignEnd ? "flex-row-reverse" : ""
              }`}
            >
              <span className="shrink-0 rounded bg-emerald-500/15 px-1 py-px text-[9px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                In
              </span>
              <span className="truncate">{on}</span>
            </p>
            {off ? (
              <p
                className={`flex max-w-full items-center gap-1.5 text-[12px] text-muted ${
                  alignEnd ? "flex-row-reverse" : ""
                }`}
              >
                <span className="shrink-0 rounded bg-rose-500/12 px-1 py-px text-[9px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                  Out
                </span>
                <span className="truncate">{off}</span>
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function eventPrimaryLabel(event: LiveScoreTimelineEvent): string {
  if (isGoalLikeKind(event.kind)) {
    const scorer = event.playerName ?? "Goal";
    if (event.kind === "own_goal") return `${scorer} (OG)`;
    if (event.kind === "penalty" || event.kind === "pen_shootout_goal") {
      return `${scorer} (Pen)`;
    }
    return scorer;
  }
  return event.playerName ?? timelineKindLabel(event.kind);
}

function eventSecondaryLabel(event: LiveScoreTimelineEvent): string | null {
  if (event.kind === "substitution") return null;
  if (isGoalLikeKind(event.kind) && event.relatedPlayerName) {
    return `Assist: ${event.relatedPlayerName}`;
  }
  if (event.info) return event.info;
  return null;
}

function MatchTimelineRail({
  events,
  minute,
  durationMinutes,
  complete = false,
}: {
  events: LiveScoreTimelineEvent[];
  minute: number | null;
  durationMinutes: number;
  complete?: boolean;
}) {
  const scale = Math.max(90, durationMinutes || 90);
  const progress = complete
    ? 100
    : minute == null
      ? 0
      : Math.min(100, Math.max(0, (minute / scale) * 100));
  const clusters = clusterEventsForRail(events, scale);

  return (
    <div className="relative w-full px-1">
      <div className="relative flex h-9 items-center">
        <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-glass-border" />
        <div
          className={`absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full ${
            complete ? "bg-slate-400/80 dark:bg-slate-500/80" : "bg-rose-500/80"
          }`}
          style={{ width: `${progress}%` }}
        />
        <div
          className={`absolute top-1/2 z-[1] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white dark:bg-slate-950 ${
            complete ? "border-slate-400 dark:border-slate-500" : "border-rose-500"
          }`}
          style={{ left: `${progress}%` }}
          title={complete ? "FT" : minute != null ? `${minute}'` : undefined}
        />

        {clusters.map((cluster) => {
          const pct = Math.min(98, Math.max(2, (cluster.minute / scale) * 100));
          return (
            <div
              key={cluster.id}
              className="absolute z-[2] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center"
              style={{ left: `${pct}%`, top: "50%" }}
              title={clusterTitle(cluster)}
            >
              <TimelineEventIcon kind={cluster.kind} onRail count={cluster.count} />
            </div>
          );
        })}
      </div>

      <div className="mt-0.5 flex justify-between text-[10px] font-medium tabular-nums text-muted">
        <span>0&apos;</span>
        <span>HT</span>
        <span>{scale}&apos;</span>
      </div>
    </div>
  );
}

function EventDetailsList({
  events,
  emptyLabel = "No key moments yet.",
}: {
  events: LiveScoreTimelineEvent[];
  emptyLabel?: string;
}) {
  if (events.length === 0) {
    return <p className="py-2 text-center text-xs text-muted">{emptyLabel}</p>;
  }

  const blocks = buildMomentBlocks(events);

  return (
    <ul className="space-y-0.5">
      {blocks.map((block) => {
        if (block.type === "subs") {
          const isAway = block.side === "away";
          const label =
            block.swaps.length === 1 ? "Substitution" : `${block.swaps.length} substitutions`;
          return (
            <li
              key={block.id}
              className={`flex items-start gap-3 py-2.5 ${isAway ? "flex-row-reverse text-right" : ""}`}
            >
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface/80 ring-1 ring-glass-border">
                <TimelineEventIcon kind="substitution" count={block.swaps.length} />
              </span>
              <div className={`min-w-0 flex-1 ${isAway ? "text-right" : ""}`}>
                <p className="text-sm font-medium text-foreground">
                  <span className="tabular-nums text-muted">{block.clockLabel}</span>
                  <span className="mx-1.5 text-muted-subtle">·</span>
                  {label}
                </p>
                <SubSwapRows swaps={block.swaps} alignEnd={isAway} />
              </div>
            </li>
          );
        }

        const { event } = block;
        const secondary = eventSecondaryLabel(event);
        const isAway = event.side === "away";
        return (
          <li
            key={event.id}
            className={`flex items-center gap-3 py-2.5 ${isAway ? "flex-row-reverse text-right" : ""}`}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface/80 ring-1 ring-glass-border">
              <TimelineEventIcon kind={event.kind} />
            </span>
            <div className={`min-w-0 flex-1 ${isAway ? "text-right" : ""}`}>
              <p className="truncate text-sm font-medium text-foreground">
                <span className="tabular-nums text-muted">{event.clockLabel}</span>
                <span className="mx-1.5 text-muted-subtle">·</span>
                {eventPrimaryLabel(event)}
              </p>
              {secondary ? (
                <p className="mt-0.5 truncate text-[11px] text-muted">{secondary}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function formatMetric(value: number | null, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return "-";
  return digits > 0 ? value.toFixed(digits) : String(Math.round(value));
}

function metricsFromMatch(match: LiveScoreMatch): {
  home: LiveScoreSideMetrics;
  away: LiveScoreSideMetrics;
} {
  const homeActual = match.actualHomeStats;
  const awayActual = match.actualAwayStats;
  if (homeActual || awayActual) {
    return {
      home: {
        possessionPct: homeActual?.possession ?? match.homeMetrics.possessionPct,
        shots: homeActual?.shots ?? match.homeMetrics.shots,
        shotsOnTarget: homeActual?.shotsOnTarget ?? match.homeMetrics.shotsOnTarget,
        corners: homeActual?.corners ?? match.homeMetrics.corners,
        xg: homeActual?.xg ?? match.homeMetrics.xg,
      },
      away: {
        possessionPct: awayActual?.possession ?? match.awayMetrics.possessionPct,
        shots: awayActual?.shots ?? match.awayMetrics.shots,
        shotsOnTarget: awayActual?.shotsOnTarget ?? match.awayMetrics.shotsOnTarget,
        corners: awayActual?.corners ?? match.awayMetrics.corners,
        xg: awayActual?.xg ?? match.awayMetrics.xg,
      },
    };
  }
  return { home: match.homeMetrics, away: match.awayMetrics };
}

function MatchMetricsStrip({
  home,
  away,
  title,
  includeXg = true,
}: {
  home: LiveScoreSideMetrics;
  away: LiveScoreSideMetrics;
  title: string;
  includeXg?: boolean;
}) {
  const rows: Array<{ label: string; home: string; away: string }> = [
    {
      label: "Possession",
      home: home.possessionPct != null ? `${formatMetric(home.possessionPct)}%` : "-",
      away: away.possessionPct != null ? `${formatMetric(away.possessionPct)}%` : "-",
    },
    {
      label: "Shots (SoT)",
      home: `${formatMetric(home.shots)} (${formatMetric(home.shotsOnTarget)})`,
      away: `${formatMetric(away.shots)} (${formatMetric(away.shotsOnTarget)})`,
    },
    {
      label: "Corners",
      home: formatMetric(home.corners),
      away: formatMetric(away.corners),
    },
  ];
  if (includeXg) {
    rows.push({
      label: "xG",
      home: formatMetric(home.xg, 2),
      away: formatMetric(away.xg, 2),
    });
  }

  const hasAny = [home, away].some(
    (m) =>
      m.possessionPct != null ||
      m.shots != null ||
      m.shotsOnTarget != null ||
      m.corners != null ||
      (includeXg && m.xg != null)
  );
  if (!hasAny) return null;

  return <MetricRows title={title} rows={rows} />;
}

function MetricRows({
  title,
  rows,
  note,
}: {
  title: string;
  rows: Array<{ label: string; home: string; away: string }>;
  note?: string | null;
}) {
  return (
    <div>
      <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">
        {title}
      </p>
      <div className="space-y-1.5">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-xs"
          >
            <span className="text-right font-semibold tabular-nums text-foreground">{row.home}</span>
            <span className="min-w-[5.5rem] text-center text-[11px] text-muted">{row.label}</span>
            <span className="text-left font-semibold tabular-nums text-foreground">{row.away}</span>
          </div>
        ))}
      </div>
      {note ? <p className="mt-2 text-center text-[11px] text-muted">{note}</p> : null}
    </div>
  );
}

function compactFinishedStatus(statusLabel: string): string {
  const raw = statusLabel.trim();
  const lower = raw.toLowerCase();
  if (lower === "full time" || lower === "ft" || lower === "finished") return "FT";
  if (lower === "et" || lower.startsWith("extra") || lower === "aet") return "AET";
  if (
    lower === "pen" ||
    lower === "pens" ||
    lower === "penalties" ||
    lower === "after penalties"
  ) {
    return "Pens";
  }
  return raw;
}

function MatchStatusPill({
  match,
  phase,
  compact = false,
}: {
  match: LiveScoreMatch;
  phase: "live" | "finished";
  compact?: boolean;
}) {
  const clock = matchClockLabel(match, phase);
  const clockAria = clock;

  if (phase === "finished") {
    const statusShort = compactFinishedStatus(match.statusLabel);
    return (
      <span
        className={`inline-flex items-center justify-center whitespace-nowrap rounded-full bg-slate-500/15 font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 ${
          compact ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-1 text-[10px] sm:px-2.5 sm:text-[11px]"
        }`}
        title={clockAria}
        aria-label={clockAria}
      >
        <span className="tabular-nums">{statusShort}</span>
      </span>
    );
  }

  return (
    <span
      className={`live-status-pill inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full font-semibold uppercase tracking-wide ${
        compact
          ? "px-1.5 py-0.5 text-[9px]"
          : "gap-1.5 px-2 py-1 text-[10px] sm:px-2.5 sm:text-[11px]"
      }`}
      title={clockAria}
      aria-label={clockAria}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-70" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.9)]" />
      </span>
      <span className="tabular-nums">{clock}</span>
    </span>
  );
}

function followInput(match: LiveScoreMatch) {
  return {
    matchSmId: match.matchSmId,
    leagueSmId: match.leagueSmId,
    homeTeamName: match.homeTeamName,
    awayTeamName: match.awayTeamName,
    kickoffAt: match.kickoffAt,
  };
}

export function MatchStatusPillCompact({
  match,
  phase,
}: {
  match: LiveScoreMatch;
  phase: "live" | "finished";
}) {
  return <MatchStatusPill match={match} phase={phase} compact />;
}

export function MatchDetailBody({
  match,
  phase,
  variant = "app",
  national,
}: {
  match: LiveScoreMatch;
  phase: "live" | "finished";
  variant?: "app" | "marketing";
  /** Set for national team games: flags instead of crests, and no portfolio tracking. */
  national?: NationalMatchExtras;
}) {
  const hidePortfolio = variant === "marketing" || national != null;
  const showPrediction = phase === "finished" && variant !== "marketing";
  const metrics = metricsFromMatch(match);

  return (
    <div className="space-y-6">
      <div className="relative">
        <div
          className={`min-w-0 space-y-1.5 text-center ${
            phase === "finished" || hidePortfolio ? "px-1" : "px-10"
          }`}
        >
          <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
            <LeagueFlag iso={match.countryIso} />
            <span className="truncate">{match.leagueName}</span>
          </p>
          <p className="truncate text-xs text-muted">
            {match.stadiumName}
            <span className="mx-1.5 text-muted-subtle">·</span>
            {match.roundLabel}
          </p>
          {national?.referee || national?.attendance ? (
            <p className="truncate text-xs text-muted">
              {[
                national.referee ? `Referee: ${national.referee}` : null,
                national.attendance ? `Attendance: ${national.attendance}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
        </div>
        {phase !== "finished" && !hidePortfolio ? (
          <div className="absolute right-0 top-0">
            <FollowMatchButton compact match={followInput(match)} allowFollow />
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-4">
        <div className="flex min-w-0 flex-col items-center gap-2.5">
          {national ? (
            <NationalTeamFlag teamName={match.homeTeamName} side="home" size="lg" />
          ) : (
            <MatchCrest name={match.homeTeamName} logoUrl={match.homeLogoUrl} size="lg" />
          )}
          <p className="w-full truncate text-center text-sm font-semibold text-foreground">
            {match.homeTeamName}
          </p>
        </div>
        <div className="flex flex-col items-center gap-2.5 px-1 sm:gap-3">
          <p className="font-mono text-3xl font-bold tabular-nums tracking-tight text-foreground">
            {match.homeScore}
            <span className="mx-1 text-muted">-</span>
            {match.awayScore}
          </p>
          <MatchStatusPill match={match} phase={phase} />
        </div>
        <div className="flex min-w-0 flex-col items-center gap-2.5">
          {national ? (
            <NationalTeamFlag teamName={match.awayTeamName} side="away" size="lg" />
          ) : (
            <MatchCrest name={match.awayTeamName} logoUrl={match.awayLogoUrl} size="lg" />
          )}
          <p className="w-full truncate text-center text-sm font-semibold text-foreground">
            {match.awayTeamName}
          </p>
        </div>
      </div>

      <MatchTimelineRail
        events={match.timeline}
        minute={match.minute}
        durationMinutes={match.durationMinutes}
        complete={phase === "finished"}
      />

      {hidePortfolio ? null : (
        <TrackedEventsPanel
          matchSmId={match.matchSmId}
          matchPhase={phase}
          liveHomeScore={match.homeScore}
          liveAwayScore={match.awayScore}
        />
      )}

      <EventDetailsList
        events={match.timeline}
        emptyLabel={phase === "finished" ? "No key moments recorded." : "No key moments yet."}
      />

      {national ? (
        <MetricRows title="Match stats" rows={national.statRows} note={national.statsNote} />
      ) : (
        <MatchMetricsStrip
          home={metrics.home}
          away={metrics.away}
          title={phase === "finished" ? "Match stats" : "Live match stats"}
          includeXg={
            phase === "finished" || metrics.home.xg != null || metrics.away.xg != null
          }
        />
      )}

      {showPrediction ? (
        <PredictedVsActualPanel
          match={match}
          marketsOnly={national != null}
          score90={national?.score90}
        />
      ) : null}
    </div>
  );
}
