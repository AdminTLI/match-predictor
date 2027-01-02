"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { UnlockOverlay } from "@/components/billing/UpgradePrompt";
import type { EntitlementFeatures } from "@/lib/billing/types";
import {
  ValueOpportunityFilters,
} from "@/components/value-opportunities/ValueOpportunityFilters";
import {
  ActionCell,
  ConfidenceCell,
  StakeCell,
} from "@/components/value-opportunities/ValueOpportunityCells";
import {
  oddsReturnDotClass,
  oddsReturnTone,
} from "@/components/value-opportunities/oddsReturnTone";
import { AddToSlipButton } from "@/components/portfolio/AddToSlipButton";
import { usePortfolioOptional } from "@/components/portfolio/PortfolioProvider";
import { valueRowIdToMarketKey } from "@/lib/value-opportunities/confidence-layer";
import {
  ValueBoardSearch,
  rowMatchesSearchToken,
  type BoardSearchToken,
} from "@/components/value-opportunities/ValueBoardSearch";
import {
  DEFAULT_VALUE_FILTERS,
  parseBankrollEuros,
  rowMatchesFilters,
  type ValueOpportunityFiltersState,
} from "@/lib/value-opportunities/row-filters";
import { computeFilterAwareOddsDelta } from "@/lib/value-opportunities/odds-move";
import type { ValueBoardPayload, ValueBoardRow } from "@/lib/value-opportunities/board-load";
import { SM_LEAGUE } from "@/lib/sportmonks/constants";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import {
  formatConfidenceTier,
  type ConfidenceTier,
} from "@/lib/value-opportunities/confidence-layer";
import {
  formatValueAction,
  type ValueAction,
} from "@/lib/value-opportunities/value-action";
import { buildGlpmCompareHref } from "@/lib/glpm/hub-prediction-map";
import {
  VALUE_BOARD_DESC_DEFAULT_SORT,
  ValueBoardMobileList,
  type ValueBoardSortDir,
  type ValueBoardSortKey,
} from "@/components/value-opportunities/ValueBoardMobileList";

const LEAGUE_CHIPS: Array<{ id: number | null; label: string }> = [
  { id: null, label: "All" },
  { id: SM_LEAGUE.PREMIER_LEAGUE, label: "EPL" },
  { id: SM_LEAGUE.EREDIVISIE, label: "Eredivisie" },
  { id: SM_LEAGUE.SERIE_A, label: "Serie A" },
  { id: SM_LEAGUE.BUNDESLIGA, label: "Bundesliga" },
  { id: SM_LEAGUE.CHAMPIONSHIP, label: "Championship" },
  { id: SM_LEAGUE.LA_LIGA, label: "La Liga" },
  { id: SM_LEAGUE.EERSTE_DIVISIE, label: "Eerste" },
  { id: SM_LEAGUE.EKSTRAKLASA, label: "Ekstra" },
];

type SortKey = ValueBoardSortKey;
type SortDir = ValueBoardSortDir;

const CONF_RANK: Record<ConfidenceTier, number> = {
  none: 0,
  weak: 1,
  moderate: 2,
  strong: 3,
};

const ACTION_RANK: Record<ValueAction, number> = {
  pass: 0,
  watch: 1,
  bet: 2,
};

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  return `${(n * 100).toFixed(1)}%`;
}

function edge(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

function odds(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "-";
  return n.toFixed(2);
}

function kickoffLabel(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function sortValue(row: ValueBoardRow, key: SortKey): number | string | null {
  switch (key) {
    case "kickoff":
      return row.kickoffAt ? new Date(row.kickoffAt).getTime() : null;
    case "match":
      return `${row.homeTeam} vs ${row.awayTeam}`.toLowerCase();
    case "market":
      return row.market.toLowerCase();
    case "modelProb":
      return row.modelProb;
    case "fairOdds":
      return row.fairOdds;
    case "bookOdds":
      return row.bookOdds;
    case "marketProb":
      return row.marketProb;
    case "oddsDelta":
      return row.oddsDelta;
    case "modelEdge":
      return row.modelEdgePct;
    case "histEdge":
      return row.histEdgePct;
    case "ovr":
      return row.ovrScore;
    case "reliability":
      return row.reliabilityScore;
    case "confidence":
      return CONF_RANK[row.confidence?.tier ?? "none"];
    case "stake":
      return row.kelly?.fraction ?? null;
    case "action":
      return ACTION_RANK[row.action?.action ?? "pass"];
  }
}

function compareRows(a: ValueBoardRow, b: ValueBoardRow, key: SortKey, dir: SortDir): number {
  const av = sortValue(a, key);
  const bv = sortValue(b, key);
  const aMissing = av == null || av === "";
  const bMissing = bv == null || bv === "";
  if (aMissing && bMissing) return 0;
  // Missing values sink to the bottom in both directions.
  if (aMissing) return 1;
  if (bMissing) return -1;

  let cmp = 0;
  if (typeof av === "string" && typeof bv === "string") {
    cmp = av.localeCompare(bv);
  } else {
    cmp = Number(av) - Number(bv);
  }
  if (cmp !== 0) return dir === "asc" ? cmp : -cmp;

  // Stable-ish tiebreakers so re-sorts feel consistent.
  const kickA = a.kickoffAt ? new Date(a.kickoffAt).getTime() : 0;
  const kickB = b.kickoffAt ? new Date(b.kickoffAt).getTime() : 0;
  if (kickA !== kickB) return kickA - kickB;
  const matchCmp = `${a.homeTeam}${a.awayTeam}`.localeCompare(
    `${b.homeTeam}${b.awayTeam}`
  );
  if (matchCmp !== 0) return matchCmp;
  return a.rowId.localeCompare(b.rowId);
}

/**
 * Sticky fills must be fully opaque. `var(--surface)` is translucent glass and
 * lets scrolled header/body text bleed through Kickoff/Match/Selection.
 */
const STICKY_HEAD_BG = "bg-[var(--background)]";
const STICKY_CELL_BG =
  "bg-[var(--background)] group-hover:bg-[color-mix(in_srgb,#3a3a40_18%,var(--background))] dark:group-hover:bg-[color-mix(in_srgb,#3a3a40_22%,var(--background))]";
const STICKY_EDGE =
  "shadow-[4px_0_10px_-4px_rgba(0,0,0,0.35)] dark:shadow-[4px_0_12px_-4px_rgba(0,0,0,0.65)]";

const stickyKickoffHead = `sticky left-0 z-30 w-[7.5rem] min-w-[7.5rem] max-w-[7.5rem] ${STICKY_HEAD_BG}`;
const stickyMatchHead = `sticky left-[7.5rem] z-30 w-[12rem] min-w-[12rem] max-w-[12rem] ${STICKY_HEAD_BG}`;
const stickySelectionHead = `sticky left-[19.5rem] z-30 w-[10rem] min-w-[10rem] max-w-[10rem] ${STICKY_EDGE} ${STICKY_HEAD_BG}`;

const stickyKickoffCell = `sticky left-0 z-20 w-[7.5rem] min-w-[7.5rem] max-w-[7.5rem] ${STICKY_CELL_BG}`;
const stickyMatchCell = `sticky left-[7.5rem] z-20 w-[12rem] min-w-[12rem] max-w-[12rem] ${STICKY_CELL_BG}`;
const stickySelectionCell = `sticky left-[19.5rem] z-20 w-[10rem] min-w-[10rem] max-w-[10rem] ${STICKY_EDGE} ${STICKY_CELL_BG}`;

/** Row separators live on cells - sticky opaque fills hide `tr` borders. */
const ROW_CELL = "border-b border-glass-border px-3 py-2.5";

function SortHeader({
  label,
  sortKey,
  altKey,
  activeKey,
  dir,
  onSort,
  numeric = false,
  align = "left",
  title,
  className = "",
}: {
  label: string;
  sortKey: SortKey;
  /** Optional alternate key when Shift-clicking the same header. */
  altKey?: SortKey;
  activeKey: SortKey;
  dir: SortDir;
  onSort: (key: SortKey) => void;
  numeric?: boolean;
  align?: "left" | "center";
  title?: string;
  className?: string;
}) {
  const active = activeKey === sortKey || (altKey != null && activeKey === altKey);
  const indicator = active ? (dir === "asc" ? "↑" : "↓") : "";
  const activeLabel =
    altKey != null && activeKey === altKey
      ? altKey === "modelProb"
        ? " %"
        : altKey === "histEdge"
          ? " hist"
          : ""
      : "";
  return (
    <th
      className={`bg-[var(--background)] px-3 py-2.5 font-semibold ${numeric ? "tabular-nums" : ""} ${
        align === "center" ? "text-center" : "text-left"
      } ${className}`}
      aria-sort={
        activeKey === sortKey || activeKey === altKey
          ? dir === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
      title={title}
    >
      <button
        type="button"
        onClick={(e) => onSort(e.shiftKey && altKey ? altKey : sortKey)}
        className={`inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 transition hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
          align === "center" ? "mx-auto" : ""
        } ${active ? "text-foreground" : "text-muted"}`}
      >
        <span>
          {label}
          {activeLabel}
        </span>
        <span className="w-3 text-center text-[10px]" aria-hidden>
          {indicator || " "}
        </span>
      </button>
    </th>
  );
}

/** Show every market-priced row; users narrow with filters. */
const BOARD_DEFAULT_FILTERS: ValueOpportunityFiltersState = {
  ...DEFAULT_VALUE_FILTERS,
  requireBookOdds: true,
};

/** Rows drawn at first and per scroll step. The full board is 1,000+ rows. */
const ROWS_PER_STEP = 60;

/** Grows the list shortly before the reader reaches its end. */
function ShowMoreRows({
  shown,
  total,
  onMore,
}: {
  shown: number;
  total: number;
  onMore: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const button = ref.current;
    if (!button || typeof IntersectionObserver === "undefined") return;
    // Re-created after each step, so it fires again while still in range.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onMore();
      },
      { rootMargin: "1200px 0px" }
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [shown, onMore]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onMore}
      className="mx-auto block min-h-11 rounded-full border border-glass-border px-4 text-sm font-semibold text-muted hover:text-foreground"
    >
      {`Show more markets (${shown} of ${total})`}
    </button>
  );
}

export function ValueBoardClient({
  initial,
  features,
}: {
  initial: ValueBoardPayload;
  features: Pick<
    EntitlementFeatures,
    "allowValueBoardFull" | "allowOverallReliability" | "allowPortfolio"
  >;
}) {
  const [payload, setPayload] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leagueSmId, setLeagueSmId] = useState<number | null>(null);
  const [windowHours, setWindowHours] = useState(168);
  const [filters, setFilters] =
    useState<ValueOpportunityFiltersState>(BOARD_DEFAULT_FILTERS);
  const [sortKey, setSortKey] = useState<SortKey>("modelEdge");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [layout, setLayout] = useState<"ssr" | "mobile" | "desktop">("ssr");
  const [searchTokens, setSearchTokens] = useState<BoardSearchToken[]>([]);
  const portfolio = usePortfolioOptional();
  // Use the same server entitlements that redacted this payload. Waiting on
  // /api/billing/me left admin and Oracle boards locked on first paint.
  const allowFull = Boolean(features.allowValueBoardFull);
  const allowScores = Boolean(features.allowOverallReliability);
  const allowPortfolio = Boolean(features.allowPortfolio);
  const lockMetrics = !allowFull;
  const lockScores = !allowScores;

  // SSR already loaded the default board (all leagues, 168h). Skip that remount
  // refetch so navigation does not pay for the same payload twice.
  const skipInitialFetchRef = useRef(
    leagueSmId == null && windowHours === initial.windowHours
  );

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }

    let cancelled = false;
    async function run() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          windowHours: String(windowHours),
        });
        if (leagueSmId != null) params.set("leagueSmId", String(leagueSmId));
        const res = await fetch(`/api/value-board?${params}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        const body = (await res.json()) as ValueBoardPayload & { error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setError(body.error ?? `Failed (${res.status})`);
          return;
        }
        setPayload(body);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load board");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [leagueSmId, windowHours, initial.windowHours]);

  useEffect(() => {
    setSearchTokens([]);
  }, [leagueSmId, windowHours]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setLayout(mq.matches ? "desktop" : "mobile");
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const onSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    // Numeric research columns default high→low; schedule/text low→high.
    setSortDir(VALUE_BOARD_DESC_DEFAULT_SORT.includes(key) ? "desc" : "asc");
  };

  const onMobileSortKey = (key: SortKey) => {
    setSortKey(key);
    setSortDir(VALUE_BOARD_DESC_DEFAULT_SORT.includes(key) ? "desc" : "asc");
  };

  const portfolioKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!portfolio?.ready) return keys;
    for (const p of portfolio.positions) {
      if (p.status === "archived") continue;
      keys.add(`${p.matchSmId}:${p.rowId}`);
    }
    return keys;
  }, [portfolio]);

  const filtered = useMemo(() => {
    const bankroll = parseBankrollEuros(filters.bankroll, 100);
    const rows = payload.rows
      .filter((row) => {
        if (
          !rowMatchesFilters(
            {
              modelProb: row.modelProb,
              fairOdds: row.fairOdds,
              bookOdds: row.bookOdds,
              modelEdgePct: row.modelEdgePct,
              histEdgePct: row.histEdgePct,
              ovrScore: row.ovrScore,
              reliabilityScore: row.reliabilityScore,
              confidence: row.confidence
                ? { tier: row.confidence.tier, n: row.confidence.n }
                : null,
              kelly: row.kelly ? { fraction: row.kelly.fraction } : null,
              action: row.action ? { action: row.action.action } : null,
            },
            filters
          )
        ) {
          return false;
        }
        if (
          filters.hideInPortfolio &&
          portfolioKeys.has(`${row.matchSmId}:${row.rowId}`)
        ) {
          return false;
        }
        if (!searchTokens.length) return true;
        return searchTokens.every((token) => rowMatchesSearchToken(row, token));
      })
      .map((row) => ({
        ...row,
        oddsDelta: computeFilterAwareOddsDelta({
          row,
          filters,
          bankroll,
        }),
      }));
    return [...rows].sort((a, b) => compareRows(a, b, sortKey, sortDir));
  }, [payload.rows, filters, portfolioKeys, searchTokens, sortKey, sortDir]);

  // Start from the top again when the reader changes the view, but not when a
  // slip or portfolio update recomputes the same list mid-scroll.
  const viewKey = JSON.stringify([
    leagueSmId,
    windowHours,
    filters,
    searchTokens,
    sortKey,
    sortDir,
  ]);
  const [drawn, setDrawn] = useState({ viewKey, count: ROWS_PER_STEP });
  const drawnCount = drawn.viewKey === viewKey ? drawn.count : ROWS_PER_STEP;
  const visibleRows = filtered.slice(0, drawnCount);
  const showMoreRows = useCallback(
    () =>
      setDrawn((prev) => ({
        viewKey,
        count:
          (prev.viewKey === viewKey ? prev.count : ROWS_PER_STEP) + ROWS_PER_STEP,
      })),
    [viewKey]
  );

  return (
    <div className="space-y-6">
      <div
        className="touch-scroll-x scroll-smooth -mx-1 flex flex-wrap items-center gap-2 px-1 pb-1"
        role="listbox"
        aria-label="Filter by league"
      >
        {LEAGUE_CHIPS.map((chip) => {
          const active = leagueSmId === chip.id;
          return (
            <button
              key={chip.label}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => setLeagueSmId(chip.id)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
                active
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-glass-border bg-background text-muted hover:text-foreground"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { h: 24, label: "Today" },
            { h: 72, label: "3 days" },
            { h: 168, label: "Week" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.h}
            type="button"
            onClick={() => setWindowHours(opt.h)}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
              windowHours === opt.h
                ? "border-primary bg-primary/10 text-primary"
                : "border-glass-border bg-background text-muted hover:text-foreground"
            }`}
          >
            {opt.label}
          </button>
        ))}
        <p className="type-meta ml-auto tabular-nums">
          {loading ? "Refreshing…" : null}
          {!loading
            ? (
              <>
                {`${payload.matchCount} matches · ${filtered.length} / ${payload.rowCount} markets`}
                <span className="hidden lg:inline"> · click headers to sort</span>
              </>
            )
            : null}
        </p>
      </div>

      <ValueOpportunityFilters
        value={filters}
        onChange={setFilters}
        showConfidence
        showPortfolioFilter
        shownCount={filtered.length}
        totalCount={payload.rowCount}
      />

      <ValueBoardSearch
        rows={payload.rows}
        selected={searchTokens}
        onChange={setSearchTokens}
      />

      {error ? (
        <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 type-body text-rose-900 dark:text-rose-200">
          {error}
        </p>
      ) : null}

      {!loading && filtered.length === 0 ? (
        <p className="rounded-2xl border border-glass-border bg-surface/40 px-4 py-8 text-center type-body text-muted">
          No rows match these filters. Clear a filter or wait for the next market
          odds warm.
        </p>
      ) : null}

      {filtered.length > 0 ? (
        <>
          {layout !== "desktop" ? (
            <ValueBoardMobileList
              rows={visibleRows}
              bankroll={parseBankrollEuros(filters.bankroll)}
              lockMetrics={lockMetrics}
              lockScores={lockScores}
              allowPortfolio={allowPortfolio}
              sortKey={sortKey}
              sortDir={sortDir}
              onSortKey={onMobileSortKey}
              onToggleDir={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
            />
          ) : null}
          {layout !== "mobile" ? (
            <div className="table-h-scroll hidden rounded-2xl border border-glass-border lg:block">
            <table className="w-full min-w-[1100px] border-separate border-spacing-0 text-left text-sm">
            <thead className="border-b border-glass-border type-meta uppercase tracking-wide">
              <tr>
                <SortHeader
                  label="Kickoff"
                  sortKey="kickoff"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className={stickyKickoffHead}
                />
                <SortHeader
                  label="Match"
                  sortKey="match"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className={stickyMatchHead}
                />
                <SortHeader
                  label="Selection"
                  sortKey="market"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className={stickySelectionHead}
                />
                <SortHeader
                  label="Model"
                  sortKey="fairOdds"
                  altKey="modelProb"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  numeric
                  align="center"
                  title="Odds first, then model %. Sort by fair odds; Shift+click sorts model %."
                />
                <SortHeader
                  label="Market"
                  sortKey="bookOdds"
                  altKey="marketProb"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  numeric
                  align="center"
                  title="Odds first, then market %. Sort by market odds; Shift+click sorts market %."
                />
                <SortHeader
                  label="Move"
                  sortKey="oddsDelta"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  numeric
                  align="center"
                  title="Odds change since this row first matched your current filters (decimal). Positive = longer / better for the bettor."
                />
                <SortHeader
                  label="Edge"
                  sortKey="modelEdge"
                  altKey="histEdge"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  numeric
                  align="center"
                  title="Sort by model edge %. Shift+click sorts hist edge."
                />
                <SortHeader
                  label="Overall"
                  sortKey="ovr"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  numeric
                  align="center"
                  title="Overall score: 50% capped Edge + 50% capped EV"
                />
                <SortHeader
                  label="Reliability"
                  sortKey="reliability"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  numeric
                  align="center"
                  title="History-backed Reliability: Wilson lower hit rate + sample size (0 when no band history)"
                />
                <SortHeader
                  label="Confidence"
                  sortKey="confidence"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  align="center"
                />
                <SortHeader
                  label="Stake"
                  sortKey="stake"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  numeric
                  align="center"
                />
                <SortHeader
                  label="Action"
                  sortKey="action"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  align="center"
                />
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <BoardRow
                  key={`${row.matchSmId}:${row.rowId}`}
                  row={row}
                  bankroll={parseBankrollEuros(filters.bankroll)}
                  lockMetrics={lockMetrics}
                  lockScores={lockScores}
                  allowPortfolio={allowPortfolio}
                />
              ))}
            </tbody>
          </table>
            </div>
          ) : null}
          {visibleRows.length < filtered.length ? (
            <ShowMoreRows
              shown={visibleRows.length}
              total={filtered.length}
              onMore={showMoreRows}
            />
          ) : null}
        </>
      ) : null}

      <p className="type-meta text-muted">
        Market odds come from Toto first, then other PropLine books for missing markets.
        {payload.oddsUpdatedAt
          ? ` Last updated ${new Date(payload.oddsUpdatedAt).toLocaleString()}.`
          : payload.generatedAt
            ? ` Last updated ${new Date(payload.generatedAt).toLocaleString()}.`
            : null}
      </p>
    </div>
  );
}

function LockedCell({
  children,
  locked,
}: {
  children: ReactNode;
  locked: boolean;
}) {
  if (!locked) return <>{children}</>;
  return (
    <div className="relative min-h-[2.5rem]">
      <div className="select-none blur-[5px] pointer-events-none" aria-hidden>
        {children}
      </div>
      <UnlockOverlay />
    </div>
  );
}

function BoardRow({
  row,
  bankroll,
  lockMetrics,
  lockScores,
  allowPortfolio,
}: {
  row: ValueBoardRow;
  bankroll: number;
  lockMetrics: boolean;
  lockScores: boolean;
  allowPortfolio: boolean;
}) {
  const href = buildGlpmCompareHref({
    homeTeamSmId: row.homeTeamSmId,
    awayTeamSmId: row.awayTeamSmId,
    matchSmId: row.matchSmId,
  });
  const leagueShort =
    GLPM_LEAGUE_META[row.leagueSmId]?.name?.replace("Premier League", "EPL") ??
    row.leagueName;
  const tone = oddsReturnTone(row.bookOdds);

  return (
    <tr className="group last:[&>td]:border-b-0 hover:bg-surface/40">
      <td
        className={`${ROW_CELL} align-top type-meta tabular-nums text-muted ${stickyKickoffCell}`}
      >
        <div suppressHydrationWarning>{kickoffLabel(row.kickoffAt)}</div>
        <div className="text-[11px]">{leagueShort}</div>
      </td>
      <td className={`${ROW_CELL} align-top ${stickyMatchCell}`}>
        <Link
          href={href}
          className="block truncate font-semibold text-foreground hover:text-primary hover:underline"
          title={`${row.homeTeam} vs ${row.awayTeam}`}
        >
          {row.homeTeam}
          <span className="font-normal text-muted"> vs </span>
          {row.awayTeam}
        </Link>
      </td>
      <td className={`${ROW_CELL} align-top ${stickySelectionCell}`}>
        <div className="truncate font-medium" title={row.market}>
          {row.market}
        </div>
        <div className="type-meta truncate text-muted" title={row.family}>
          {row.family}
        </div>
      </td>
      <td className={`${ROW_CELL} align-middle text-center tabular-nums`}>
        <LockedCell locked={lockMetrics}>
          <div className="flex flex-col items-center">
            <div>{odds(row.fairOdds)}</div>
            <div className="type-meta text-muted">{pct(row.modelProb)}</div>
          </div>
        </LockedCell>
      </td>
      <td className={`${ROW_CELL} align-middle text-center tabular-nums`}>
        <LockedCell locked={lockMetrics}>
          <div className="flex flex-col items-center">
            <div className="inline-flex items-center gap-1.5">
              {tone !== "empty" ? (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${oddsReturnDotClass(tone)}`}
                  aria-hidden
                />
              ) : null}
              {odds(row.bookOdds)}
            </div>
            <div className="type-meta text-muted">{pct(row.marketProb)}</div>
          </div>
        </LockedCell>
      </td>
      <td
        className={`${ROW_CELL} align-middle text-center tabular-nums ${
          row.oddsDelta != null && row.oddsDelta > 0
            ? "text-emerald-700 dark:text-emerald-300"
            : row.oddsDelta != null && row.oddsDelta < 0
              ? "text-rose-700 dark:text-rose-300"
              : "text-muted"
        }`}
      >
        <LockedCell locked={lockMetrics}>
          {row.oddsDelta == null
            ? "-"
            : `${row.oddsDelta > 0 ? "+" : ""}${row.oddsDelta.toFixed(2)}`}
        </LockedCell>
      </td>
      <td className={`${ROW_CELL} align-middle text-center tabular-nums`}>
        <LockedCell locked={lockMetrics}>
          <div className="flex flex-col items-center">
            <div title="Model edge">{edge(row.modelEdgePct)}</div>
            <div className="type-meta text-muted" title="Hist edge">
              {edge(row.histEdgePct)}
            </div>
          </div>
        </LockedCell>
      </td>
      <td className={`${ROW_CELL} align-middle text-center tabular-nums`}>
        <LockedCell locked={lockScores}>
          {row.ovrScore == null ? "-" : row.ovrScore}
        </LockedCell>
      </td>
      <td className={`${ROW_CELL} align-middle text-center tabular-nums`}>
        <LockedCell locked={lockScores}>{row.reliabilityScore}</LockedCell>
      </td>
      <td className={`${ROW_CELL} align-middle text-center`}>
        <LockedCell locked={lockMetrics}>
          <div className="flex justify-center">
            {row.confidence ? (
              <ConfidenceCell lookup={row.confidence} compact />
            ) : (
              <span className="type-meta text-muted">
                {formatConfidenceTier("none")}
              </span>
            )}
          </div>
        </LockedCell>
      </td>
      <td className={`${ROW_CELL} align-middle text-center`}>
        <LockedCell locked={lockMetrics}>
          <div className="flex justify-center">
            <StakeCell
              bookOdds={row.bookOdds}
              kelly={row.kelly ?? undefined}
              confidenceTier={row.confidence?.tier}
              bankroll={bankroll}
              compact
            />
          </div>
        </LockedCell>
      </td>
      <td className={`${ROW_CELL} align-middle text-center`}>
        <LockedCell locked={lockMetrics}>
          <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
            {row.action ? (
              <ActionCell decision={row.action} />
            ) : (
              <span className="type-meta text-muted">{formatValueAction("pass")}</span>
            )}
            {allowPortfolio && row.bookOdds != null && row.bookOdds > 1 ? (
              <AddToSlipButton
                item={{
                  matchSmId: row.matchSmId,
                  leagueSmId: row.leagueSmId,
                  homeTeamName: row.homeTeam,
                  awayTeamName: row.awayTeam,
                  kickoffAt: row.kickoffAt,
                  rowId: row.rowId,
                  marketLabel: row.market,
                  family: row.family,
                  marketKey: valueRowIdToMarketKey(row.rowId),
                  bookOdds: row.bookOdds,
                  modelProb: row.modelProb,
                  fairOdds: row.fairOdds,
                }}
              />
            ) : null}
          </div>
        </LockedCell>
      </td>
    </tr>
  );
}
