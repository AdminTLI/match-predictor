"use client";

import { useEffect, useState } from "react";

type OverrideRow = {
  id: string;
  team_sm_id: number;
  player_sm_id: number | null;
  match_sm_id: number | null;
  kind: string;
  status: string | null;
  source_url: string;
  author: string;
  expires_at: string;
  created_at: string;
};

export function AvailabilityOverridePanel() {
  const [rows, setRows] = useState<OverrideRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [teamSmId, setTeamSmId] = useState("");
  const [playerSmId, setPlayerSmId] = useState("");
  const [matchSmId, setMatchSmId] = useState("");
  const [kind, setKind] = useState<"availability" | "lineup">("availability");
  const [status, setStatus] = useState("unavailable");
  const [sourceUrl, setSourceUrl] = useState("");
  const [note, setNote] = useState("");
  const [lineupJson, setLineupJson] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  async function load() {
    const res = await fetch("/api/admin/availability-overrides");
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "Failed to load overrides");
      return;
    }
    setRows(json.rows ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let parsedLineup: unknown = null;
    if (kind === "lineup") {
      try {
        parsedLineup = JSON.parse(lineupJson);
      } catch {
        setError("Lineup JSON is invalid");
        return;
      }
    }
    const res = await fetch("/api/admin/availability-overrides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teamSmId: Number(teamSmId),
        playerSmId: playerSmId ? Number(playerSmId) : null,
        matchSmId: matchSmId ? Number(matchSmId) : null,
        kind,
        status,
        sourceUrl,
        note,
        lineupJson: parsedLineup,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "Failed to save override");
      return;
    }
    setSourceUrl("");
    setNote("");
    await load();
  }

  return (
    <div className="space-y-6">
      <p className="type-body-muted max-w-3xl">
        Manual availability and lineup overrides are labelled Manually verified. They never merge invisibly with SportMonks. Default expiry is kickoff when a fixture is set.
      </p>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <input className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm" placeholder="Team SM id" value={teamSmId} onChange={(e) => setTeamSmId(e.target.value)} />
        <input className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm" placeholder="Player SM id" value={playerSmId} onChange={(e) => setPlayerSmId(e.target.value)} />
        <input className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm" placeholder="Match SM id (optional)" value={matchSmId} onChange={(e) => setMatchSmId(e.target.value)} />
        <select className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value as "availability" | "lineup")}>
          <option value="availability">Availability</option>
          <option value="lineup">Confirmed lineup</option>
        </select>
        <input className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm" placeholder="Status" value={status} onChange={(e) => setStatus(e.target.value)} />
        <input className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm sm:col-span-2" placeholder="Source URL" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} required />
        <input className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm sm:col-span-2" type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        <input className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm sm:col-span-2" placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
        {kind === "lineup" ? (
          <textarea className="rounded-xl border border-glass-border bg-background px-3 py-2 text-sm sm:col-span-2" rows={5} placeholder='{"formation":"4-3-3","players":[...]}' value={lineupJson} onChange={(e) => setLineupJson(e.target.value)} />
        ) : null}
        <button type="submit" className="rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-slate-950">
          Save manually verified override
        </button>
      </form>
      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
      <div className="table-h-scroll">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1 pr-2">Team</th>
              <th className="py-1 pr-2">Kind</th>
              <th className="py-1 pr-2">Player</th>
              <th className="py-1 pr-2">Author</th>
              <th className="py-1 pr-2">Expires</th>
              <th className="py-1 pr-2">Source</th>
              <th className="py-1">Label</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="py-1 pr-2">{row.team_sm_id}</td>
                <td className="py-1 pr-2">{row.kind}</td>
                <td className="py-1 pr-2">{row.player_sm_id ?? "-"}</td>
                <td className="py-1 pr-2">{row.author}</td>
                <td className="py-1 pr-2">{row.expires_at}</td>
                <td className="py-1 pr-2">
                  <a href={row.source_url} className="underline" target="_blank" rel="noreferrer">
                    source
                  </a>
                </td>
                <td className="py-1">Manually verified</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
