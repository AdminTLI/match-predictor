"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { PortfolioInsightsPanel } from "@/components/portfolio/PortfolioInsightsPanel";
import { usePortfolio } from "@/components/portfolio/PortfolioProvider";
import { UserPerformancePanel } from "@/components/portfolio/UserPerformancePanel";
import type { PortfolioBookmaker, PortfolioPosition } from "@/components/portfolio/types";
import type { PortfolioPerformance } from "@/lib/portfolio/performance";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import {
  DEFAULT_STAKE_EUROS,
  NL_BOOKMAKER_PRESETS,
} from "@/lib/portfolio/bookmakers";

export type PortfolioInitialData = {
  summary: SummaryResponse;
  performance: PortfolioPerformance;
};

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

type PositionPatch = Partial<
  Pick<PortfolioPosition, "bookOdds" | "stake" | "bookmakerKey">
>;

type DraftEdit = {
  bookmakerKey: string;
  bookOdds: string;
  stake: string;
};

const editInputClass =
  "min-h-10 w-full min-w-[4.5rem] rounded-xl border border-glass-border bg-surface px-2.5 text-sm font-semibold tabular-nums text-foreground";

const actionPillClass =
  "inline-flex h-9 items-center justify-center rounded-full border border-glass-border text-xs font-semibold text-muted transition hover:bg-surface-hover hover:text-foreground";

function PositionsTable({
  rows,
  bookmakers,
  onArchive,
  onUpdate,
  empty,
}: {
  rows: PortfolioPosition[];
  bookmakers: PortfolioBookmaker[];
  onArchive: (id: string) => void;
  onUpdate: (id: string, patch: PositionPatch) => Promise<boolean>;
  empty: string;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftEdit | null>(null);
  const [saving, setSaving] = useState(false);

  if (!rows.length) {
    return <p className="text-sm text-muted">{empty}</p>;
  }

  const bookOptions = bookmakers.length
    ? bookmakers
    : NL_BOOKMAKER_PRESETS.map((b) => ({
        id: b.key,
        key: b.key,
        label: b.label,
        isCustom: false,
        isEnabled: true,
        sortOrder: 0,
      }));

  const startEdit = (pos: PortfolioPosition) => {
    setEditingId(pos.id);
    setDraft({
      bookmakerKey: pos.bookmakerKey,
      bookOdds: String(pos.bookOdds),
      stake: String(pos.stake),
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
    setSaving(false);
  };

  const saveEdit = async (pos: PortfolioPosition) => {
    if (!draft || saving) return;
    const odds = Number(draft.bookOdds);
    const stake = Number(draft.stake);
    if (!Number.isFinite(odds) || odds <= 1) return;
    if (!Number.isFinite(stake) || stake <= 0) return;

    const patch: PositionPatch = {};
    if (draft.bookmakerKey !== pos.bookmakerKey) patch.bookmakerKey = draft.bookmakerKey;
    if (odds !== pos.bookOdds) patch.bookOdds = odds;
    if (stake !== pos.stake) patch.stake = stake;

    if (!Object.keys(patch).length) {
      cancelEdit();
      return;
    }

    setSaving(true);
    try {
      const ok = await onUpdate(pos.id, patch);
      if (ok) cancelEdit();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="table-h-scroll rounded-2xl border border-glass-border">
      <table className="w-full min-w-[780px] border-separate border-spacing-0 text-left text-sm">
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
          {rows.map((pos) => {
            const editing = editingId === pos.id && draft != null;
            const bookKeys = new Set(bookOptions.map((b) => b.key));
            const activeBookKey = editing ? draft.bookmakerKey : pos.bookmakerKey;
            const missingBook =
              activeBookKey && !bookKeys.has(activeBookKey) ? activeBookKey : null;

            return (
              <tr key={pos.id} className="hover:bg-surface/40">
                <td className="border-b border-glass-border px-3 py-2.5">
                  <p className="font-semibold text-foreground">
                    {pos.homeTeamName ?? "Home"} - {pos.awayTeamName ?? "Away"}
                  </p>
                </td>
                <td className="border-b border-glass-border px-3 py-2.5 text-muted">
                  {pos.marketLabel}
                </td>
                <td className="border-b border-glass-border px-3 py-2.5">
                  {editing ? (
                    <select
                      className={`${editInputClass} min-w-[7rem]`}
                      aria-label="Bookmaker"
                      value={draft.bookmakerKey}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev ? { ...prev, bookmakerKey: e.target.value } : prev
                        )
                      }
                    >
                      {missingBook ? (
                        <option value={missingBook}>
                          {bookmakerDisplayLabel(missingBook, bookmakers)}
                        </option>
                      ) : null}
                      {bookOptions.map((b) => (
                        <option key={b.key} value={b.key}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-medium">
                      {bookmakerDisplayLabel(pos.bookmakerKey, bookmakers)}
                    </span>
                  )}
                </td>
                <td className="border-b border-glass-border px-3 py-2.5">
                  {editing ? (
                    <input
                      inputMode="decimal"
                      className={editInputClass}
                      aria-label="Odds"
                      value={draft.bookOdds}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev ? { ...prev, bookOdds: e.target.value } : prev
                        )
                      }
                    />
                  ) : (
                    <span className="tabular-nums">{pos.bookOdds.toFixed(2)}</span>
                  )}
                </td>
                <td className="border-b border-glass-border px-3 py-2.5">
                  {editing ? (
                    <input
                      inputMode="decimal"
                      className={editInputClass}
                      aria-label="Stake"
                      value={draft.stake}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev ? { ...prev, stake: e.target.value } : prev
                        )
                      }
                    />
                  ) : (
                    <span className="tabular-nums">€{pos.stake.toFixed(2)}</span>
                  )}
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
                  <div className="flex items-center gap-1.5">
                    {editing ? (
                      <>
                        <button
                          type="button"
                          className={`${actionPillClass} w-9`}
                          aria-label="Save changes"
                          disabled={saving}
                          onClick={() => void saveEdit(pos)}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className={`${actionPillClass} w-9`}
                          aria-label="Cancel editing"
                          disabled={saving}
                          onClick={cancelEdit}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`${actionPillClass} px-3`}
                          onClick={() => onArchive(pos.id)}
                        >
                          Archive
                        </button>
                        <button
                          type="button"
                          className={`${actionPillClass} w-9`}
                          aria-label="Edit position"
                          onClick={() => startEdit(pos)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PortfolioDashboardClient({
  initial = null,
}: {
  /** Server-loaded data; without it the dashboard fetches on mount. */
  initial?: PortfolioInitialData | null;
}) {
  const {
    bookmakers,
    addCustomBookmaker,
    patchBookmaker,
    deleteCustomBookmaker,
    updatePosition,
    archivePosition,
    restorePosition,
    error,
  } = usePortfolio();

  const [summary, setSummary] = useState<SummaryResponse | null>(
    initial?.summary ?? null
  );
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

  const hasInitial = initial != null;
  useEffect(() => {
    if (!hasInitial) void reload();
  }, [hasInitial]);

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

      <UserPerformancePanel initialData={initial?.performance} />

      {s || !loadError ? (
        <PortfolioInsightsPanel
          positions={[...open, ...history]}
          summary={s ?? null}
        />
      ) : null}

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
          key={tab}
          rows={tab === "open" ? open : history}
          bookmakers={bookmakers}
          onArchive={async (id) => {
            await archivePosition(id);
            await reload();
          }}
          onUpdate={async (id, patch) => {
            const updated = await updatePosition(id, patch);
            if (!updated) return false;
            await reload();
            return true;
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
