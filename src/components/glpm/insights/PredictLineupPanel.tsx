"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { ResolvedXi, ResolvedXiPlayer } from "@/lib/glpm/resolve-default-xi";
import { validateCustomXi } from "@/lib/glpm/estimated-xi";
import type { LineupBucket } from "@/lib/glpm/lineup-positions";
import type { TeamAvailability } from "@/lib/glpm/availability";
import type { CxLineupImpact, CxLineupPlayerDelta } from "@/lib/glpm-cx/lineup-impact";
import { LineupPitch } from "@/components/glpm/insights/LineupPitch";
import { LineupChanges } from "@/components/glpm/insights/SquadAbsencesPanel";

function displaySourceLabel(xi: ResolvedXi): string {
  if (xi.source === "predicted") return "Predicted XI";
  return xi.sourceLabel;
}

function xiKey(xi: ResolvedXi): string {
  return [
    xi.formation ?? "",
    xi.source,
    ...xi.players.map(
      (player) =>
        `${player.playerSmId}:${player.formationField ?? ""}:${player.bucket}`
    ),
  ].join("|");
}

function cloneXi(xi: ResolvedXi): ResolvedXi {
  return {
    ...xi,
    players: xi.players.map((player) => ({ ...player })),
  };
}

function withSlot(player: ResolvedXiPlayer, slot: ResolvedXiPlayer): ResolvedXiPlayer {
  return {
    ...player,
    bucket: slot.bucket,
    formationField: slot.formationField ?? null,
    formationPosition: slot.formationPosition ?? null,
    detailedPositionId: slot.detailedPositionId ?? null,
    roleLabel: slot.roleLabel ?? null,
  };
}

function swapIntoSlot(
  starters: ResolvedXiPlayer[],
  outgoingId: number,
  incoming: ResolvedXiPlayer
): ResolvedXiPlayer[] {
  const outgoing = starters.find((player) => player.playerSmId === outgoingId);
  if (!outgoing || outgoing.playerSmId === incoming.playerSmId) return starters;
  const incomingStarter = starters.find((player) => player.playerSmId === incoming.playerSmId);
  if (incomingStarter) {
    return starters.map((player) => {
      if (player.playerSmId === outgoing.playerSmId) return withSlot(incomingStarter, outgoing);
      if (player.playerSmId === incomingStarter.playerSmId) return withSlot(outgoing, incomingStarter);
      return player;
    });
  }
  return starters.map((player) =>
    player.playerSmId === outgoing.playerSmId ? withSlot(incoming, outgoing) : player
  );
}

function replacementName(delta: CxLineupPlayerDelta): string | null {
  const named = delta.replacementName?.trim();
  if (named) return named;
  const match = delta.note?.match(/,\s+(.+?)\s+starts$/);
  return match?.[1]?.trim() || null;
}

function sideChanges(
  deltas: CxLineupPlayerDelta[] | undefined,
  unavailableIds: Set<number>
): Array<{ outId: number | null; outName: string; inName: string | null }> {
  if (!deltas?.length) return [];
  const rows: Array<{ outId: number | null; outName: string; inName: string | null }> = [];
  for (const delta of deltas) {
    if (delta.playerSmId != null && unavailableIds.has(delta.playerSmId)) continue;
    const outName = delta.name?.trim();
    if (!outName) continue;
    rows.push({
      outId: delta.playerSmId,
      outName,
      inName: replacementName(delta),
    });
    if (rows.length === 4) break;
  }
  return rows;
}

function unavailableReplacements(
  deltas: CxLineupPlayerDelta[] | undefined,
  unavailableIds: Set<number>
): Map<number, string> {
  const replacements = new Map<number, string>();
  for (const delta of deltas ?? []) {
    if (delta.playerSmId == null || !unavailableIds.has(delta.playerSmId)) continue;
    const incoming = replacementName(delta);
    if (incoming) replacements.set(delta.playerSmId, incoming);
  }
  return replacements;
}

function sideXgMult(value: number | undefined): { down: boolean; pct: string } | null {
  if (value == null || !Number.isFinite(value)) return null;
  if (Math.abs(value - 1) < 0.005) return null;
  const pct = Math.abs((value - 1) * 100);
  const rounded = pct >= 10 ? pct.toFixed(0) : pct.toFixed(1);
  return { down: value < 1, pct: rounded };
}

function SideChanges({
  changes,
  xgMult,
  align,
}: {
  changes: Array<{ outName: string; inName: string | null }>;
  xgMult: { down: boolean; pct: string } | null;
  align: "left" | "right";
}) {
  if (!changes.length && !xgMult) return null;
  return (
    <div className={`mt-3 ${align === "right" ? "text-right" : "text-left"}`}>
      {changes.length ? (
        <>
          <p className="text-xs font-semibold text-foreground">Replacements</p>
          <ul className="mt-1.5 space-y-1">
            {changes.map((change) => (
              <li
                key={change.outName}
                className={`flex items-center gap-1 text-xs leading-snug text-foreground ${
                  align === "right" ? "justify-end" : "justify-start"
                }`}
                aria-label={
                  change.inName
                    ? `${change.outName} replaced by ${change.inName}`
                    : `${change.outName} dropped`
                }
              >
                <ArrowDown className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-hidden />
                <span>{change.outName}</span>
                {change.inName ? (
                  <>
                    <ArrowUp className="ml-1 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden />
                    <span>{change.inName}</span>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {xgMult ? (
        <p
          className={`flex items-center gap-1 text-xs leading-snug text-foreground ${
            changes.length ? "mt-1.5" : ""
          } ${align === "right" ? "justify-end" : "justify-start"}`}
          aria-label={xgMult.down ? `xG down ${xgMult.pct}%` : `xG up ${xgMult.pct}%`}
        >
          <span>xG</span>
          {xgMult.down ? (
            <ArrowDown className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-hidden />
          ) : (
            <ArrowUp className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden />
          )}
          <span>{xgMult.pct}%</span>
        </p>
      ) : null}
    </div>
  );
}

function TeamHeading({
  label,
  xi,
  align,
  edited,
}: {
  label: string;
  xi: ResolvedXi;
  align: "left" | "right";
  edited: boolean;
}) {
  return (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <p className="text-base font-semibold text-foreground">{label}</p>
      <p className="mt-0.5 text-xs leading-snug text-foreground">
        {xi.formation ?? "Formation unavailable"} - {edited ? "Edited XI" : displaySourceLabel(xi)}
      </p>
    </div>
  );
}

export function PredictLineupPanel({
  homeLabel,
  awayLabel,
  homeXi,
  awayXi,
  homeSquad,
  awaySquad,
  homeAvailability,
  awayAvailability,
  lineupImpact,
  onApplyCustom,
}: {
  homeLabel: string;
  awayLabel: string;
  homeXi: ResolvedXi;
  awayXi: ResolvedXi;
  homeSquad: ResolvedXiPlayer[];
  awaySquad: ResolvedXiPlayer[];
  homeAvailability?: TeamAvailability;
  awayAvailability?: TeamAvailability;
  lineupImpact?: CxLineupImpact | null;
  onApplyCustom: (next: {
    home: { formation: string; players: ResolvedXiPlayer[] };
    away: { formation: string; players: ResolvedXiPlayer[] };
  }) => void;
}) {
  const [homeDraft, setHomeDraft] = useState(() => cloneXi(homeXi));
  const [awayDraft, setAwayDraft] = useState(() => cloneXi(awayXi));
  const [selected, setSelected] = useState<{ side: "home" | "away"; playerSmId: number } | null>(
    null
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHomeDraft(cloneXi(homeXi));
    setAwayDraft(cloneXi(awayXi));
    setSelected(null);
    setConfirmOpen(false);
    setError(null);
  }, [homeXi, awayXi]);

  const homePool = homeSquad.length ? homeSquad : homeXi.players;
  const awayPool = awaySquad.length ? awaySquad : awayXi.players;
  const homeOut = useMemo(
    () => new Set((homeAvailability?.players ?? []).map((player) => player.playerSmId)),
    [homeAvailability]
  );
  const awayOut = useMemo(
    () => new Set((awayAvailability?.players ?? []).map((player) => player.playerSmId)),
    [awayAvailability]
  );

  const dirty = xiKey(homeDraft) !== xiKey(homeXi) || xiKey(awayDraft) !== xiKey(awayXi);
  const selectedSide = selected?.side ?? null;
  const selectedPlayer =
    selectedSide === "home"
      ? homeDraft.players.find((player) => player.playerSmId === selected?.playerSmId) ?? null
      : selectedSide === "away"
        ? awayDraft.players.find((player) => player.playerSmId === selected?.playerSmId) ?? null
        : null;

  function openSwap(side: "home" | "away", playerSmId: number) {
    setSelected((current) =>
      current?.side === side && current.playerSmId === playerSmId ? null : { side, playerSmId }
    );
  }

  function chooseReplacement(player: ResolvedXiPlayer) {
    if (!selected) return;
    const setter = selected.side === "home" ? setHomeDraft : setAwayDraft;
    setter((current) => ({
      ...current,
      sourceLabel: "Edited XI",
      players: swapIntoSlot(current.players, selected.playerSmId, player),
    }));
    setSelected(null);
    setError(null);
  }

  function requestSave() {
    if (!dirty) return;
    const homeFormation = homeDraft.formation ?? homeXi.formation ?? "";
    const awayFormation = awayDraft.formation ?? awayXi.formation ?? "";
    const homeCheck = validateCustomXi({ formation: homeFormation, players: homeDraft.players });
    const awayCheck = validateCustomXi({ formation: awayFormation, players: awayDraft.players });
    if (!homeCheck.ok) {
      setError(`${homeLabel}: ${homeCheck.reason}`);
      return;
    }
    if (!awayCheck.ok) {
      setError(`${awayLabel}: ${awayCheck.reason}`);
      return;
    }
    setError(null);
    setConfirmOpen(true);
  }

  function confirmSave() {
    const homeFormation = homeDraft.formation ?? homeXi.formation;
    const awayFormation = awayDraft.formation ?? awayXi.formation;
    if (!homeFormation || !awayFormation) return;
    setConfirmOpen(false);
    onApplyCustom({
      home: { formation: homeFormation, players: homeDraft.players },
      away: { formation: awayFormation, players: awayDraft.players },
    });
  }

  const replacementPool = (selectedSide === "home" ? homePool : awayPool).filter((player) => {
    const out = selectedSide === "home" ? homeOut : awayOut;
    return player.playerSmId !== selectedPlayer?.playerSmId && !out.has(player.playerSmId);
  });
  const showSavedImpact = Boolean(lineupImpact?.confirmed) && !dirty;
  const homeChanges = showSavedImpact ? sideChanges(lineupImpact?.homeDeltas, homeOut) : [];
  const awayChanges = showSavedImpact ? sideChanges(lineupImpact?.awayDeltas, awayOut) : [];
  const homeUnavailableSubs = showSavedImpact
    ? unavailableReplacements(lineupImpact?.homeDeltas, homeOut)
    : new Map<number, string>();
  const awayUnavailableSubs = showSavedImpact
    ? unavailableReplacements(lineupImpact?.awayDeltas, awayOut)
    : new Map<number, string>();
  const homeXgMult = showSavedImpact ? sideXgMult(lineupImpact?.homeMult) : null;
  const awayXgMult = showSavedImpact ? sideXgMult(lineupImpact?.awayMult) : null;
  const headings = (
    <div className="flex items-end justify-between gap-4">
      <TeamHeading
        label={homeLabel}
        xi={homeDraft}
        align="left"
        edited={xiKey(homeDraft) !== xiKey(homeXi)}
      />
      <TeamHeading
        label={awayLabel}
        xi={awayDraft}
        align="right"
        edited={xiKey(awayDraft) !== xiKey(awayXi)}
      />
    </div>
  );
  const saveControls = (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {dirty ? (
        <button
          type="button"
          className="text-sm text-foreground underline-offset-2 hover:underline"
          onClick={() => {
            setHomeDraft(cloneXi(homeXi));
            setAwayDraft(cloneXi(awayXi));
            setSelected(null);
            setError(null);
          }}
        >
          Reset
        </button>
      ) : null}
      <button
        type="button"
        className="rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background disabled:cursor-not-allowed disabled:opacity-40"
        disabled={!dirty}
        onClick={requestSave}
      >
        Save
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="lg:hidden">{headings}</div>
        <div className="lg:grid lg:grid-cols-[minmax(0,65%)_minmax(0,1fr)] lg:items-stretch lg:gap-5">
          <LineupPitch
            homeXi={homeDraft}
            awayXi={awayDraft}
            homeUnavailableIds={homeOut}
            awayUnavailableIds={awayOut}
            selectedHomeId={selectedSide === "home" ? selected?.playerSmId : null}
            selectedAwayId={selectedSide === "away" ? selected?.playerSmId : null}
            onSelectHome={(playerSmId) => openSwap("home", playerSmId)}
            onSelectAway={(playerSmId) => openSwap("away", playerSmId)}
          />
          <div className="mt-4 flex flex-col lg:mt-0 lg:min-h-full">
            <div className="grid grid-cols-2 gap-4">
              <div className="min-w-0 border-r border-glass-border pr-3">
                <div className="hidden lg:block">
                  <TeamHeading
                    label={homeLabel}
                    xi={homeDraft}
                    align="left"
                    edited={xiKey(homeDraft) !== xiKey(homeXi)}
                  />
                </div>
                <div className="mt-3 lg:mt-3">
                  <LineupChanges
                    availability={homeAvailability}
                    xiPlayers={homeDraft.players}
                    iconSide="left"
                    replacements={homeUnavailableSubs}
                  />
                </div>
                <SideChanges changes={homeChanges} xgMult={homeXgMult} align="left" />
              </div>
              <div className="min-w-0 pl-1">
                <div className="hidden lg:block">
                  <TeamHeading
                    label={awayLabel}
                    xi={awayDraft}
                    align="right"
                    edited={xiKey(awayDraft) !== xiKey(awayXi)}
                  />
                </div>
                <div className="mt-3">
                  <LineupChanges
                    availability={awayAvailability}
                    xiPlayers={awayDraft.players}
                    iconSide="right"
                    replacements={awayUnavailableSubs}
                  />
                </div>
                <SideChanges changes={awayChanges} xgMult={awayXgMult} align="right" />
              </div>
            </div>
            <div className="mt-4 hidden lg:mt-auto lg:block lg:pt-4">{saveControls}</div>
          </div>
        </div>
        {selectedPlayer && selectedSide ? (
          <div className="rounded-2xl border border-glass-border p-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">
                Swap {selectedPlayer.playerName}
                {selectedPlayer.roleLabel ? ` - ${selectedPlayer.roleLabel}` : ""}
              </p>
              <button
                type="button"
                className="text-sm text-foreground underline-offset-2 hover:underline"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>
            <p className="mt-1 text-xs leading-snug text-foreground">
              Choose another {selectedSide === "home" ? homeLabel : awayLabel} player for this spot.
            </p>
            <div className="mt-3 max-h-56 space-y-1 overflow-auto">
              {replacementPool.map((player) => {
                const starting =
                  (selectedSide === "home" ? homeDraft : awayDraft).players.some(
                    (starter) => starter.playerSmId === player.playerSmId
                  );
                return (
                  <button
                    key={player.playerSmId}
                    type="button"
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left text-sm text-foreground hover:bg-foreground/5"
                    onClick={() => chooseReplacement(player)}
                  >
                    <span>{player.playerName}</span>
                    <span className="text-xs text-foreground/70">
                      {starting ? "Starting" : "Bench"}
                      {player.bucket ? ` - ${player.bucket as LineupBucket}` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
      <div className="lg:hidden">{saveControls}</div>
      {error ? <p className="text-right text-sm text-foreground">{error}</p> : null}
      {confirmOpen ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-xi-title"
            className="liquid-glass-panel w-full max-w-md rounded-2xl p-5"
          >
            <p id="save-xi-title" className="text-base font-semibold text-foreground">
              Save starting XI
            </p>
            <p className="mt-2 text-sm leading-snug text-foreground">
              Saving updates the displayed XI. CX xG stays on the official or predicted XI.
            </p>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                className="rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background"
                onClick={confirmSave}
              >
                Save and regenerate
              </button>
              <button
                type="button"
                className="text-sm text-foreground underline-offset-2 hover:underline"
                onClick={() => setConfirmOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
