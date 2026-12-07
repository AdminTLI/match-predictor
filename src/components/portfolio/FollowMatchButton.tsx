"use client";

import { Star } from "lucide-react";
import { usePortfolioOptional } from "@/components/portfolio/PortfolioProvider";
import type { FollowMatchInput } from "@/components/portfolio/types";

export function FollowMatchButton({
  match,
  className = "",
  compact = false,
  allowFollow = true,
}: {
  match: FollowMatchInput;
  className?: string;
  compact?: boolean;
  /** Finished matches cannot be followed. */
  allowFollow?: boolean;
}) {
  const portfolio = usePortfolioOptional();
  if (!portfolio?.ready) return null;
  if (!allowFollow) return null;

  const following = portfolio.followedMatchIds.has(match.matchSmId);

  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border transition ${
        compact ? "h-9 w-9 min-h-9 min-w-9" : "min-h-11 min-w-11"
      } ${
        following
          ? "border-amber-400/60 bg-amber-400/15 text-amber-700 dark:text-amber-300"
          : "border-slate-200/80 bg-white/70 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
      } ${className}`}
      aria-label={following ? "Unfollow match" : "Follow match"}
      aria-pressed={following}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (following) {
          void portfolio.unfollowMatch(match.matchSmId);
        } else {
          void portfolio.followMatch(match);
        }
      }}
    >
      <Star className={`h-4 w-4 ${following ? "fill-current" : ""}`} />
      {!compact ? (
        <span className="pr-2 text-xs font-semibold">{following ? "Following" : "Follow"}</span>
      ) : null}
    </button>
  );
}
