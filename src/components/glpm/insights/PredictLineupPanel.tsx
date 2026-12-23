"use client";

import { useMemo, useState } from "react";
import type { ResolvedXi, ResolvedXiPlayer } from "@/lib/glpm/resolve-default-xi";
import { validateCustomXi } from "@/lib/glpm/estimated-xi";
import { parseFormationCounts, type LineupBucket } from "@/lib/glpm/lineup-positions";

const FORMATIONS = ["4-3-3", "4-2-3-1", "4-4-2", "3-5-2", "3-4-3", "5-3-2"];

function XiList({ xi }: { xi: ResolvedXi }) {
  if (!xi.players.length) {
    return <p className="type-meta">{xi.unavailableReason ?? "Unavailable"}</p>;
  }
  return (
    <ul className="space-y-1 text-sm">
      {xi.players.map((p) => (
        <li key={p.playerSmId} className="flex justify-between gap-2">
          <span>{p.playerName}</span>
          <span className="text-muted">{p.bucket}</span>
        </li>
      ))}
    </ul>
  );
}

export function PredictLineupPanel({
  homeLabel,
  awayLabel,
  homeXi,
  awayXi,
  homeSquad,
  awaySquad,
  onApplyCustom,
}: {
  homeLabel: string;
  awayLabel: string;
  homeXi: ResolvedXi;
  awayXi: ResolvedXi;
  homeSquad: ResolvedXiPlayer[];
  awaySquad: ResolvedXiPlayer[];
  onApplyCustom: (next: {
    home: { formation: string; players: ResolvedXiPlayer[] };
    away: { formation: string; players: ResolvedXiPlayer[] };
  }) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [homeFormation, setHomeFormation] = useState(homeXi.formation ?? "4-3-3");
  const [awayFormation, setAwayFormation] = useState(awayXi.formation ?? "4-3-3");
  const [homePick, setHomePick] = useState<number[]>(homeXi.players.map((p) => p.playerSmId));
  const [awayPick, setAwayPick] = useState<number[]>(awayXi.players.map((p) => p.playerSmId));
  const [error, setError] = useState<string | null>(null);

  const homePool = homeSquad.length ? homeSquad : homeXi.players;
  const awayPool = awaySquad.length ? awaySquad : awayXi.players;

  const selectedHome = useMemo(
    () => homePick.map((id) => homePool.find((p) => p.playerSmId === id)).filter(Boolean) as ResolvedXiPlayer[],
    [homePick, homePool]
  );
  const selectedAway = useMemo(
    () => awayPick.map((id) => awayPool.find((p) => p.playerSmId === id)).filter(Boolean) as ResolvedXiPlayer[],
    [awayPick, awayPool]
  );

  function toggle(side: "home" | "away", id: number) {
    const pick = side === "home" ? homePick : awayPick;
    const setPick = side === "home" ? setHomePick : setAwayPick;
    if (pick.includes(id)) setPick(pick.filter((x) => x !== id));
    else if (pick.length < 11) setPick([...pick, id]);
  }

  function apply() {
    const homeCheck = validateCustomXi({ formation: homeFormation, players: selectedHome });
    const awayCheck = validateCustomXi({ formation: awayFormation, players: selectedAway });
    if (!homeCheck.ok) {
      setError(`${homeLabel}: ${homeCheck.reason}`);
      return;
    }
    if (!awayCheck.ok) {
      setError(`${awayLabel}: ${awayCheck.reason}`);
      return;
    }
    setError(null);
    onApplyCustom({
      home: { formation: homeFormation, players: selectedHome },
      away: { formation: awayFormation, players: selectedAway },
    });
    setEditing(false);
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold">{homeLabel}</p>
          <p className="type-meta mb-2">
            {homeXi.sourceLabel}
            {homeXi.formation ? ` · ${homeXi.formation}` : ""}
          </p>
          <XiList xi={homeXi} />
        </div>
        <div>
          <p className="text-sm font-semibold">{awayLabel}</p>
          <p className="type-meta mb-2">
            {awayXi.sourceLabel}
            {awayXi.formation ? ` · ${awayXi.formation}` : ""}
          </p>
          <XiList xi={awayXi} />
        </div>
      </div>
      <p className="type-meta">Injury-adjusted xG is not applied in this build. The current club lineup multiplier stays as-is.</p>
      {!editing ? (
        <button
          type="button"
          className="rounded-full border border-glass-border px-4 py-2 text-sm font-semibold"
          onClick={() => setEditing(true)}
        >
          Choose a custom lineup
        </button>
      ) : (
        <div className="space-y-4 rounded-2xl border border-glass-border p-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <SideEditor
              label={homeLabel}
              formation={homeFormation}
              onFormation={setHomeFormation}
              pool={homePool}
              pick={homePick}
              onToggle={(id) => toggle("home", id)}
            />
            <SideEditor
              label={awayLabel}
              formation={awayFormation}
              onFormation={setAwayFormation}
              pool={awayPool}
              pick={awayPick}
              onToggle={(id) => toggle("away", id)}
            />
          </div>
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-slate-950"
              onClick={apply}
            >
              Use custom XI
            </button>
            <button
              type="button"
              className="rounded-full border border-glass-border px-4 py-2 text-sm"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SideEditor({
  label,
  formation,
  onFormation,
  pool,
  pick,
  onToggle,
}: {
  label: string;
  formation: string;
  onFormation: (v: string) => void;
  pool: ResolvedXiPlayer[];
  pick: number[];
  onToggle: (id: number) => void;
}) {
  const counts = parseFormationCounts(formation);
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{label}</p>
      <select
        className="mb-2 w-full rounded-xl border border-glass-border bg-background px-3 py-2 text-sm"
        value={formation}
        onChange={(e) => onFormation(e.target.value)}
      >
        {FORMATIONS.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>
      <p className="type-meta mb-2">
        Pick 11. Need 1 GK
        {counts ? ` · ${counts.DEF} DEF · ${counts.MID} MID · ${counts.FWD} FWD` : ""}. Selected {pick.length}/11.
      </p>
      <div className="max-h-56 space-y-1 overflow-auto">
        {pool.map((p) => (
          <label key={p.playerSmId} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={pick.includes(p.playerSmId)}
              onChange={() => onToggle(p.playerSmId)}
            />
            <span>
              {p.playerName} · {p.bucket as LineupBucket}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
