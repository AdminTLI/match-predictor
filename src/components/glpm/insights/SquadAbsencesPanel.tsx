"use client";

import { useState } from "react";
import { ArrowUp, Bandage } from "lucide-react";
import type { TeamAvailability } from "@/lib/glpm/availability";
import type { ResolvedXiPlayer } from "@/lib/glpm/resolve-default-xi";

function titleCase(value: string): string {
  return value.replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

function absenceReason(player: TeamAvailability["players"][number]): string {
  const reason = player.reason?.trim();
  const category = player.category?.trim();
  if (reason && category && reason.toLowerCase() !== category.toLowerCase()) {
    return `${titleCase(category)} - ${reason}`;
  }
  if (reason) return reason;
  if (category) return titleCase(category);
  return "Unavailable for selection";
}

function uniquePlayers(players: TeamAvailability["players"]) {
  const seen = new Set<number>();
  return players.filter((player) => {
    if (seen.has(player.playerSmId)) return false;
    seen.add(player.playerSmId);
    return true;
  });
}

export function LineupChanges({
  availability,
  xiPlayers,
  iconSide = "left",
  replacements,
}: {
  availability: TeamAvailability | undefined;
  xiPlayers: ResolvedXiPlayer[];
  iconSide?: "left" | "right";
  replacements?: Map<number, string>;
}) {
  const xiIds = new Set(xiPlayers.map((player) => player.playerSmId));
  const players = availability ? uniquePlayers(availability.players) : [];
  const [openId, setOpenId] = useState<number | null>(null);
  const align = iconSide === "right" ? "text-right" : "text-left";

  return (
    <div className={align}>
      <p className="text-xs font-semibold text-foreground">Injured or suspended</p>
      {!availability ? (
        <p className="mt-1.5 text-xs leading-snug text-foreground">
          Availability was not loaded, so absences are unknown.
        </p>
      ) : !availability.published ? (
        <p className="mt-1.5 text-xs leading-snug text-foreground">
          Injury, suspension, and red-card news is not published yet. The starting XI may still change.
        </p>
      ) : !players.length ? (
        <p className="mt-1.5 text-xs leading-snug text-foreground">
          No absences from injuries, suspensions, or red cards.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {players.map((player) => {
            const inXi = xiIds.has(player.playerSmId);
            const open = openId === player.playerSmId;
            const name = player.playerName ?? `Player ${player.playerSmId}`;
            const replacement = replacements?.get(player.playerSmId) ?? null;
            const icon = (
              <button
                type="button"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-foreground/10"
                aria-expanded={open}
                aria-label={`${name} availability details`}
                onClick={() => setOpenId(open ? null : player.playerSmId)}
              >
                <Bandage className="h-3.5 w-3.5" aria-hidden />
              </button>
            );
            return (
              <li key={`${player.source}-${player.playerSmId}`}>
                <div
                  className={`flex items-center gap-1.5 ${iconSide === "right" ? "justify-end" : "justify-start"}`}
                >
                  {iconSide === "left" ? icon : null}
                  <p className="text-sm text-foreground">{name}</p>
                  {iconSide === "right" ? icon : null}
                </div>
                {replacement ? (
                  <p
                    className={`mt-0.5 flex items-center gap-1 text-xs leading-snug text-foreground ${
                      iconSide === "right" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <ArrowUp className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden />
                    <span>{replacement}</span>
                  </p>
                ) : null}
                {open ? (
                  <p className="mt-1 text-xs leading-snug text-foreground">
                    {inXi ? "Listed in the starting XI, unavailable. " : ""}
                    {absenceReason(player)}
                    {player.manual ? ". Manually verified" : ""}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
