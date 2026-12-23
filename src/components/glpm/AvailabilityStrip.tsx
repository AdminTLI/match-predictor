"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { InjuryIcon } from "@/components/glpm/InjuryIcon";

type AvailabilityResponse = {
  home?: { injuryIcon: boolean; statusLabel: string; teamName: string; teamSmId: number };
  away?: { injuryIcon: boolean; statusLabel: string; teamName: string; teamSmId: number };
};

export function AvailabilityStrip({
  homeTeamId,
  awayTeamId,
}: {
  homeTeamId: string;
  awayTeamId: string;
  seasonId?: string;
}) {
  const [data, setData] = useState<AvailabilityResponse | null>(null);

  useEffect(() => {
    if (!homeTeamId || !awayTeamId) return;
    const ac = new AbortController();
    fetch(`/api/glpm/availability?homeTeamSmId=${homeTeamId}&awayTeamSmId=${awayTeamId}`, {
      signal: ac.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => setData(json))
      .catch(() => setData(null));
    return () => ac.abort();
  }, [homeTeamId, awayTeamId]);

  if (!data?.home || !data?.away) return null;

  return (
    <div className="flex flex-wrap gap-4 text-sm">
      <Link href={`/teams/${data.home.teamSmId}`} className="underline-offset-2 hover:underline">
        {data.home.teamName}
        <InjuryIcon show={data.home.injuryIcon} />
        <span className="type-meta ml-2">{data.home.statusLabel}</span>
      </Link>
      <Link href={`/teams/${data.away.teamSmId}`} className="underline-offset-2 hover:underline">
        {data.away.teamName}
        <InjuryIcon show={data.away.injuryIcon} />
        <span className="type-meta ml-2">{data.away.statusLabel}</span>
      </Link>
    </div>
  );
}
