"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { WeatherForecastIcon } from "@/components/prediction-charts/WeatherForecastIcon";
import type { GlpmHubUpcomingMatch, GlpmHubWeather } from "@/lib/glpm/hub-types";
import { buildGlpmCompareHref, fairOddsFromProb } from "@/lib/glpm/hub-prediction-map";
import { FollowMatchButton } from "@/components/portfolio/FollowMatchButton";
import { MatchEventBadge } from "@/components/portfolio/EventChips";
import { NationalTeamFlag } from "@/components/world-cup/NationalTeamFlag";
import { resolveTeamLogo } from "@/lib/data/team-logos";
import { formatKickoffCardLocal } from "@/lib/utils/kickoff-display";

function pctLabel(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

function pctShort(n: number): string {
  return `${Math.round(n * 100)}%`;
}

function teamInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => /[A-Za-zÀ-ÿ]/.test(part));
  if (parts.length >= 2) {
    const a = parts[0]!.match(/[A-Za-zÀ-ÿ]/)?.[0] ?? "";
    const b = parts[1]!.match(/[A-Za-zÀ-ÿ]/)?.[0] ?? "";
    return `${a}${b}`.toUpperCase() || "?";
  }
  const letters = name.replace(/[^A-Za-zÀ-ÿ]/g, "");
  return letters.slice(0, 2).toUpperCase() || "?";
}

function BriefCrest({
  teamSmId,
  name,
  accent,
}: {
  teamSmId: number;
  name: string;
  accent: "home" | "away";
}) {
  const logoSrc = resolveTeamLogo({ id: teamSmId, name });
  const [failed, setFailed] = useState(false);
  const initials = teamInitials(name);
  const fallbackBg =
    accent === "home"
      ? "from-cyan-600 to-teal-700"
      : "from-violet-600 to-fuchsia-800";

  if (!logoSrc || failed) {
    return (
      <div
        className={`glpm-brief-crest glpm-brief-crest-fallback bg-gradient-to-br ${fallbackBg}`}
        aria-hidden
      >
        {initials}
      </div>
    );
  }

  return (
    <div className="glpm-brief-crest" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- local /team-logos files */}
      <img
        src={logoSrc}
        alt=""
        width={48}
        height={48}
        className="glpm-brief-crest-img"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function WeatherMeta({ weather }: { weather: GlpmHubWeather }) {
  const place =
    weather.cityName || weather.venueName
      ? ` · ${weather.cityName ?? weather.venueName}`
      : "";

  if (weather.status === "tbc") {
    return (
      <span
        className="glpm-brief-weather glpm-brief-weather-tbc"
        title={`Home venue kickoff weather${place} - forecast available closer to match day`}
      >
        <span className="glpm-brief-weather-tbc-label" aria-hidden>
          Wx
        </span>
        <span className="glpm-brief-weather-temp tabular-nums">TBC</span>
        <span className="glpm-brief-weather-condition">forecast TBC</span>
      </span>
    );
  }

  return (
    <span
      className="glpm-brief-weather"
      title={`Home venue forecast via ${weather.source}${place}`}
    >
      <WeatherForecastIcon
        weatherCode={weather.weatherCode}
        condition={weather.condition ?? undefined}
      />
      <span className="glpm-brief-weather-temp tabular-nums">
        {weather.tempC != null ? `${weather.tempC}°C` : "TBC"}
      </span>
      <span className="glpm-brief-weather-condition">
        {weather.condition ?? "TBC"}
      </span>
    </span>
  );
}

function MatchWeatherMeta({ weather }: { weather: GlpmHubWeather | null }) {
  if (weather) return <WeatherMeta weather={weather} />;
  return (
    <WeatherMeta
      weather={{
        status: "tbc",
        condition: "TBC",
        tempC: null,
        source: "pending",
      }}
    />
  );
}

/** Set for national-team games, which have no SportMonks match id or club crests. */
export type NationalCardOptions = {
  /** Shown where club games show the gameweek, e.g. "Quarter-final, first leg". */
  badge: string;
  compareHref: string | null;
  /** Replaces the viewer-local kickoff, used until the browser timezone is known. */
  kickoffLabel?: string | null;
};

export function GlpmUpcomingFlipCard({
  match,
  seasonId,
  competitionId,
  dayTone = 0,
  variant = "app",
  national,
}: {
  match: GlpmHubUpcomingMatch;
  seasonId?: number | null;
  competitionId?: number | null;
  /** 0 = first match day (primary), 1 = second (accent) - used for rail day accents. */
  dayTone?: 0 | 1;
  /** Marketing home: front face only, unlock CTA to signup. */
  variant?: "app" | "marketing";
  national?: NationalCardOptions;
}) {
  const [flipped, setFlipped] = useState(false);
  const isMarketing = variant === "marketing";
  const p = match.prediction;
  const kickoff = formatKickoffCardLocal(match.kickoffAt, match.date);
  const timeDisplay = national?.kickoffLabel ?? kickoff.timeLabel ?? kickoff.fullLabel;
  const kickoffTitle = national?.kickoffLabel ?? kickoff.fullLabel;
  const compareHref = national
    ? national.compareHref
    : buildGlpmCompareHref(match, seasonId, competitionId);

  const renderCrest = (side: "home" | "away", size: "default" | "card-sm" = "default") => {
    const name = side === "home" ? match.homeName : match.awayName;
    if (national) {
      return (
        <div className="glpm-brief-crest" aria-hidden>
          <NationalTeamFlag teamName={name} side={side} size={size} />
        </div>
      );
    }
    return (
      <BriefCrest
        teamSmId={side === "home" ? match.homeTeamSmId : match.awayTeamSmId}
        name={name}
        accent={side}
      />
    );
  };

  const followButton = isMarketing || national ? null : (
    <div
      className="glpm-brief-follow"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <FollowMatchButton
        compact
        match={{
          matchSmId: match.matchSmId,
          homeTeamName: match.homeName,
          awayTeamName: match.awayName,
          kickoffAt: match.kickoffAt,
        }}
      />
    </div>
  );

  const crestDuel = (
    <div className="glpm-brief-duel">
      <div className="glpm-brief-side">
        {renderCrest("home")}
        <p className="glpm-brief-team text-primary" title={match.homeName}>
          <span className="glpm-brief-team-text">{match.homeName}</span>
        </p>
      </div>

      <div className="glpm-brief-center">
        <span className="glpm-brief-vs">VS</span>
      </div>

      <div className="glpm-brief-side">
        {renderCrest("away")}
        <p className="glpm-brief-team text-accent" title={match.awayName}>
          <span className="glpm-brief-team-text">{match.awayName}</span>
        </p>
      </div>
    </div>
  );

  return (
    <div className={`glpm-flip-scene glpm-day-tone-${dayTone}`}>
      <div className={`glpm-flip-inner ${!isMarketing && flipped ? "is-flipped" : ""}`}>
        <div
          className={`glpm-flip-face glpm-flip-front liquid-glass-panel relative text-left ${
            isMarketing ? "" : "cursor-pointer"
          }`}
          onClick={isMarketing ? undefined : () => setFlipped(true)}
          onKeyDown={
            isMarketing
              ? undefined
              : (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setFlipped(true);
                  }
                }
          }
          role={isMarketing ? undefined : "button"}
          tabIndex={isMarketing ? undefined : 0}
          aria-label={
            isMarketing
              ? undefined
              : `Flip for markets: ${match.homeName} vs ${match.awayName}`
          }
        >
          <header className="glpm-brief-meta">
            <div className="glpm-brief-meta-chips">
              {national ? (
                <span className="glpm-card-badge">{national.badge}</span>
              ) : match.gameweek != null ? (
                <span className="glpm-card-badge">GW {match.gameweek}</span>
              ) : (
                <span className="glpm-card-badge">Upcoming</span>
              )}
              {isMarketing || national ? null : (
                <MatchEventBadge matchSmId={match.matchSmId} matchPhase="pre" />
              )}
            </div>
            <div className="glpm-brief-meta-trailing">
              <p className="glpm-brief-kickoff tabular-nums" title={kickoffTitle}>
                {timeDisplay}
              </p>
              {followButton}
            </div>
          </header>

          <div className="glpm-brief-body">
            {crestDuel}

            {p ? (
              <>
                <div className="glpm-brief-shape">
                  <div className="glpm-brief-xg">
                    <span className="glpm-brief-xg-label">Pred xG</span>
                    <span className="glpm-brief-xg-value tabular-nums">
                      <span className="text-primary">{p.homeXg.toFixed(2)}</span>
                      <span className="glpm-brief-xg-sep"> - </span>
                      <span className="text-accent">{p.awayXg.toFixed(2)}</span>
                    </span>
                  </div>
                  <div className="glpm-card-prob-bar" aria-hidden>
                    <div
                      style={{ width: `${p.homeWin * 100}%` }}
                      className="bg-primary"
                    />
                    <div
                      style={{ width: `${p.draw * 100}%` }}
                      className="bg-slate-400/80 dark:bg-slate-500"
                    />
                    <div
                      style={{ width: `${p.awayWin * 100}%` }}
                      className="bg-accent"
                    />
                  </div>
                  <div className="glpm-brief-1x2-labels" aria-hidden>
                    <span className="text-primary">{pctShort(p.homeWin)}</span>
                    <span className="text-muted">{pctShort(p.draw)}</span>
                    <span className="text-accent">{pctShort(p.awayWin)}</span>
                  </div>
                </div>

                <div className="glpm-brief-markets">
                  <div className="glpm-brief-fair-row">
                    <div className="glpm-brief-fair-cell">
                      <span className="glpm-stat-label">Fair 1</span>
                      <span className="glpm-stat-value tabular-nums text-primary">
                        {fairOddsFromProb(p.homeWin)?.toFixed(2) ?? "-"}
                      </span>
                    </div>
                    <div className="glpm-brief-fair-cell">
                      <span className="glpm-stat-label">Fair X</span>
                      <span className="glpm-stat-value tabular-nums">
                        {fairOddsFromProb(p.draw)?.toFixed(2) ?? "-"}
                      </span>
                    </div>
                    <div className="glpm-brief-fair-cell">
                      <span className="glpm-stat-label">Fair 2</span>
                      <span className="glpm-stat-value tabular-nums text-accent">
                        {fairOddsFromProb(p.awayWin)?.toFixed(2) ?? "-"}
                      </span>
                    </div>
                  </div>
                  <div className="glpm-brief-goal-chips">
                    <div className="glpm-brief-chip">
                      <span className="glpm-stat-label">O2.5</span>
                      <span className="glpm-stat-value tabular-nums">
                        {pctShort(p.over25)}
                      </span>
                    </div>
                    <div className="glpm-brief-chip">
                      <span className="glpm-stat-label">BTTS</span>
                      <span className="glpm-stat-value tabular-nums">
                        {pctShort(p.bttsYes)}
                      </span>
                    </div>
                    <div className="glpm-brief-chip glpm-brief-chip-highlight">
                      <span className="glpm-stat-label">Σ xG</span>
                      <span className="glpm-stat-value tabular-nums">
                        {(p.homeXg + p.awayXg).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <p className="glpm-card-empty">
                {national
                  ? "No prediction for this game yet."
                  : isMarketing
                  ? "Ratings not trained for this pair yet."
                  : "Ratings not trained for this pair yet. Open compare once vectors are available."}
              </p>
            )}

            <div className="glpm-brief-context">
              {match.venue ? (
                <p className="glpm-brief-venue" title={match.venue}>
                  {match.venue}
                </p>
              ) : (
                <span className="glpm-brief-venue glpm-brief-venue-empty" />
              )}
              <MatchWeatherMeta weather={match.weather} />
            </div>
          </div>

          {isMarketing ? (
            <Link
              href="/beta"
              className="glpm-card-flip-btn"
              onClick={(e) => e.stopPropagation()}
            >
              <Lock aria-hidden />
              Unlock All Markets
            </Link>
          ) : (
            <span className="glpm-card-flip-btn" aria-hidden>
              Markets →
            </span>
          )}
        </div>

        {isMarketing ? null : (
        <div
          className="glpm-flip-face glpm-flip-back liquid-glass-panel relative"
          onClick={(e) => e.stopPropagation()}
        >
          <header className="glpm-brief-back-header">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                  Markets
                </p>
                {followButton}
              </div>
              <div className="glpm-brief-back-teams">
                {renderCrest("home", "card-sm")}
                <p className="glpm-brief-back-names">
                  <span className="inline-flex min-w-0 items-center gap-1 text-primary">
                    <span className="truncate" title={match.homeName}>
                      {match.homeName}
                    </span>
                  </span>
                  <span className="text-muted">vs</span>
                  <span className="inline-flex min-w-0 items-center gap-1 text-accent">
                    <span className="truncate" title={match.awayName}>
                      {match.awayName}
                    </span>
                  </span>
                </p>
                {renderCrest("away", "card-sm")}
              </div>
            </div>
          </header>

          {national && !match.weather ? null : (
            <div className="glpm-brief-context glpm-brief-context-back">
              <MatchWeatherMeta weather={match.weather} />
            </div>
          )}

          {p ? (
            <div className="glpm-card-back-metrics">
              <div className="glpm-brief-fair-row glpm-brief-fair-row-back">
                <div className="glpm-brief-fair-cell">
                  <span className="glpm-stat-label">Fair 1</span>
                  <span className="glpm-stat-value tabular-nums text-primary">
                    {fairOddsFromProb(p.homeWin)?.toFixed(2) ?? "-"}
                  </span>
                </div>
                <div className="glpm-brief-fair-cell">
                  <span className="glpm-stat-label">Fair X</span>
                  <span className="glpm-stat-value tabular-nums">
                    {fairOddsFromProb(p.draw)?.toFixed(2) ?? "-"}
                  </span>
                </div>
                <div className="glpm-brief-fair-cell">
                  <span className="glpm-stat-label">Fair 2</span>
                  <span className="glpm-stat-value tabular-nums text-accent">
                    {fairOddsFromProb(p.awayWin)?.toFixed(2) ?? "-"}
                  </span>
                </div>
              </div>

              <div className="glpm-stat-cell">
                <span className="glpm-stat-label">Home xG</span>
                <span className="glpm-stat-value text-primary">
                  {p.homeXg.toFixed(2)}
                </span>
              </div>
              <div className="glpm-stat-cell">
                <span className="glpm-stat-label">Away xG</span>
                <span className="glpm-stat-value text-accent">
                  {p.awayXg.toFixed(2)}
                </span>
              </div>
              <div className="glpm-stat-cell">
                <span className="glpm-stat-label">O/U 2.5 over</span>
                <span className="glpm-stat-value">{pctLabel(p.over25)}</span>
              </div>
              <div className="glpm-stat-cell">
                <span className="glpm-stat-label">BTTS yes</span>
                <span className="glpm-stat-value">{pctLabel(p.bttsYes)}</span>
              </div>
              <div className="glpm-stat-cell glpm-stat-cell-highlight glpm-stat-cell-span">
                <span className="glpm-stat-label">1X2</span>
                <span className="glpm-stat-value text-[0.72rem]">
                  {pctLabel(p.homeWin)} / {pctLabel(p.draw)} /{" "}
                  {pctLabel(p.awayWin)}
                </span>
              </div>
              {national ? null : (
                <MatchEventBadge
                  matchSmId={match.matchSmId}
                  matchPhase="pre"
                  className="glpm-stat-cell-span justify-self-center"
                />
              )}
            </div>
          ) : (
            <>
              <p className="glpm-card-empty">
                {national
                  ? "No prediction for this game yet."
                  : "Prediction unavailable until both sides have rating vectors."}
              </p>
              {national ? null : (
                <MatchEventBadge matchSmId={match.matchSmId} matchPhase="pre" />
              )}
            </>
          )}

          <div className="mt-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setFlipped(false)}
              className="text-xs font-semibold text-muted hover:underline"
            >
              Flip back
            </button>
            {compareHref ? (
              <Link
                href={compareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-slate-950 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-slate-950"
              >
                Open compare
              </Link>
            ) : null}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}

export function GlpmUpcomingFixturesSection({
  matches,
  seasonId,
  competitionId,
}: {
  matches: GlpmHubUpcomingMatch[];
  seasonId?: number | null;
  competitionId?: number | null;
}) {
  if (!matches.length) {
    return (
      <p className="text-sm text-muted">
        No upcoming fixtures with open scores for this season.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {matches.map((m) => (
        <GlpmUpcomingFlipCard
          key={m.matchSmId}
          match={m}
          seasonId={seasonId}
          competitionId={competitionId}
        />
      ))}
    </div>
  );
}
