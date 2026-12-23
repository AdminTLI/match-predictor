"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHero } from "@/components/match-predictor/PageHero";

type IdentityPayload = {
  team: { smId: number; name: string };
  seasonId: number | null;
  seasons: Array<{ sm_id: number; name: string | null; competition_id?: number }>;
  competitions?: Array<{ sm_id: number; name: string }>;
  formations: Array<{ formation: string; matches: number }>;
  recurringXis: Array<{ count: number; names: string[] }>;
  coach: { name: string; tenure: string | null } | null;
  style: { style_labels?: string[]; possession_avg?: number | null; ppda_avg?: number | null } | null;
  vsStyle: Array<{ style: string; liftPct: number; n: number }>;
  players: Array<{
    playerSmId: number;
    name: string;
    starts: number;
    minutes: number | null;
    xg: number | null;
    xgPer90: number | null;
  }>;
  coverage: { coverage: number; finished: number; withXg: number } | null;
  showSeasonXg: boolean;
  availability: {
    statusLabel: string;
    retrievedAt: string | null;
    players: Array<{ playerSmId: number; playerName: string | null; reason: string | null; source: string; manual: boolean }>;
  };
};

export function TeamIdentityClient({ teamSmId }: { teamSmId: number }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const seasonId = searchParams.get("seasonId") ?? "";
  const competitionId = searchParams.get("competitionId") ?? "";
  const [data, setData] = useState<IdentityPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams({ teamSmId: String(teamSmId) });
    if (seasonId) qs.set("seasonId", seasonId);
    if (competitionId) qs.set("competitionId", competitionId);
    fetch(`/api/glpm/team-identity?${qs.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Unable to load team identity");
        setData(json);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load team identity"));
  }, [teamSmId, seasonId, competitionId]);

  if (error) return <p className="text-sm text-rose-600">{error}</p>;
  if (!data) return <p className="type-meta">Loading team identity...</p>;

  return (
    <div className="space-y-8">
      <PageHero eyebrow="Team Identity" title={data.team.name} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block max-w-xs space-y-1.5">
          <span className="type-meta font-semibold uppercase tracking-wide">Competition</span>
          <select
            className="w-full rounded-xl border border-glass-border bg-background px-3 py-2.5 text-sm"
            value={competitionId}
            onChange={(e) => {
              const params = new URLSearchParams(searchParams.toString());
              if (e.target.value) params.set("competitionId", e.target.value);
              else params.delete("competitionId");
              params.delete("seasonId");
              router.replace(`/teams/${teamSmId}?${params.toString()}`);
            }}
          >
            <option value="">All competitions</option>
            {(data.competitions ?? []).map((c) => (
              <option key={c.sm_id} value={c.sm_id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block max-w-xs space-y-1.5">
          <span className="type-meta font-semibold uppercase tracking-wide">Season</span>
          <select
            className="w-full rounded-xl border border-glass-border bg-background px-3 py-2.5 text-sm"
            value={seasonId || String(data.seasonId ?? "")}
            onChange={(e) => {
              const params = new URLSearchParams(searchParams.toString());
              params.set("seasonId", e.target.value);
              router.replace(`/teams/${teamSmId}?${params.toString()}`);
            }}
          >
            {data.seasons
              .filter((s) => !competitionId || String(s.competition_id) === competitionId)
              .map((s) => (
                <option key={s.sm_id} value={s.sm_id}>
                  {s.name ?? `Season ${s.sm_id}`}
                </option>
              ))}
          </select>
        </label>
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Manager</h2>
        <p className="text-sm">
          {data.coach?.name ?? "Unknown"}
          {data.coach?.tenure ? ` · ${data.coach.tenure}` : ""}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Formations</h2>
        {data.formations.length ? (
          <ul className="text-sm">
            {data.formations.map((f) => (
              <li key={f.formation}>
                {f.formation} · {f.matches} matches
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-meta">No regular-season formation history yet.</p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Recurring starting XIs</h2>
        {data.recurringXis.length ? (
          <ul className="space-y-2 text-sm">
            {data.recurringXis.map((xi) => (
              <li key={xi.names.join("|")}>
                {xi.count} times: {xi.names.join(", ")}
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-meta">No recurring XIs stored yet.</p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Style</h2>
        <p className="text-sm">
          {(data.style?.style_labels ?? []).join(", ") || "Style snapshot unavailable"}
        </p>
        {data.vsStyle.length ? (
          <ul className="text-sm">
            {data.vsStyle.slice(0, 8).map((row) => (
              <li key={row.style}>
                vs {row.style.replace(/_/g, " ")}: {row.liftPct >= 0 ? "+" : ""}
                {row.liftPct}% (n={row.n})
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Availability</h2>
        <p className="type-meta">
          {data.availability.statusLabel}
          {data.availability.retrievedAt ? ` · updated ${data.availability.retrievedAt}` : ""}
        </p>
        {data.availability.players.length ? (
          <ul className="text-sm">
            {data.availability.players.map((p) => (
              <li key={`${p.source}-${p.playerSmId}`}>
                {p.playerName ?? `Player ${p.playerSmId}`} · {p.reason ?? "unavailable"} ·{" "}
                {p.manual ? "Manually verified" : p.source}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Players</h2>
        {!data.showSeasonXg ? (
          <p className="type-meta">
            Season player xG stays hidden until coverage is checked
            {data.coverage
              ? ` (${data.coverage.withXg}/${data.coverage.finished} regular-season matches)`
              : ""}
            . Null is not zero.
          </p>
        ) : null}
        <div className="table-h-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 pr-2">Player</th>
                <th className="py-1 pr-2 text-right">Starts</th>
                <th className="py-1 pr-2 text-right">Minutes</th>
                <th className="py-1 pr-2 text-right">xG</th>
                <th className="py-1 text-right">xG/90</th>
              </tr>
            </thead>
            <tbody>
              {data.players.map((p) => (
                <tr key={p.playerSmId}>
                  <td className="py-1 pr-2">{p.name}</td>
                  <td className="py-1 pr-2 text-right">{p.starts}</td>
                  <td className="py-1 pr-2 text-right">{p.minutes == null ? "-" : p.minutes}</td>
                  <td className="py-1 pr-2 text-right">{p.xg == null ? "-" : p.xg.toFixed(2)}</td>
                  <td className="py-1 text-right">{p.xgPer90 == null ? "-" : p.xgPer90.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
