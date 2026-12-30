"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { BillingMeResponse } from "@/components/billing/types";

type BillingMeState = {
  data: BillingMeResponse | null;
  loading: boolean;
  error: string | null;
};

/** A component mounting within this window reuses the last response. */
const FRESH_MS = 30_000;

const INITIAL: BillingMeState = { data: null, loading: true, error: null };

// One store per tab: the nav, banners and page widgets all read the same
// response instead of each calling the endpoint.
let state = INITIAL;
let loadedAt = 0;
let inFlight: Promise<void> | null = null;
let generation = 0;
const listeners = new Set<() => void>();

function setState(next: BillingMeState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function fetchBillingMe(): Promise<BillingMeState> {
  try {
    const res = await fetch("/api/billing/me", { credentials: "same-origin" });
    if (res.status === 401) return { data: null, loading: false, error: null };
    const json = (await res.json()) as BillingMeResponse;
    if (!res.ok) {
      return { data: null, loading: false, error: json.error || "Unable to load billing" };
    }
    return { data: json, loading: false, error: null };
  } catch {
    return { data: null, loading: false, error: "Unable to load billing" };
  }
}

/** Always refetches, and updates every component using the hook. */
function refresh(): Promise<void> {
  const current = ++generation;
  const request = fetchBillingMe().then((next) => {
    // A newer refresh or a sign-out replaced this request.
    if (current !== generation) return;
    loadedAt = next.data ? Date.now() : 0;
    inFlight = null;
    setState(next);
  });
  inFlight = request;
  return request;
}

/** Drop the signed-in user's plan data, for example on sign-out. */
export function clearBillingMe() {
  generation += 1;
  loadedAt = 0;
  inFlight = null;
  setState({ data: null, loading: false, error: null });
}

export function useBillingMe() {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL
  );

  useEffect(() => {
    if (inFlight || Date.now() - loadedAt < FRESH_MS) return;
    void refresh();
  }, []);

  return { ...snapshot, refresh };
}
