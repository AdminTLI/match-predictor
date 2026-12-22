"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { resetBodyScrollLock } from "@/components/match-predictor/SheetOverlay";
import { DEFAULT_BOOKMAKER_KEY, DEFAULT_STAKE_EUROS } from "@/lib/portfolio/bookmakers";
import type {
  AddSlipInput,
  FollowMatchInput,
  PortfolioBookmaker,
  PortfolioFollow,
  PortfolioPosition,
  PortfolioSlipItem,
} from "@/components/portfolio/types";

type PortfolioContextValue = {
  ready: boolean;
  loading: boolean;
  error: string | null;
  bookmakers: PortfolioBookmaker[];
  enabledBookmakers: PortfolioBookmaker[];
  follows: PortfolioFollow[];
  followedMatchIds: Set<number>;
  slipItems: PortfolioSlipItem[];
  positions: PortfolioPosition[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  refresh: () => Promise<void>;
  followMatch: (input: FollowMatchInput) => Promise<boolean>;
  unfollowMatch: (matchSmId: number) => Promise<boolean>;
  addToSlip: (input: AddSlipInput) => Promise<boolean>;
  updateSlipItem: (
    id: string,
    patch: Partial<Pick<PortfolioSlipItem, "bookOdds" | "stake" | "bookmakerKey">>
  ) => Promise<boolean>;
  removeSlipItem: (id: string) => Promise<boolean>;
  clearSlip: () => Promise<boolean>;
  commitSlip: (
    lines?: Array<{
      id: string;
      stake?: number;
      bookOdds?: number;
      bookmakerKey?: string;
    }>
  ) => Promise<boolean>;
  updatePosition: (
    id: string,
    patch: Partial<Pick<PortfolioPosition, "bookOdds" | "stake" | "bookmakerKey">>
  ) => Promise<PortfolioPosition | null>;
  archivePosition: (id: string) => Promise<boolean>;
  restorePosition: (id: string) => Promise<boolean>;
  addCustomBookmaker: (label: string) => Promise<boolean>;
  patchBookmaker: (
    id: string,
    patch: { isEnabled?: boolean; label?: string }
  ) => Promise<boolean>;
  deleteCustomBookmaker: (id: string) => Promise<boolean>;
};

const PortfolioContext = createContext<PortfolioContextValue | null>(null);

// Portfolio route payloads vary by endpoint; keep this intentionally loose.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readJson(res: Response): Promise<any> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookmakers, setBookmakers] = useState<PortfolioBookmaker[]>([]);
  const [follows, setFollows] = useState<PortfolioFollow[]>([]);
  const [slipItems, setSlipItems] = useState<PortfolioSlipItem[]>([]);
  const [positions, setPositions] = useState<PortfolioPosition[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [booksRes, followsRes, slipRes, posRes] = await Promise.all([
        fetch("/api/portfolio/bookmakers", { credentials: "same-origin" }),
        fetch("/api/portfolio/follows", { credentials: "same-origin" }),
        fetch("/api/portfolio/slip", { credentials: "same-origin" }),
        fetch("/api/portfolio/positions?status=active", { credentials: "same-origin" }),
      ]);

      if (booksRes.status === 401) {
        setBookmakers([]);
        setFollows([]);
        setSlipItems([]);
        setPositions([]);
        setReady(true);
        return;
      }

      // Entitlement locks (403/402) on follows/slip/positions should not break the app shell.
      const softDenied = (res: Response) =>
        res.status === 402 || res.status === 403;

      if (!booksRes.ok && !softDenied(booksRes)) {
        const body = await readJson(booksRes);
        throw new Error(body?.error || "Failed to load portfolio");
      }

      const [booksBody, followsBody, slipBody, posBody] = await Promise.all([
        booksRes.ok ? booksRes.json() : Promise.resolve({}),
        followsRes.ok ? followsRes.json() : Promise.resolve({ follows: [] }),
        slipRes.ok ? slipRes.json() : Promise.resolve({ items: [] }),
        posRes.ok ? posRes.json() : Promise.resolve({ positions: [] }),
      ]);

      setBookmakers(booksBody.bookmakers ?? []);
      setFollows(followsBody.follows ?? []);
      setSlipItems(slipBody.items ?? []);
      setPositions(posBody.positions ?? []);
      setReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load portfolio");
      setReady(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Recover from a stuck dialog scroll lock (e.g. interrupted sheet unmount / HMR).
    resetBodyScrollLock();
    void refresh();
    return () => {
      resetBodyScrollLock();
    };
  }, [refresh]);

  useEffect(() => {
    function onFocus() {
      void refresh();
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const followMatch = useCallback(
    async (input: FollowMatchInput) => {
      const res = await fetch("/api/portfolio/follows", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = await readJson(res);
      if (!res.ok) {
        setError(body?.error || "Failed to follow");
        return false;
      }
      setFollows((prev) => {
        const next = prev.filter((f) => f.matchSmId !== body.follow.matchSmId);
        return [...next, body.follow];
      });
      return true;
    },
    []
  );

  const unfollowMatch = useCallback(async (matchSmId: number) => {
    const res = await fetch(`/api/portfolio/follows?matchSmId=${matchSmId}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (!res.ok && res.status !== 404) {
      const body = await readJson(res);
      setError(body?.error || "Failed to unfollow");
      return false;
    }
    setFollows((prev) => prev.filter((f) => f.matchSmId !== matchSmId));
    return true;
  }, []);

  const addToSlip = useCallback(async (input: AddSlipInput) => {
    const payload = {
      ...input,
      bookmakerKey: input.bookmakerKey ?? DEFAULT_BOOKMAKER_KEY,
      stake: input.stake ?? DEFAULT_STAKE_EUROS,
    };
    const res = await fetch("/api/portfolio/slip/items", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await readJson(res);
    if (!res.ok) {
      setError(body?.error || "Failed to add to slip");
      return false;
    }
    setSlipItems((prev) => {
      const without = prev.filter(
        (i) => !(i.matchSmId === body.item.matchSmId && i.rowId === body.item.rowId)
      );
      return [body.item, ...without];
    });
    // Keep the match starred on upcoming/live cards as soon as an event is added.
    setFollows((prev) => {
      if (prev.some((f) => f.matchSmId === body.item.matchSmId)) return prev;
      return [
        ...prev,
        {
          id: `local-follow-${body.item.matchSmId}`,
          matchSmId: body.item.matchSmId,
          leagueSmId: body.item.leagueSmId,
          homeTeamName: body.item.homeTeamName,
          awayTeamName: body.item.awayTeamName,
          kickoffAt: body.item.kickoffAt,
          source: body.item.source,
          createdAt: new Date().toISOString(),
        },
      ];
    });
    setCartOpen(true);
    return true;
  }, []);

  const updateSlipItem = useCallback(
    async (
      id: string,
      patch: Partial<Pick<PortfolioSlipItem, "bookOdds" | "stake" | "bookmakerKey">>
    ) => {
      // Patch by id only. A full match/row upsert can recreate a slip line after
      // commit deleted it, which then becomes a second portfolio position.
      const res = await fetch(`/api/portfolio/slip/items/${id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.status === 404) {
        // Already committed/removed - ignore late blur saves.
        setSlipItems((prev) => prev.filter((i) => i.id !== id));
        return true;
      }
      const body = await readJson(res);
      if (!res.ok) {
        setError(body?.error || "Failed to update slip");
        return false;
      }
      setSlipItems((prev) => prev.map((i) => (i.id === id ? body.item : i)));
      return true;
    },
    []
  );

  const removeSlipItem = useCallback(async (id: string) => {
    const res = await fetch(`/api/portfolio/slip/items/${id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (!res.ok && res.status !== 404) {
      const body = await readJson(res);
      setError(body?.error || "Failed to remove line");
      return false;
    }
    setSlipItems((prev) => prev.filter((i) => i.id !== id));
    return true;
  }, []);

  const clearSlip = useCallback(async () => {
    const res = await fetch("/api/portfolio/slip", {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (!res.ok) {
      const body = await readJson(res);
      setError(body?.error || "Failed to clear slip");
      return false;
    }
    setSlipItems([]);
    return true;
  }, []);

  const commitSlip = useCallback(
    async (
      lines?: Array<{
        id: string;
        stake?: number;
        bookOdds?: number;
        bookmakerKey?: string;
      }>
    ) => {
      const res = await fetch("/api/portfolio/positions/commit", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lines?.length ? { lines } : {}),
      });
      const body = await readJson(res);
      if (!res.ok) {
        setError(body?.error || "Failed to commit slip");
        return false;
      }
      setSlipItems([]);
      setPositions((prev) => [...(body.positions ?? []), ...prev]);
      await refresh();
      setCartOpen(false);
      return true;
    },
    [refresh]
  );

  const updatePosition = useCallback(
    async (
      id: string,
      patch: Partial<Pick<PortfolioPosition, "bookOdds" | "stake" | "bookmakerKey">>
    ) => {
      const res = await fetch(`/api/portfolio/positions/${id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = await readJson(res);
      if (!res.ok) {
        setError(body?.error || "Failed to update position");
        return null;
      }
      const position = body.position as PortfolioPosition;
      setPositions((prev) => prev.map((p) => (p.id === id ? position : p)));
      return position;
    },
    []
  );

  const archivePosition = useCallback(async (id: string) => {
    const res = await fetch(`/api/portfolio/positions/${id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const body = await readJson(res);
    if (!res.ok) {
      setError(body?.error || "Failed to archive");
      return false;
    }
    setPositions((prev) => prev.filter((p) => p.id !== id));
    return true;
  }, []);

  const restorePosition = useCallback(async (id: string) => {
    const res = await fetch(`/api/portfolio/positions/${id}/restore`, {
      method: "POST",
      credentials: "same-origin",
    });
    const body = await readJson(res);
    if (!res.ok) {
      setError(body?.error || "Failed to restore");
      return false;
    }
    await refresh();
    return true;
  }, [refresh]);

  const addCustomBookmaker = useCallback(async (label: string) => {
    const res = await fetch("/api/portfolio/bookmakers", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    });
    const body = await readJson(res);
    if (!res.ok) {
      setError(body?.error || "Failed to add bookmaker");
      return false;
    }
    setBookmakers((prev) => [...prev, body.bookmaker]);
    return true;
  }, []);

  const patchBookmaker = useCallback(
    async (id: string, patch: { isEnabled?: boolean; label?: string }) => {
      const res = await fetch(`/api/portfolio/bookmakers/${id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = await readJson(res);
      if (!res.ok) {
        setError(body?.error || "Failed to update bookmaker");
        return false;
      }
      setBookmakers((prev) =>
        prev.map((b) => (b.id === id ? body.bookmaker : b))
      );
      return true;
    },
    []
  );

  const deleteCustomBookmaker = useCallback(async (id: string) => {
    const res = await fetch(`/api/portfolio/bookmakers/${id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (!res.ok) {
      const body = await readJson(res);
      setError(body?.error || "Failed to delete bookmaker");
      return false;
    }
    setBookmakers((prev) => prev.filter((b) => b.id !== id));
    return true;
  }, []);

  const followedMatchIds = useMemo(() => {
    const ids = new Set(follows.map((f) => f.matchSmId));
    for (const item of slipItems) ids.add(item.matchSmId);
    for (const pos of positions) {
      if (pos.status !== "archived") ids.add(pos.matchSmId);
    }
    return ids;
  }, [follows, slipItems, positions]);

  const enabledBookmakers = useMemo(
    () => bookmakers.filter((b) => b.isEnabled),
    [bookmakers]
  );

  const value = useMemo<PortfolioContextValue>(
    () => ({
      ready,
      loading,
      error,
      bookmakers,
      enabledBookmakers,
      follows,
      followedMatchIds,
      slipItems,
      positions,
      cartOpen,
      setCartOpen,
      refresh,
      followMatch,
      unfollowMatch,
      addToSlip,
      updateSlipItem,
      removeSlipItem,
      clearSlip,
      commitSlip,
      updatePosition,
      archivePosition,
      restorePosition,
      addCustomBookmaker,
      patchBookmaker,
      deleteCustomBookmaker,
    }),
    [
      ready,
      loading,
      error,
      bookmakers,
      enabledBookmakers,
      follows,
      followedMatchIds,
      slipItems,
      positions,
      cartOpen,
      refresh,
      followMatch,
      unfollowMatch,
      addToSlip,
      updateSlipItem,
      removeSlipItem,
      clearSlip,
      commitSlip,
      updatePosition,
      archivePosition,
      restorePosition,
      addCustomBookmaker,
      patchBookmaker,
      deleteCustomBookmaker,
    ]
  );

  return (
    <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>
  );
}

export function usePortfolio(): PortfolioContextValue {
  const ctx = useContext(PortfolioContext);
  if (!ctx) {
    throw new Error("usePortfolio must be used within PortfolioProvider");
  }
  return ctx;
}

export function usePortfolioOptional(): PortfolioContextValue | null {
  return useContext(PortfolioContext);
}
