"use client";

import { useCallback, useEffect, useState } from "react";
import type { BillingMeResponse } from "@/components/billing/types";

export function useBillingMe() {
  const [data, setData] = useState<BillingMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/billing/me", { credentials: "same-origin" });
      if (res.status === 401) {
        setData(null);
        setError(null);
        return;
      }
      const json = (await res.json()) as BillingMeResponse;
      if (!res.ok) {
        setError(json.error || "Unable to load billing");
        setData(null);
        return;
      }
      setData(json);
      setError(null);
    } catch {
      setError("Unable to load billing");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}
