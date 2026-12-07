"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ShoppingBasket, X } from "lucide-react";
import { usePortfolio } from "@/components/portfolio/PortfolioProvider";
import { DEFAULT_STAKE_EUROS } from "@/lib/portfolio/bookmakers";

function money(n: number): string {
  return `€${n.toFixed(2)}`;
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
  const [editedOdds, setEditedOdds] = useState<Record<string, boolean>>({});
  const [editedStakes, setEditedStakes] = useState<Record<string, boolean>>({});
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

  const totals = useMemo(() => {
    const stake = slipItems.reduce((s, i) => s + i.stake, 0);
    const ret = slipItems.reduce((s, i) => s + i.potentialReturn, 0);
    return { stake, ret };
  }, [slipItems]);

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
        aria-label={`Open bet slip (${slipItems.length})`}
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
            aria-label="Close bet slip"
            onClick={() => setCartOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bet-slip-title"
            className="liquid-glass-panel relative z-10 flex max-h-[min(85dvh,40rem)] w-[min(100%,34rem)] flex-col overflow-hidden rounded-t-[2rem] pb-[env(safe-area-inset-bottom)] sm:rounded-[2rem]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 px-5 py-4 dark:border-slate-700/70">
              <h2 id="bet-slip-title" className="text-base font-bold text-slate-900 dark:text-white">
                Bet slip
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
                  const oddsEdited = Boolean(editedOdds[item.id]);
                  const stakeEdited = Boolean(editedStakes[item.id]);
                  const isDefaultStake =
                    !stakeEdited && item.stake === DEFAULT_STAKE_EUROS;
                  const inputBase =
                    "mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-950";
                  const mutedValue = "text-slate-400 placeholder:text-slate-400";
                  const activeValue = "text-slate-900 dark:text-white";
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
                            className={`${inputBase} ${activeValue}`}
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
                            className={`${inputBase} ${
                              oddsEdited ? activeValue : mutedValue
                            }`}
                            defaultValue={item.bookOdds}
                            onChange={() =>
                              setEditedOdds((prev) => ({ ...prev, [item.id]: true }))
                            }
                            onBlur={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isFinite(n) && n > 1) {
                                setEditedOdds((prev) => ({ ...prev, [item.id]: true }));
                                void updateSlipItem(item.id, { bookOdds: n });
                              }
                            }}
                          />
                        </label>
                        <label className="block text-sm text-slate-500">
                          Stake
                          <input
                            inputMode="decimal"
                            className={`${inputBase} ${
                              isDefaultStake ? mutedValue : activeValue
                            }`}
                            defaultValue={item.stake}
                            onChange={() =>
                              setEditedStakes((prev) => ({ ...prev, [item.id]: true }))
                            }
                            onBlur={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isFinite(n) && n > 0) {
                                setEditedStakes((prev) => ({ ...prev, [item.id]: true }));
                                void updateSlipItem(item.id, { stake: n });
                              }
                            }}
                          />
                        </label>
                      </div>
                      {isDefaultStake ? (
                        <p className="mt-4 text-center text-sm text-slate-400">
                          Default stake (€{DEFAULT_STAKE_EUROS})
                        </p>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>

            <div className="sticky bottom-0 border-t border-slate-200/70 bg-white/90 px-5 py-5 backdrop-blur dark:border-slate-700/70 dark:bg-slate-950/90">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="text-slate-500">Total stake</span>
                <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                  {money(totals.stake)}
                </span>
              </div>
              <div className="mb-5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Potential return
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
                  setCommitting(true);
                  try {
                    await commitSlip();
                  } finally {
                    setCommitting(false);
                  }
                }}
              >
                {committing ? "Adding…" : "Add to portfolio"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>,
    document.body
  );
}
