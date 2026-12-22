"use client";

import { Check, Plus } from "lucide-react";
import { usePortfolioOptional } from "@/components/portfolio/PortfolioProvider";
import type { AddSlipInput } from "@/components/portfolio/types";

export function AddToSlipButton({
  item,
  className = "",
}: {
  item: AddSlipInput;
  className?: string;
}) {
  const portfolio = usePortfolioOptional();
  if (!portfolio?.ready) return null;

  // Tick only after commit to portfolio - draft slip lines keep the plus.
  const inPortfolio = portfolio.positions.some(
    (p) =>
      p.matchSmId === item.matchSmId &&
      p.rowId === item.rowId &&
      p.status !== "archived"
  );
  const disabled = !Number.isFinite(item.bookOdds) || item.bookOdds <= 1;

  return (
    <button
      type="button"
      disabled={disabled}
      className={`group/add inline-flex h-5 w-5 shrink-0 items-center justify-center rounded transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-40 ${
        inPortfolio
          ? "text-emerald-600 hover:bg-white/5 hover:text-foreground dark:text-emerald-400"
          : "text-muted hover:bg-white/5 hover:text-foreground"
      } ${className}`}
      aria-label={inPortfolio ? "Add again to tracking slip" : "Add to tracking slip"}
      title={
        inPortfolio
          ? "In portfolio - hover and click to add again with different book/stake"
          : "Add to slip"
      }
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void portfolio.addToSlip(item);
      }}
    >
      {inPortfolio ? (
        <>
          <Check className="h-3.5 w-3.5 group-hover/add:hidden" aria-hidden />
          <Plus className="hidden h-3.5 w-3.5 group-hover/add:block" aria-hidden />
        </>
      ) : (
        <Plus className="h-3.5 w-3.5" aria-hidden />
      )}
    </button>
  );
}
