"use client";

import { useEffect, useMemo, useState } from "react";
import { usePortfolio } from "@/components/portfolio/PortfolioProvider";
import type { PortfolioBookmaker, PortfolioPosition } from "@/components/portfolio/types";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import {
  DEFAULT_STAKE_EUROS,
  NL_BOOKMAKER_PRESETS,
} from "@/lib/portfolio/bookmakers";

type SummaryResponse = {
  summary: {
    counts: { open: number; settled: number; archived: number; total: number };
    openStake: number;
    settledStake: number;
    settledPnl: number;
    hitRate: number | null;
    roi: number | null;
    byLeague: Array<{ key: string; label: string; count: number; pnl: number; hitRate: number | null }>;
    byFamily: Array<{ key: string; label: string; count: number; pnl: number; hitRate: number | null }>;
    byBookmaker: Array<{ key: string; label: string; count: number; pnl: number; hitRate: number | null }>;
  };
  positions: PortfolioPosition[];
};

function money(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  const sign = n > 0 ? "+" : "";
  return `${sign}€${n.toFixed(2)}`;
}

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  return `${(n * 100).toFixed(1)}%`;
}

function bookmakerDisplayLabel(
  key: string,
  books: PortfolioBookmaker[]
): string {
  const fromProfile = books.find((b) => b.key === key)?.label;
  if (fromProfile) return fromProfile;
  const preset = NL_BOOKMAKER_PRESETS.find((b) => b.key === key)?.label;
  if (preset) return preset;
  if (!key) return "-";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function leagueDisplayLabel(key: string, label: string): string {
  const id = Number(key);
  if (Number.isFinite(id) && GLPM_LEAGUE_META[id]?.name) {
    return GLPM_LEAGUE_META[id]!.name;
  }
  if (/^\d+$/.test(label)) {
    const fromLabel = Number(label);
    if (Number.isFinite(fromLabel) && GLPM_LEAGUE_META[fromLabel]?.name) {
      return GLPM_LEAGUE_META[fromLabel]!.name;
    }
  }
  return label;
}

function bucketDisplayLabel(
  title: string,
  row: { key: string; label: string },
  books: PortfolioBookmaker[]
): string {
  if (title === "By bookmaker") return bookmakerDisplayLabel(row.key, books);
  if (title === "By league") return leagueDisplayLabel(row.key, row.label);
  return row.label;
}

function statusLabel(pos: PortfolioPosition): string {
  if (pos.status === "open") return "Open";
  if (pos.status === "void") return "Void";
  if (pos.hit) return "Hit";
  return "Missed";
}

function statusClass(pos: PortfolioPosition): string {
  if (pos.status === "open") return "text-sky-700 dark:text-sky-300";
  if (pos.hit) return "text-emerald-700 dark:text-emerald-300";
  return "text-rose-700 dark:text-rose-300";
}

function PositionsTable({
  rows,
  bookmakers,
  onArchive,
  empty,
}: {
  rows: PortfolioPosition[];
  bookmakers: PortfolioBookmaker[];
  onArchive: (id: string) => void;
  empty: string;
}) {
  if (!rows.length) {
    return <p className="text-sm text-muted">{empty}</p>;
  }

  return (
    <div className="table-h-scroll rounded-2xl border border-glass-border">
      <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left text-sm">
        <thead className="type-meta uppercase tracking-wide">
          <tr>
            {[
              "Match",
              "Selection",
              "Book",
              "Odds",
              "Stake",
              "P&L",
              "Status",
              "Action",
            ].map((label) => (
              <th
                key={label}
                className="border-b border-glass-border bg-[var(--background)] px-3 py-2.5 font-semibold text-muted"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((pos) => (
            <tr key={pos.id} className="hover:bg-surface/40">
              <td className="border-b border-glass-border px-3 py-2.5">
                <p className="font-semibold text-foreground">
                  {pos.homeTeamName ?? "Home"} - {pos.awayTeamName ?? "Away"}
                </p>
              </td>
              <td className="border-b border-glass-border px-3 py-2.5 text-muted">
                {pos.marketLabel}
              </td>
              <td className="border-b border-glass-border px-3 py-2.5 font-medium">
                {bookmakerDisplayLabel(pos.bookmakerKey, bookmakers)}
              </td>
              <td className="border-b border-glass-border px-3 py-2.5 tabular-nums">
                {pos.bookOdds.toFixed(2)}
              </td>
              <td className="border-b border-glass-border px-3 py-2.5 tabular-nums">
                €{pos.stake.toFixed(2)}
              </td>
              <td className="border-b border-glass-border px-3 py-2.5 font-medium tabular-nums">
                {money(pos.pnl)}
              </td>
              <td
                className={`border-b border-glass-border px-3 py-2.5 font-semibold ${statusClass(pos)}`}
              >
                {statusLabel(pos)}
              </td>
              <td className="border-b border-glass-border px-3 py-2.5">
                <button
                  type="button"
                  className="rounded-full border border-glass-border px-3 py-1.5 text-xs font-semibold text-muted transition hover:bg-surface-hover hover:text-foreground"
                  onClick={() => onArchive(pos.id)}
                >
                  Archive
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PortfolioDashboardClient() {
  const {
    bookmakers,
    addCustomBookmaker,
    patchBookmaker,
    deleteCustomBookmaker,
    archivePosition,
    restorePosition,
    error,
  } = usePortfolio();

  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [customLabel, setCustomLabel] = useState("");
  const [tab, setTab] = useState<"open" | "history" | "archive" | "books">("open");

  const reload = async () => {
    try {
      const res = await fetch("/api/portfolio/summary", { credentials: "same-origin" });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || "Failed to load portfolio");
      setSummary(body);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load");
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  const open = useMemo(
    () => summary?.positions.filter((p) => p.status === "open") ?? [],
    [summary]
  );
  const history = useMemo(
    () =>
      summary?.positions.filter((p) => p.status === "settled" || p.status === "void") ??
      [],
    [summary]
  );
  const archived = useMemo(
    () => summary?.positions.filter((p) => p.status === "archived") ?? [],
    [summary]
  );

  const s = summary?.summary;

  return (
    <div className="space-y-6">
      {(error || loadError) && (
        <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error || loadError}
        </p>
      )}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Open stakes", value: money(s?.openStake ?? 0).replace("+", "") },
          { label: "Settled P&L", value: money(s?.settledPnl ?? 0) },
          { label: "Hit rate", value: pct(s?.hitRate) },
          { label: "ROI", value: pct(s?.roi) },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-glass-border bg-surface/60 p-4"
          >
            <p className="text-xs text-muted">{card.label}</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">{card.value}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["open", `Open (${open.length})`],
            ["history", `History (${history.length})`],
            ["archive", `Archive (${archived.length})`],
            ["books", "Bookmakers"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
              tab === id
                ? "bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950"
                : "border border-glass-border bg-surface/50 text-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "open" || tab === "history" ? (
        <PositionsTable
          rows={tab === "open" ? open : history}
          bookmakers={bookmakers}
          onArchive={async (id) => {
            await archivePosition(id);
            await reload();
          }}
          empty={
            tab === "open"
              ? `No open positions yet. Add events from Value - default stake is €${DEFAULT_STAKE_EUROS}.`
              : "No settled positions yet."
          }
        />
      ) : null}

      {tab === "archive" ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Archived items stay here for 30 days, then leave your view and are anonymized in our
            backend.
          </p>
          {archived.map((pos) => (
            <div
              key={pos.id}
              className="flex flex-col gap-3 rounded-2xl border border-glass-border bg-surface/50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {pos.homeTeamName ?? "Home"} - {pos.awayTeamName ?? "Away"}
                </p>
                <p className="text-xs text-muted">
                  {pos.marketLabel} · archived{" "}
                  {pos.archivedAt
                    ? new Date(pos.archivedAt).toLocaleDateString()
                    : "-"}
                </p>
              </div>
              <button
                type="button"
                className="min-h-11 rounded-full border border-glass-border px-4 text-xs font-semibold"
                onClick={async () => {
                  await restorePosition(pos.id);
                  await reload();
                }}
              >
                Restore
              </button>
            </div>
          ))}
          {!archived.length ? (
            <p className="text-sm text-muted">Archive is empty.</p>
          ) : null}
        </div>
      ) : null}

      {tab === "books" ? (
        <div className="space-y-4">
          <ul className="space-y-2">
            {bookmakers.map((b) => (
              <li
                key={b.id}
                className="flex flex-col gap-2 rounded-2xl border border-glass-border bg-surface/50 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold">{b.label}</p>
                  <p className="text-xs text-muted">
                    {b.isCustom ? "Custom" : "Preset"} · {b.isEnabled ? "Enabled" : "Disabled"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="min-h-11 rounded-full border border-glass-border px-3 text-xs font-semibold"
                    onClick={() => void patchBookmaker(b.id, { isEnabled: !b.isEnabled })}
                  >
                    {b.isEnabled ? "Disable" : "Enable"}
                  </button>
                  {b.isCustom ? (
                    <button
                      type="button"
                      className="min-h-11 rounded-full border border-rose-500/30 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300"
                      onClick={() => void deleteCustomBookmaker(b.id)}
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!customLabel.trim()) return;
              const ok = await addCustomBookmaker(customLabel.trim());
              if (ok) setCustomLabel("");
            }}
          >
            <input
              className="min-h-11 flex-1 rounded-2xl border border-glass-border bg-surface px-4 text-sm"
              placeholder="Add custom bookmaker"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              maxLength={60}
            />
            <button
              type="submit"
              className="min-h-11 rounded-2xl bg-slate-900 px-5 text-sm font-semibold text-white dark:bg-emerald-500 dark:text-slate-950"
            >
              Add +
            </button>
          </form>
        </div>
      ) : null}

      {s && tab !== "books" ? (
        <section className="grid gap-4 lg:grid-cols-3">
          {[
            { title: "By league", rows: s.byLeague },
            { title: "By market", rows: s.byFamily },
            { title: "By bookmaker", rows: s.byBookmaker },
          ].map((block) => {
            const totalCount = block.rows.reduce((sum, row) => sum + row.count, 0);
            return (
              <div
                key={block.title}
                className="overflow-hidden rounded-2xl border border-glass-border bg-[var(--background)]"
              >
                <div className="border-b border-glass-border px-4 py-3">
                  <h3 className="text-sm font-bold text-foreground">{block.title}</h3>
                </div>
                {block.rows.length ? (
                  <table className="w-full table-fixed text-left text-xs">
                    <thead>
                      <tr className="type-meta text-[10px] uppercase tracking-wide text-muted">
                        <th className="w-[40%] px-4 py-2 font-semibold">Name</th>
                        <th className="w-[12%] px-2 py-2 text-right font-semibold">N</th>
                        <th className="w-[16%] px-2 py-2 text-right font-semibold">
                          Share
                        </th>
                        <th className="w-[16%] px-2 py-2 text-right font-semibold">
                          P&amp;L
                        </th>
                        <th className="w-[16%] px-4 py-2 text-right font-semibold">
                          Hit
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.slice(0, 6).map((row) => {
                        const share = totalCount > 0 ? row.count / totalCount : null;
                        return (
                          <tr
                            key={row.key}
                            className="border-t border-glass-border/70 hover:bg-surface/40"
                          >
                            <td className="truncate px-4 py-2.5 font-medium text-foreground">
                              {bucketDisplayLabel(block.title, row, bookmakers)}
                            </td>
                            <td className="px-2 py-2.5 text-right tabular-nums text-muted">
                              {row.count}
                            </td>
                            <td className="px-2 py-2.5 text-right tabular-nums text-muted">
                              {pct(share)}
                            </td>
                            <td className="px-2 py-2.5 text-right font-medium tabular-nums text-foreground">
                              {money(row.pnl)}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-muted">
                              {pct(row.hitRate)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <p className="px-4 py-6 text-xs text-muted">No data yet.</p>
                )}
              </div>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
