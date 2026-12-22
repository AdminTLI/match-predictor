"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { UnlockOverlay } from "@/components/billing/UpgradePrompt";
import { AddToSlipButton } from "@/components/portfolio/AddToSlipButton";
import {
  ActionCell,
  ConfidenceCell,
  StakeCell,
} from "@/components/value-opportunities/ValueOpportunityCells";
import {
  oddsReturnDotClass,
  oddsReturnTone,
} from "@/components/value-opportunities/oddsReturnTone";
import { GLPM_LEAGUE_META } from "@/lib/glpm/live-scores/league-meta";
import { buildGlpmCompareHref } from "@/lib/glpm/hub-prediction-map";
import {
  formatConfidenceTier,
  valueRowIdToMarketKey,
} from "@/lib/value-opportunities/confidence-layer";
import type { ValueBoardRow } from "@/lib/value-opportunities/board-load";
import { formatValueAction } from "@/lib/value-opportunities/value-action";
import { DISPLAY_LOCALE } from "@/lib/utils/kickoff-display";

export type ValueBoardSortKey =
  | "kickoff"
  | "match"
  | "market"
  | "modelProb"
  | "fairOdds"
  | "bookOdds"
  | "marketProb"
  | "oddsDelta"
  | "modelEdge"
  | "histEdge"
  | "ovr"
  | "reliability"
  | "confidence"
  | "stake"
  | "action";

export type ValueBoardSortDir = "asc" | "desc";

export const VALUE_BOARD_DESC_DEFAULT_SORT: ValueBoardSortKey[] = [
  "modelProb",
  "fairOdds",
  "bookOdds",
  "marketProb",
  "oddsDelta",
  "modelEdge",
  "histEdge",
  "ovr",
  "reliability",
  "confidence",
  "stake",
  "action",
];

const MOBILE_SORT_OPTIONS: Array<{ key: ValueBoardSortKey; label: string }> = [
  { key: "modelEdge", label: "Model edge" },
  { key: "histEdge", label: "Hist edge" },
  { key: "kickoff", label: "Kickoff" },
  { key: "match", label: "Match" },
  { key: "market", label: "Selection" },
  { key: "fairOdds", label: "Fair odds" },
  { key: "modelProb", label: "Model %" },
  { key: "bookOdds", label: "Market odds" },
  { key: "marketProb", label: "Market %" },
  { key: "oddsDelta", label: "Move" },
  { key: "ovr", label: "Overall" },
  { key: "reliability", label: "Reliability" },
  { key: "confidence", label: "Confidence" },
  { key: "stake", label: "Stake" },
  { key: "action", label: "Action" },
];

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
  return d.toLocaleString(DISPLAY_LOCALE, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function LockedBlock({
  locked,
  children,
}: {
  locked: boolean;
  children: ReactNode;
}) {
  if (!locked) return <>{children}</>;
  return (
    <div className="relative min-h-[4.5rem]">
      <div className="pointer-events-none select-none blur-[5px]" aria-hidden>
        {children}
      </div>
      <UnlockOverlay />
    </div>
  );
}

function Metric({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-glass-border/70 bg-surface/30 px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
        {label}
      </p>
      <div className="mt-1 min-w-0 text-sm font-semibold tabular-nums text-foreground">
        {children}
      </div>
    </div>
  );
}

export function ValueBoardMobileSort({
  sortKey,
  sortDir,
  onSortKey,
  onToggleDir,
}: {
  sortKey: ValueBoardSortKey;
  sortDir: ValueBoardSortDir;
  onSortKey: (key: ValueBoardSortKey) => void;
  onToggleDir: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="type-meta shrink-0 font-semibold" htmlFor="value-board-mobile-sort">
        Sort
      </label>
      <select
        id="value-board-mobile-sort"
        value={sortKey}
        onChange={(e) => onSortKey(e.target.value as ValueBoardSortKey)}
        className="h-10 min-w-0 flex-1 rounded-xl border border-glass-border bg-background px-3 text-sm font-semibold text-foreground"
      >
        {MOBILE_SORT_OPTIONS.map((opt) => (
          <option key={opt.key} value={opt.key}>
            {opt.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={onToggleDir}
        aria-label={sortDir === "asc" ? "Sort low to high" : "Sort high to low"}
        className="inline-flex h-10 shrink-0 items-center rounded-xl border border-glass-border bg-background px-3 text-sm font-semibold text-foreground"
      >
        {sortDir === "asc" ? "Low to high" : "High to low"}
      </button>
    </div>
  );
}

export function ValueBoardMobileCard({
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
  const moveClass =
    row.oddsDelta != null && row.oddsDelta > 0
      ? "text-emerald-700 dark:text-emerald-300"
      : row.oddsDelta != null && row.oddsDelta < 0
        ? "text-rose-700 dark:text-rose-300"
        : "text-muted";

  return (
    <article className="rounded-2xl border border-glass-border bg-background px-3.5 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="type-meta tabular-nums text-muted" suppressHydrationWarning>
            {kickoffLabel(row.kickoffAt)}
            <span className="text-muted"> · {leagueShort}</span>
          </p>
          <Link
            href={href}
            className="mt-1 block text-[15px] font-semibold leading-snug text-foreground hover:text-primary hover:underline"
          >
            {row.homeTeam}
            <span className="font-normal text-muted"> vs </span>
            {row.awayTeam}
          </Link>
          <p className="mt-0.5 text-sm font-medium text-foreground">
            {row.market}
            {row.family ? (
              <span className="font-normal text-muted"> · {row.family}</span>
            ) : null}
          </p>
        </div>
        {!lockMetrics ? (
          <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
            {row.action ? (
              <ActionCell decision={row.action} />
            ) : (
              <span className="type-meta text-muted">
                {formatValueAction("pass")}
              </span>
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
        ) : null}
      </div>

      <div className="mt-3">
        <LockedBlock locked={lockMetrics}>
          <div className="grid grid-cols-2 gap-2">
            <Metric label="Model">
              <div>{odds(row.fairOdds)}</div>
              <div className="type-meta font-medium text-muted">{pct(row.modelProb)}</div>
            </Metric>
            <Metric label="Market">
              <div className="inline-flex items-center gap-1.5">
                {tone !== "empty" ? (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${oddsReturnDotClass(tone)}`}
                    aria-hidden
                  />
                ) : null}
                {odds(row.bookOdds)}
              </div>
              <div className="type-meta font-medium text-muted">{pct(row.marketProb)}</div>
            </Metric>
            <Metric label="Move">
              <span className={moveClass}>
                {row.oddsDelta == null
                  ? "-"
                  : `${row.oddsDelta > 0 ? "+" : ""}${row.oddsDelta.toFixed(2)}`}
              </span>
            </Metric>
            <Metric label="Edge">
              <div title="Model edge">{edge(row.modelEdgePct)}</div>
              <div className="type-meta font-medium text-muted" title="Hist edge">
                {edge(row.histEdgePct)} hist
              </div>
            </Metric>
            <Metric label="Confidence">
              {row.confidence ? (
                <ConfidenceCell lookup={row.confidence} compact />
              ) : (
                <span className="type-meta font-medium text-muted">
                  {formatConfidenceTier("none")}
                </span>
              )}
            </Metric>
            <Metric label="Stake">
              <StakeCell
                bookOdds={row.bookOdds}
                kelly={row.kelly ?? undefined}
                confidenceTier={row.confidence?.tier}
                bankroll={bankroll}
                compact
              />
            </Metric>
          </div>
          {lockMetrics ? (
            <div className="mt-2 flex items-center gap-1.5">
              {row.action ? (
                <ActionCell decision={row.action} />
              ) : (
                <span className="type-meta text-muted">
                  {formatValueAction("pass")}
                </span>
              )}
            </div>
          ) : null}
        </LockedBlock>
      </div>

      <div className="mt-2">
        <LockedBlock locked={lockScores}>
          <div className="grid grid-cols-2 gap-2">
            <Metric label="Overall">
              {row.ovrScore == null ? "-" : row.ovrScore}
            </Metric>
            <Metric label="Reliability">{row.reliabilityScore}</Metric>
          </div>
        </LockedBlock>
      </div>
    </article>
  );
}

export function ValueBoardMobileList({
  rows,
  bankroll,
  lockMetrics,
  lockScores,
  allowPortfolio,
  sortKey,
  sortDir,
  onSortKey,
  onToggleDir,
}: {
  rows: ValueBoardRow[];
  bankroll: number;
  lockMetrics: boolean;
  lockScores: boolean;
  allowPortfolio: boolean;
  sortKey: ValueBoardSortKey;
  sortDir: ValueBoardSortDir;
  onSortKey: (key: ValueBoardSortKey) => void;
  onToggleDir: () => void;
}) {
  return (
    <div className="space-y-3 lg:hidden">
      <ValueBoardMobileSort
        sortKey={sortKey}
        sortDir={sortDir}
        onSortKey={onSortKey}
        onToggleDir={onToggleDir}
      />
      <div className="space-y-2.5">
        {rows.map((row) => (
          <ValueBoardMobileCard
            key={`${row.matchSmId}:${row.rowId}`}
            row={row}
            bankroll={bankroll}
            lockMetrics={lockMetrics}
            lockScores={lockScores}
            allowPortfolio={allowPortfolio}
          />
        ))}
      </div>
    </div>
  );
}
