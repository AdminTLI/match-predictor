"use client";

import {
  placeTeamOnSharedPitch,
  placeXiOnPitch,
  shortRoleLabel,
  type PitchOrientation,
} from "@/lib/glpm/lineup-pitch";
import type { ResolvedXi } from "@/lib/glpm/resolve-default-xi";

function PitchMarkings({ orientation }: { orientation: PitchOrientation }) {
  const vertical = orientation === "vertical";
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={vertical ? "0 0 100 140" : "0 0 140 100"}
      preserveAspectRatio="none"
      aria-hidden
    >
      {vertical ? (
        <>
          <rect x="3" y="3" width="94" height="134" rx="2" fill="none" stroke="currentColor" strokeWidth="0.6" />
          <line x1="3" y1="70" x2="97" y2="70" stroke="currentColor" strokeWidth="0.5" />
          <circle cx="50" cy="70" r="12" fill="none" stroke="currentColor" strokeWidth="0.5" />
          <circle cx="50" cy="70" r="0.8" fill="currentColor" />
          <rect x="28" y="3" width="44" height="18" fill="none" stroke="currentColor" strokeWidth="0.5" />
          <rect x="38" y="3" width="24" height="8" fill="none" stroke="currentColor" strokeWidth="0.5" />
          <rect x="28" y="119" width="44" height="18" fill="none" stroke="currentColor" strokeWidth="0.5" />
          <rect x="38" y="129" width="24" height="8" fill="none" stroke="currentColor" strokeWidth="0.5" />
        </>
      ) : (
        <>
          <rect x="3" y="3" width="134" height="94" rx="2" fill="none" stroke="currentColor" strokeWidth="0.6" />
          <line x1="70" y1="3" x2="70" y2="97" stroke="currentColor" strokeWidth="0.5" />
          <circle cx="70" cy="50" r="12" fill="none" stroke="currentColor" strokeWidth="0.5" />
          <circle cx="70" cy="50" r="0.8" fill="currentColor" />
          <rect x="3" y="28" width="18" height="44" fill="none" stroke="currentColor" strokeWidth="0.5" />
          <rect x="3" y="38" width="8" height="24" fill="none" stroke="currentColor" strokeWidth="0.5" />
          <rect x="119" y="28" width="18" height="44" fill="none" stroke="currentColor" strokeWidth="0.5" />
          <rect x="129" y="38" width="8" height="24" fill="none" stroke="currentColor" strokeWidth="0.5" />
        </>
      )}
    </svg>
  );
}

function labelPlacement(
  player: { x: number; y: number },
  orientation: PitchOrientation
): "below" | "above" | "right" | "left" {
  if (orientation === "horizontal") {
    if (player.x <= 16) return "right";
    if (player.x >= 88) return "left";
    if (player.y >= 72) return "above";
    return "below";
  }
  if (player.y >= 78) return "above";
  return "below";
}

function PlayerMarker({
  player,
  tone,
  out,
  selected,
  orientation,
  onSelect,
}: {
  player: ReturnType<typeof placeTeamOnSharedPitch>[number];
  tone: string;
  out: boolean;
  selected: boolean;
  orientation: PitchOrientation;
  onSelect?: (playerSmId: number) => void;
}) {
  const placement = labelPlacement(player, orientation);
  const labelClass =
    placement === "above"
      ? "bottom-[calc(100%+0.15rem)] left-1/2 -translate-x-1/2 items-center text-center"
      : placement === "right"
        ? "left-[calc(100%+0.2rem)] top-1/2 -translate-y-1/2 items-start text-left"
        : placement === "left"
          ? "right-[calc(100%+0.2rem)] top-1/2 -translate-y-1/2 items-end text-right"
          : "left-1/2 top-[calc(100%+0.15rem)] -translate-x-1/2 items-center text-center";

  const content = (
    <>
      <span
        className="absolute left-1/2 top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[10px] font-semibold md:h-8 md:w-8 md:text-xs"
        style={{
          background: out ? "transparent" : tone,
          border: out ? `1.5px solid ${tone}` : selected ? "2px solid white" : "none",
          color: out ? tone : "var(--background)",
          boxShadow: selected
            ? "0 0 0 2px rgba(255,255,255,0.55), 0 2px 5px rgba(0,0,0,0.45)"
            : "0 2px 5px rgba(0,0,0,0.4)",
        }}
      >
        {player.jerseyNumber ?? ""}
      </span>
      <span className={`absolute flex w-[3.35rem] flex-col md:w-[4.6rem] ${labelClass}`}>
        <span
          className="max-w-full truncate text-[10px] font-medium leading-tight text-white md:text-xs"
          style={{ textShadow: "0 1px 2px rgba(0,0,0,0.7)" }}
        >
          {player.shortName}
        </span>
        <span
          className="hidden text-[8px] leading-tight text-white/80 md:block md:text-[10px]"
          style={{ textShadow: "0 1px 2px rgba(0,0,0,0.7)" }}
        >
          {shortRoleLabel(player.roleLabel)}
          {out ? " - Out" : ""}
        </span>
      </span>
    </>
  );

  const className =
    "absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 md:h-8 md:w-8";

  if (!onSelect) {
    return (
      <div
        className={className}
        style={{ left: `${player.x}%`, top: `${player.y}%` }}
        title={`${player.playerName} - ${player.roleLabel}`}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`${className} rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white/70`}
      style={{ left: `${player.x}%`, top: `${player.y}%` }}
      title={`${player.playerName} - ${player.roleLabel}`}
      aria-pressed={selected}
      onClick={() => onSelect(player.playerSmId)}
    >
      {content}
    </button>
  );
}

function PitchSurface({
  homeXi,
  awayXi,
  orientation,
  homeUnavailableIds,
  awayUnavailableIds,
  selectedHomeId,
  selectedAwayId,
  onSelectHome,
  onSelectAway,
}: {
  homeXi: ResolvedXi;
  awayXi: ResolvedXi;
  orientation: PitchOrientation;
  homeUnavailableIds?: Set<number>;
  awayUnavailableIds?: Set<number>;
  selectedHomeId?: number | null;
  selectedAwayId?: number | null;
  onSelectHome?: (playerSmId: number) => void;
  onSelectAway?: (playerSmId: number) => void;
}) {
  const home = placeTeamOnSharedPitch(homeXi.players, homeXi.formation, "home", orientation);
  const away = placeTeamOnSharedPitch(awayXi.players, awayXi.formation, "away", orientation);
  const vertical = orientation === "vertical";

  return (
    <div
      className={
        vertical
          ? "relative mx-auto aspect-[68/128] w-full max-w-[24rem] overflow-visible rounded-2xl border border-glass-border"
          : "relative mx-auto aspect-[105/68] w-full overflow-visible rounded-2xl border border-glass-border"
      }
      style={{
        background: "#0e2c26",
        color: "#9bb8b0",
      }}
    >
      <PitchMarkings orientation={orientation} />
      {home.map((player) => (
        <PlayerMarker
          key={`home-${player.playerSmId}`}
          player={player}
          tone="var(--primary)"
          out={homeUnavailableIds?.has(player.playerSmId) ?? false}
          selected={selectedHomeId === player.playerSmId}
          orientation={orientation}
          onSelect={onSelectHome}
        />
      ))}
      {away.map((player) => (
        <PlayerMarker
          key={`away-${player.playerSmId}`}
          player={player}
          tone="var(--accent)"
          out={awayUnavailableIds?.has(player.playerSmId) ?? false}
          selected={selectedAwayId === player.playerSmId}
          orientation={orientation}
          onSelect={onSelectAway}
        />
      ))}
    </div>
  );
}

function SinglePitchSurface({
  xi,
  orientation,
  unavailableIds,
}: {
  xi: ResolvedXi;
  orientation: PitchOrientation;
  unavailableIds?: Set<number>;
}) {
  const placed = placeXiOnPitch(xi.players, xi.formation, "home", orientation);
  const vertical = orientation === "vertical";

  return (
    <div
      className={
        vertical
          ? "relative mx-auto aspect-[68/128] w-full max-w-[24rem] overflow-visible rounded-2xl border border-glass-border"
          : "relative mx-auto aspect-[105/68] w-full overflow-visible rounded-2xl border border-glass-border"
      }
      style={{
        background: "#0e2c26",
        color: "#9bb8b0",
      }}
    >
      <PitchMarkings orientation={orientation} />
      {placed.map((player) => (
        <PlayerMarker
          key={player.playerSmId}
          player={player}
          tone="var(--primary)"
          out={unavailableIds?.has(player.playerSmId) ?? false}
          selected={false}
          orientation={orientation}
        />
      ))}
    </div>
  );
}

export function SingleTeamPitch({
  xi,
  unavailableIds,
}: {
  xi: ResolvedXi;
  unavailableIds?: Set<number>;
}) {
  if (!xi.players.length) {
    return (
      <p className="text-sm text-foreground">
        {xi.unavailableReason ?? "Starting XI unavailable"}
      </p>
    );
  }

  return (
    <>
      <div className="md:hidden">
        <SinglePitchSurface xi={xi} orientation="vertical" unavailableIds={unavailableIds} />
      </div>
      <div className="hidden md:block">
        <SinglePitchSurface xi={xi} orientation="horizontal" unavailableIds={unavailableIds} />
      </div>
    </>
  );
}

export function LineupPitch({
  homeXi,
  awayXi,
  homeUnavailableIds,
  awayUnavailableIds,
  selectedHomeId,
  selectedAwayId,
  onSelectHome,
  onSelectAway,
}: {
  homeXi: ResolvedXi;
  awayXi: ResolvedXi;
  homeUnavailableIds?: Set<number>;
  awayUnavailableIds?: Set<number>;
  selectedHomeId?: number | null;
  selectedAwayId?: number | null;
  onSelectHome?: (playerSmId: number) => void;
  onSelectAway?: (playerSmId: number) => void;
}) {
  if (!homeXi.players.length && !awayXi.players.length) {
    return (
      <p className="text-sm text-foreground">
        {homeXi.unavailableReason ?? awayXi.unavailableReason ?? "Unavailable"}
      </p>
    );
  }

  return (
    <>
      <div className="md:hidden">
        <PitchSurface
          homeXi={homeXi}
          awayXi={awayXi}
          orientation="vertical"
          homeUnavailableIds={homeUnavailableIds}
          awayUnavailableIds={awayUnavailableIds}
          selectedHomeId={selectedHomeId}
          selectedAwayId={selectedAwayId}
          onSelectHome={onSelectHome}
          onSelectAway={onSelectAway}
        />
      </div>
      <div className="hidden md:block">
        <PitchSurface
          homeXi={homeXi}
          awayXi={awayXi}
          orientation="horizontal"
          homeUnavailableIds={homeUnavailableIds}
          awayUnavailableIds={awayUnavailableIds}
          selectedHomeId={selectedHomeId}
          selectedAwayId={selectedAwayId}
          onSelectHome={onSelectHome}
          onSelectAway={onSelectAway}
        />
      </div>
    </>
  );
}
