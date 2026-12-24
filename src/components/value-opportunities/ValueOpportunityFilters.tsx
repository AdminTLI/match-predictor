"use client";

import { useState } from "react";
import {
  ACTION_STYLES,
  TIER_STYLES,
} from "@/components/value-opportunities/ValueOpportunityCells";
import { oddsReturnDotClass } from "@/components/value-opportunities/oddsReturnTone";
import { InfoTip } from "@/components/ui/InfoTip";
import type { ConfidenceTier } from "@/lib/value-opportunities/confidence-layer";
import { formatConfidenceTier } from "@/lib/value-opportunities/confidence-layer";
import {
  formatValueAction,
  type ValueAction,
} from "@/lib/value-opportunities/value-action";
import {
  DEFAULT_VALUE_FILTERS,
  sanitizeDecimalInput,
  type HistEdgePreset,
  type ValueOpportunityFiltersState,
  type ValueSignalPreset,
  valueFiltersActive,
  valueFiltersEmptyMessage,
} from "@/lib/value-opportunities/row-filters";

export { valueFiltersEmptyMessage };

export type { ValueOpportunityFiltersState };

const TIER_OPTIONS: ConfidenceTier[] = ["strong", "moderate", "weak", "none"];

const ACTION_OPTIONS: ValueAction[] = ["bet", "watch", "pass"];

const HIST_EDGE_OPTIONS: { id: HistEdgePreset; label: string }[] = [
  { id: "any", label: "Any" },
  { id: "gt0", label: "> 0%" },
  { id: "gte3", label: "≥ 3%" },
  { id: "gte5", label: "≥ 5%" },
  { id: "gte8", label: "≥ 8%" },
];

const SIGNAL_OPTIONS: { id: ValueSignalPreset; label: string }[] = [
  { id: "positive_model_edge", label: "+Model edge" },
  { id: "positive_hist_edge", label: "+Hist edge" },
  { id: "has_history", label: "Has history" },
  { id: "kelly_positive", label: "Has stake" },
];

function toggleInList<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition ${
        active
          ? "bg-foreground text-background"
          : "border border-glass-border bg-background text-muted hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function OddsBoundInputs({
  label,
  minValue,
  maxValue,
  onChange,
  min = 0,
}: {
  label: string;
  minValue: string;
  maxValue: string;
  onChange: (min: string, max: string) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="type-meta font-semibold uppercase tracking-wide">{label}</p>
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="Min"
          value={minValue}
          aria-label={`${label} minimum`}
          className="h-9 w-full min-w-0 rounded-lg border border-glass-border bg-background px-2.5 text-sm tabular-nums text-foreground placeholder:text-muted"
          onChange={(e) =>
            onChange(
              sanitizeDecimalInput(e.target.value, { allowNegative: min < 0 }),
              maxValue
            )
          }
        />
        <span className="type-meta shrink-0">to</span>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="Max"
          value={maxValue}
          aria-label={`${label} maximum`}
          className="h-9 w-full min-w-0 rounded-lg border border-glass-border bg-background px-2.5 text-sm tabular-nums text-foreground placeholder:text-muted"
          onChange={(e) =>
            onChange(
              minValue,
              sanitizeDecimalInput(e.target.value, { allowNegative: min < 0 })
            )
          }
        />
      </div>
    </div>
  );
}

function ConfidenceFormulaTip() {
  return (
    <div className="max-w-xs space-y-2 text-xs leading-relaxed">
      <p>
        Confidence says how well past results support a similar model view.
      </p>
      <ul className="list-disc space-y-1 pl-4">
        <li>
          <strong>Strong</strong>: past results line up closely with the model.
        </li>
        <li>
          <strong>Moderate</strong>: past results are useful, with some room for error.
        </li>
        <li>
          <strong>Weak</strong>: there is some history, but it is still thin.
        </li>
        <li>
          <strong>None</strong>: there is not enough history yet.
        </li>
      </ul>
    </div>
  );
}

function summarizeFilters(value: ValueOpportunityFiltersState): string {
  const parts: string[] = [];
  if (value.tiers.length) {
    parts.push(value.tiers.map(formatConfidenceTier).join("/"));
  }
  if (value.actions.length) {
    parts.push(value.actions.map(formatValueAction).join("/"));
  }
  if (value.histEdge !== "any") {
    parts.push(
      HIST_EDGE_OPTIONS.find((o) => o.id === value.histEdge)?.label ?? value.histEdge
    );
  }
  if (value.bankroll.trim() && value.bankroll.trim() !== "100") {
    parts.push(`€${value.bankroll.trim()}`);
  }
  if (value.signals.length) parts.push(`${value.signals.length} signal`);
  if (value.requireBookOdds) parts.push("Has odds");
  if (value.hideInPortfolio) parts.push("Hide portfolio");
  if (
    value.modelOddsMin ||
    value.modelOddsMax ||
    value.fairOddsMin ||
    value.fairOddsMax ||
    value.marketOddsMin ||
    value.marketOddsMax
  ) {
    parts.push("Odds range");
  }
  if (value.ovrMin || value.ovrMax) parts.push("Overall");
  if (value.reliabilityMin || value.reliabilityMax) parts.push("Reliability");
  return parts.length ? parts.join(" · ") : "No filters";
}

export function ValueOpportunityFilters({
  value,
  onChange,
  showConfidence,
  showPortfolioFilter = false,
  shownCount,
  totalCount,
}: {
  value: ValueOpportunityFiltersState;
  onChange: (next: ValueOpportunityFiltersState) => void;
  showConfidence: boolean;
  /** Value board: hide bets already committed to portfolio. */
  showPortfolioFilter?: boolean;
  shownCount?: number;
  totalCount?: number;
}) {
  const active = valueFiltersActive(value);
  const [open, setOpen] = useState(active);
  const patch = (partial: Partial<ValueOpportunityFiltersState>) =>
    onChange({ ...value, ...partial });
  const showCount =
    typeof shownCount === "number" &&
    typeof totalCount === "number" &&
    Number.isFinite(shownCount) &&
    Number.isFinite(totalCount);

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-glass-border bg-background px-3.5 text-sm font-semibold text-foreground transition hover:bg-surface"
          >
            Filters
            {active ? (
              <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                On
              </span>
            ) : null}
            <span className="text-muted" aria-hidden>
              {open ? "▴" : "▾"}
            </span>
          </button>
          {!open ? (
            <p className="type-meta">{summarizeFilters(value)}</p>
          ) : null}
          {showConfidence ? (
            <InfoTip label="How to read confidence" size="sm">
              <ConfidenceFormulaTip />
            </InfoTip>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {showCount ? (
            <p className="type-body tabular-nums">
              Showing{" "}
              <span className="font-semibold">{shownCount}</span>
              {" of "}
              <span className="font-semibold">{totalCount}</span>
            </p>
          ) : null}
          {active ? (
            <button
              type="button"
              className="type-meta font-semibold text-primary hover:underline"
              onClick={() => {
                onChange(DEFAULT_VALUE_FILTERS);
                setOpen(false);
              }}
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {open ? (
        <div className="space-y-4 rounded-2xl border border-glass-border bg-background p-4">
          {showConfidence ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <p className="type-meta font-semibold uppercase tracking-wide">
                  Confidence
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {TIER_OPTIONS.map((tier) => {
                    const selected = value.tiers.includes(tier);
                    return (
                      <Chip
                        key={tier}
                        active={selected}
                        onClick={() =>
                          patch({ tiers: toggleInList(value.tiers, tier) })
                        }
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${TIER_STYLES[tier].dot}`}
                          aria-hidden
                        />
                        {formatConfidenceTier(tier)}
                      </Chip>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="type-meta font-semibold uppercase tracking-wide">
                  Action
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ACTION_OPTIONS.map((action) => {
                    const selected = value.actions.includes(action);
                    return (
                      <Chip
                        key={action}
                        active={selected}
                        onClick={() =>
                          patch({
                            actions: toggleInList(value.actions, action),
                          })
                        }
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${ACTION_STYLES[action].dot}`}
                          aria-hidden
                        />
                        {formatValueAction(action)}
                      </Chip>
                    );
                  })}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="type-meta font-semibold uppercase tracking-wide">
                  Hist edge
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {HIST_EDGE_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.id}
                      active={value.histEdge === opt.id}
                      onClick={() => patch({ histEdge: opt.id })}
                    >
                      {opt.label}
                    </Chip>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="type-meta font-semibold uppercase tracking-wide">
                  Bankroll (€)
                </p>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="100"
                  value={value.bankroll}
                  aria-label="Bankroll in euros for stake size"
                  className="h-9 w-full min-w-0 rounded-lg border border-glass-border bg-background px-2.5 text-sm tabular-nums text-foreground placeholder:text-muted"
                  onChange={(e) =>
                    patch({ bankroll: sanitizeDecimalInput(e.target.value) })
                  }
                />
                <p className="type-meta text-muted">Stake follows the suggested share of bankroll</p>
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <p className="type-meta font-semibold uppercase tracking-wide">
              Signals
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SIGNAL_OPTIONS.map((opt) => (
                <Chip
                  key={opt.id}
                  active={value.signals.includes(opt.id)}
                  onClick={() =>
                    patch({ signals: toggleInList(value.signals, opt.id) })
                  }
                >
                  {opt.label}
                </Chip>
              ))}
              <Chip
                active={value.requireBookOdds}
                onClick={() => patch({ requireBookOdds: !value.requireBookOdds })}
              >
                Has market odds
              </Chip>
              {showPortfolioFilter ? (
                <Chip
                  active={value.hideInPortfolio}
                  onClick={() =>
                    patch({ hideInPortfolio: !value.hideInPortfolio })
                  }
                >
                  Hide in portfolio
                </Chip>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <OddsBoundInputs
              label="Model odds"
              minValue={value.modelOddsMin}
              maxValue={value.modelOddsMax}
              min={1.01}
              max={50}
              onChange={(min, max) =>
                patch({ modelOddsMin: min, modelOddsMax: max })
              }
            />
            <OddsBoundInputs
              label="Fair odds"
              minValue={value.fairOddsMin}
              maxValue={value.fairOddsMax}
              min={1.01}
              max={50}
              onChange={(min, max) =>
                patch({ fairOddsMin: min, fairOddsMax: max })
              }
            />
            <OddsBoundInputs
              label="Market odds"
              minValue={value.marketOddsMin}
              maxValue={value.marketOddsMax}
              min={1.01}
              max={50}
              onChange={(min, max) =>
                patch({ marketOddsMin: min, marketOddsMax: max })
              }
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <OddsBoundInputs
              label="Model prob %"
              minValue={value.modelProbMin}
              maxValue={value.modelProbMax}
              min={0}
              max={100}
              step={1}
              onChange={(min, max) =>
                patch({ modelProbMin: min, modelProbMax: max })
              }
            />
            <OddsBoundInputs
              label="Market prob %"
              minValue={value.marketProbMin}
              maxValue={value.marketProbMax}
              min={0}
              max={100}
              step={1}
              onChange={(min, max) =>
                patch({ marketProbMin: min, marketProbMax: max })
              }
            />
            <OddsBoundInputs
              label="Model edge %"
              minValue={value.modelEdgeMin}
              maxValue={value.modelEdgeMax}
              min={-100}
              max={200}
              onChange={(min, max) =>
                patch({ modelEdgeMin: min, modelEdgeMax: max })
              }
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <OddsBoundInputs
              label="Overall score"
              minValue={value.ovrMin}
              maxValue={value.ovrMax}
              min={0}
              max={100}
              step={1}
              onChange={(min, max) => patch({ ovrMin: min, ovrMax: max })}
            />
            <OddsBoundInputs
              label="Reliability score"
              minValue={value.reliabilityMin}
              maxValue={value.reliabilityMax}
              min={0}
              max={100}
              step={1}
              onChange={(min, max) =>
                patch({ reliabilityMin: min, reliabilityMax: max })
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 type-meta">
            <span className="font-medium text-foreground/80">Book return</span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${oddsReturnDotClass("low")}`} />
              <span className="text-rose-700 dark:text-rose-300">&lt; 1.40</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${oddsReturnDotClass("mid")}`} />
              <span className="text-amber-800 dark:text-amber-300">1.40 - 1.75</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${oddsReturnDotClass("high")}`} />
              <span className="text-emerald-700 dark:text-emerald-300">&gt; 1.75</span>
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
