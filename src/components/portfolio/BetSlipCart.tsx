"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ShoppingBasket, X } from "lucide-react";
import { usePortfolio } from "@/components/portfolio/PortfolioProvider";
import type { PortfolioSlipItem } from "@/components/portfolio/types";

function money(n: number): string {
  return `€${n.toFixed(2)}`;
}

function parseStakeInput(raw: string): number | null {
  const n = Number(raw.trim().replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function parseOddsInput(raw: string): number | null {
  const n = Number(raw.trim().replace(",", "."));
  if (!Number.isFinite(n) || n <= 1) return null;
  return n;
}

function lineStake(item: PortfolioSlipItem, draft: string | undefined): number {
  if (draft === undefined) return item.stake;
  return parseStakeInput(draft) ?? item.stake;
}

function lineOdds(item: PortfolioSlipItem, draft: string | undefined): number {
  if (draft === undefined) return item.bookOdds;
  return parseOddsInput(draft) ?? item.bookOdds;
}

export function BetSlipCart() {
  const {
    slipItems,
    enabledBookmakers,
    cartOpen,
    setCartOpen,
    updateSlipItem,
    removeSlipItem,
    clearSlip,
    commitSlip,
  } = usePortfolio();
  const [committing, setCommitting] = useState(false);
  const committingRef = useRef(false);
  const [stakeDrafts, setStakeDrafts] = useState<Record<string, string>>({});
  const [oddsDrafts, setOddsDrafts] = useState<Record<string, string>>({});
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!cartOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      // Always clear - restoring a previous "hidden" can leave the page frozen.
      document.body.style.overflow = "";
    };
  }, [cartOpen]);

  // Drop drafts for lines that left the slip.
  useEffect(() => {
    const ids = new Set(slipItems.map((i) => i.id));
    setStakeDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const [id, value] of Object.entries(prev)) {
        if (ids.has(id)) next[id] = value;
      }
      return next;
    });
    setOddsDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const [id, value] of Object.entries(prev)) {
        if (ids.has(id)) next[id] = value;
      }
      return next;
    });
  }, [slipItems]);

  const totals = useMemo(() => {
    let stake = 0;
    let ret = 0;
    for (const item of slipItems) {
      const s = lineStake(item, stakeDrafts[item.id]);
      const o = lineOdds(item, oddsDrafts[item.id]);
      stake += s;
      ret += s * o;
    }
    return { stake, ret };
  }, [slipItems, stakeDrafts, oddsDrafts]);

  if (!mounted) return null;
  if (!slipItems.length && !cartOpen) {
    return null;
  }

  return createPortal(
    <>
      <button
        type="button"
        onClick={() => setCartOpen(true)}
        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-[calc(1rem+env(safe-area-inset-right))] z-[90] flex h-14 min-w-14 items-center justify-center gap-2 rounded-full bg-slate-900 px-4 text-white shadow-lg transition hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
        aria-label={`Open tracking slip (${slipItems.length})`}
      >
        <ShoppingBasket className="h-5 w-5" />
        {slipItems.length > 0 ? (
          <span className="text-sm font-semibold tabular-nums">{slipItems.length}</span>
        ) : null}
      </button>

      {cartOpen ? (
        <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm dark:bg-black/60"
            aria-label="Close tracking slip"
            onClick={() => setCartOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bet-slip-title"
            className="liquid-glass-panel relative z-10 flex max-h-[min(85dvh,40rem)] w-[min(100%,34rem)] flex-col overflow-hidden rounded-t-[2rem] pb-[env(safe-area-inset-bottom)] sm:rounded-[2rem]"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-4">
              <h2 id="bet-slip-title" className="text-base font-bold text-slate-900 dark:text-white">
                Tracking slip
              </h2>
              <div className="flex items-center gap-2">
                {slipItems.length ? (
                  <button
                    type="button"
                    onClick={() => void clearSlip()}
                    className="min-h-11 rounded-full px-3 text-sm font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Clear
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {!slipItems.length ? (
                <p className="text-sm text-slate-500">Your slip is empty. Add events from Value.</p>
              ) : (
                slipItems.map((item) => {
                  const stakeValue = stakeDrafts[item.id] ?? String(item.stake);
                  const oddsValue = oddsDrafts[item.id] ?? String(item.bookOdds);
                  const inputBase =
                    "mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white";
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 dark:border-slate-700/80 dark:bg-slate-900/50"
                    >
                      <div className="mb-4 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-base font-bold text-slate-900 dark:text-white">
                            {item.homeTeamName ?? "Home"} - {item.awayTeamName ?? "Away"}
                          </p>
                          <p className="mt-1 text-sm text-slate-500">{item.marketLabel}</p>
                        </div>
                        <button
                          type="button"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Remove line"
                          onClick={() => void removeSlipItem(item.id)}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[minmax(0,1.35fr)_minmax(0,0.9fr)_minmax(0,0.9fr)]">
                        <label className="block text-sm text-slate-500">
                          Bookmaker
                          <select
                            className={inputBase}
                            value={item.bookmakerKey}
                            onChange={(e) =>
                              void updateSlipItem(item.id, {
                                bookmakerKey: e.target.value,
                              })
                            }
                          >
                            {enabledBookmakers.map((b) => (
                              <option key={b.key} value={b.key}>
                                {b.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-sm text-slate-500">
                          Odds
                          <input
                            inputMode="decimal"
                            className={inputBase}
                            value={oddsValue}
                            onChange={(e) =>
                              setOddsDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            onBlur={() => {
                              if (committingRef.current) return;
                              const n = parseOddsInput(oddsDrafts[item.id] ?? oddsValue);
                              if (n == null) {
                                setOddsDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[item.id];
                                  return next;
                                });
                                return;
                              }
                              setOddsDrafts((prev) => ({
                                ...prev,
                                [item.id]: String(n),
                              }));
                              if (n !== item.bookOdds) {
                                void updateSlipItem(item.id, { bookOdds: n });
                              }
                            }}
                          />
                        </label>
                        <label className="block text-sm text-slate-500">
                          Stake
                          <input
                            inputMode="decimal"
                            className={inputBase}
                            value={stakeValue}
                            onChange={(e) =>
                              setStakeDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            onBlur={() => {
                              if (committingRef.current) return;
                              const n = parseStakeInput(stakeDrafts[item.id] ?? stakeValue);
                              if (n == null) {
                                setStakeDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[item.id];
                                  return next;
                                });
                                return;
                              }
                              setStakeDrafts((prev) => ({
                                ...prev,
                                [item.id]: String(n),
                              }));
                              if (n !== item.stake) {
                                void updateSlipItem(item.id, { stake: n });
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="sticky bottom-0 bg-slate-100/90 px-5 py-5 backdrop-blur dark:bg-slate-900/80">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="text-slate-500">Total Stake</span>
                <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                  {money(totals.stake)}
                </span>
              </div>
              <div className="mb-5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Potential Return
                </span>
                <span className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                  {money(totals.ret)}
                </span>
              </div>
              <button
                type="button"
                disabled={!slipItems.length || committing}
                className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={async () => {
                  if (committingRef.current || !slipItems.length) return;
                  committingRef.current = true;
                  setCommitting(true);
                  try {
                    const lines = slipItems.map((item) => {
                      const stake = lineStake(item, stakeDrafts[item.id]);
                      const bookOdds = lineOdds(item, oddsDrafts[item.id]);
                      return {
                        id: item.id,
                        stake,
                        bookOdds,
                        bookmakerKey: item.bookmakerKey,
                      };
                    });
                    // Send final stakes with commit so we never save the €1
                    // default and later recreate a second line at €2.50.
                    const ok = await commitSlip(lines);
                    if (ok) {
                      setStakeDrafts({});
                      setOddsDrafts({});
                    }
                  } finally {
                    committingRef.current = false;
                    setCommitting(false);
                  }
                }}
              >
                {committing ? "Adding…" : "Add to Portfolio"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>,
    document.body
  );
}
