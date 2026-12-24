"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHero } from "@/components/match-predictor/PageHero";
import { HomeLeagueTabs } from "@/components/glpm/HomeLeagueTabs";

type DirectoryPayload = {
  competitions: Array<{ smId: number; name: string; areaName: string | null }>;
  competitionId: number | null;
  seasonId: number | null;
  seasonName: string | null;
  clubs: Array<{
    smId: number;
    name: string;
    slug: string;
    href: string;
    logoUrl: string;
    rank: number | null;
    points: number | null;
    played: number | null;
    form: Array<"W" | "D" | "L">;
  }>;
};

function FormDots({ form }: { form: Array<"W" | "D" | "L"> }) {
  if (!form.length) return <span className="text-muted">-</span>;
  return (
    <span className="inline-flex gap-0.5" aria-label={`Form ${form.join(" ")}`}>
      {form.map((r, i) => (
        <span
          key={`${r}-${i}`}
          className={`inline-flex h-4 w-4 items-center justify-center rounded-sm text-[9px] font-bold text-white ${
            r === "W" ? "bg-emerald-600" : r === "D" ? "bg-slate-400 dark:bg-slate-500" : "bg-rose-600"
          }`}
        >
          {r}
        </span>
      ))}
    </span>
  );
}

function ClubCrest({ name, src }: { name: string; src: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground/8 text-sm font-semibold">
        {name.slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={40}
      height={40}
      className="h-10 w-10 object-contain"
      onError={() => setBroken(true)}
    />
  );
}

export function TeamsDirectoryClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const competitionId = searchParams.get("competitionId") ?? "";
  const [query, setQuery] = useState("");
  const [data, setData] = useState<DirectoryPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (competitionId) qs.set("competitionId", competitionId);
    fetch(`/api/glpm/teams-directory?${qs.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Unable to load teams");
        setData(json);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load teams"));
  }, [competitionId]);

  const clubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!data) return [];
    if (!q) return data.clubs;
    return data.clubs.filter((club) => club.name.toLowerCase().includes(q));
  }, [data, query]);

  const tabs = (data?.competitions ?? []).map((c) => ({ id: String(c.smId), label: c.name }));
  const activeId = competitionId || String(data?.competitionId ?? "");

  if (error) return <p className="text-sm text-rose-600">{error}</p>;

  return (
    <div className="space-y-6">
      <PageHero
        eyebrow="Clubs"
        title="Teams"
        description="Browse each league, then open a club for fixtures, lineups, availability, and season performance."
      />
      {tabs.length ? (
        <HomeLeagueTabs
          leagues={tabs}
          activeId={activeId}
          ariaLabel="League"
          onSelect={(id) => {
            const params = new URLSearchParams(searchParams.toString());
            params.set("competitionId", id);
            router.replace(`/teams?${params.toString()}`);
          }}
        />
      ) : null}
      <label className="block max-w-sm space-y-1.5">
        <span className="type-meta font-semibold uppercase tracking-wide">Search</span>
        <input
          className="w-full rounded-xl border border-glass-border bg-background px-3 py-2.5 text-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a club"
        />
      </label>
      {!data ? (
        <p className="type-meta">Loading clubs...</p>
      ) : !clubs.length ? (
        <p className="type-meta">No clubs match this league or search.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {clubs.map((club) => (
            <li key={club.smId}>
              <Link
                href={club.href}
                className="liquid-glass-panel flex items-center gap-3 rounded-2xl p-4 transition hover:border-primary/40"
              >
                <ClubCrest name={club.name} src={club.logoUrl} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">{club.name}</p>
                  <p className="type-meta mt-0.5">
                    {club.rank != null ? `Rank ${club.rank}` : "Rank -"}
                    {" · "}
                    {club.points != null ? `${club.points} pts` : "Pts -"}
                    {club.played != null ? ` · ${club.played} played` : ""}
                  </p>
                </div>
                <FormDots form={club.form} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data?.seasonName ? <p className="type-meta">{data.seasonName}</p> : null}
    </div>
  );
}
