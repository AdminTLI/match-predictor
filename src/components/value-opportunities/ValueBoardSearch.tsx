"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { ValueBoardRow } from "@/lib/value-opportunities/board-load";
import { formatValueAction, type ValueAction } from "@/lib/value-opportunities/value-action";

export type BoardSearchKind =
  | "date"
  | "match"
  | "market"
  | "family"
  | "league"
  | "action"
  | "text";

export type BoardSearchToken = {
  id: string;
  kind: BoardSearchKind;
  label: string;
  /** Opaque match value used by `rowMatchesSearchToken`. */
  value: string;
};

type Suggestion = BoardSearchToken & {
  group: string;
  count: number;
};

const KIND_GROUP: Record<BoardSearchKind, string> = {
  date: "Date",
  match: "Match",
  market: "Market",
  family: "Family",
  league: "League",
  action: "Action",
  text: "Text",
};

const KIND_ORDER: BoardSearchKind[] = [
  "match",
  "market",
  "date",
  "family",
  "league",
  "action",
  "text",
];

function dateKey(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function dateLabel(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "-";
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function normalize(s: string): string {
  return s.trim().toLowerCase();
}

function includesQuery(haystack: string, query: string): boolean {
  if (!query) return true;
  return normalize(haystack).includes(query);
}

export function rowMatchesSearchToken(
  row: ValueBoardRow,
  token: BoardSearchToken
): boolean {
  switch (token.kind) {
    case "date":
      return dateKey(row.kickoffAt) === token.value;
    case "match":
      return String(row.matchSmId) === token.value;
    case "market":
      return row.market === token.value;
    case "family":
      return row.family === token.value;
    case "league":
      return String(row.leagueSmId) === token.value;
    case "action":
      return (row.action?.action ?? "pass") === token.value;
    case "text": {
      const q = normalize(token.value);
      if (!q) return true;
      const blob = [
        dateLabel(row.kickoffAt),
        dateKey(row.kickoffAt) ?? "",
        row.homeTeam,
        row.awayTeam,
        `${row.homeTeam} vs ${row.awayTeam}`,
        row.market,
        row.family,
        row.leagueName,
        row.action?.label ?? formatValueAction(row.action?.action ?? "pass"),
      ]
        .join(" ")
        .toLowerCase();
      return blob.includes(q);
    }
  }
}

function buildSuggestionIndex(rows: ValueBoardRow[]): Suggestion[] {
  const dates = new Map<string, { label: string; count: number }>();
  const matches = new Map<
    string,
    { label: string; count: number; matchSmId: number }
  >();
  const markets = new Map<string, number>();
  const families = new Map<string, number>();
  const leagues = new Map<string, { label: string; count: number }>();
  const actions = new Map<ValueAction, number>();

  for (const row of rows) {
    const dk = dateKey(row.kickoffAt);
    if (dk) {
      const prev = dates.get(dk);
      dates.set(dk, {
        label: dateLabel(row.kickoffAt),
        count: (prev?.count ?? 0) + 1,
      });
    }

    const matchLabel = `${row.homeTeam} vs ${row.awayTeam}`;
    const matchKey = String(row.matchSmId);
    const prevMatch = matches.get(matchKey);
    matches.set(matchKey, {
      label: matchLabel,
      matchSmId: row.matchSmId,
      count: (prevMatch?.count ?? 0) + 1,
    });

    markets.set(row.market, (markets.get(row.market) ?? 0) + 1);
    families.set(row.family, (families.get(row.family) ?? 0) + 1);

    const leagueKey = String(row.leagueSmId);
    const prevLeague = leagues.get(leagueKey);
    leagues.set(leagueKey, {
      label: row.leagueName,
      count: (prevLeague?.count ?? 0) + 1,
    });

    const action = row.action?.action ?? "pass";
    actions.set(action, (actions.get(action) ?? 0) + 1);
  }

  const out: Suggestion[] = [];

  for (const [value, meta] of dates) {
    out.push({
      id: `date:${value}`,
      kind: "date",
      label: meta.label,
      value,
      group: KIND_GROUP.date,
      count: meta.count,
    });
  }
  for (const [value, meta] of matches) {
    out.push({
      id: `match:${value}`,
      kind: "match",
      label: meta.label,
      value,
      group: KIND_GROUP.match,
      count: meta.count,
    });
  }
  for (const [value, count] of markets) {
    out.push({
      id: `market:${value}`,
      kind: "market",
      label: value,
      value,
      group: KIND_GROUP.market,
      count,
    });
  }
  for (const [value, count] of families) {
    out.push({
      id: `family:${value}`,
      kind: "family",
      label: value,
      value,
      group: KIND_GROUP.family,
      count,
    });
  }
  for (const [value, meta] of leagues) {
    out.push({
      id: `league:${value}`,
      kind: "league",
      label: meta.label,
      value,
      group: KIND_GROUP.league,
      count: meta.count,
    });
  }
  for (const [value, count] of actions) {
    out.push({
      id: `action:${value}`,
      kind: "action",
      label: formatValueAction(value),
      value,
      group: KIND_GROUP.action,
      count,
    });
  }

  return out.sort((a, b) => {
    const ka = KIND_ORDER.indexOf(a.kind);
    const kb = KIND_ORDER.indexOf(b.kind);
    if (ka !== kb) return ka - kb;
    if (b.count !== a.count) return b.count - a.count;
    return a.label.localeCompare(b.label);
  });
}

export function ValueBoardSearch({
  rows,
  selected,
  onChange,
}: {
  rows: ValueBoardRow[];
  selected: BoardSearchToken[];
  onChange: (next: BoardSearchToken[]) => void;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const catalog = useMemo(() => buildSuggestionIndex(rows), [rows]);
  const selectedIds = useMemo(
    () => new Set(selected.map((t) => t.id)),
    [selected]
  );

  const suggestions = useMemo(() => {
    const q = normalize(query);
    const filtered = catalog.filter((s) => {
      if (selectedIds.has(s.id)) return false;
      if (!q) return true;
      return (
        includesQuery(s.label, q) ||
        includesQuery(s.group, q) ||
        includesQuery(s.value, q)
      );
    });

    const capped: Suggestion[] = [];
    const perKind = new Map<BoardSearchKind, number>();
    for (const s of filtered) {
      const n = perKind.get(s.kind) ?? 0;
      if (n >= 8) continue;
      perKind.set(s.kind, n + 1);
      capped.push(s);
      if (capped.length >= 24) break;
    }

    if (q.length >= 2) {
      capped.push({
        id: `text:${q}`,
        kind: "text",
        label: `Contains “${query.trim()}”`,
        value: query.trim(),
        group: KIND_GROUP.text,
        count: rows.filter((r) =>
          rowMatchesSearchToken(r, {
            id: `text:${q}`,
            kind: "text",
            label: query.trim(),
            value: query.trim(),
          })
        ).length,
      });
    }

    return capped;
  }, [catalog, query, rows, selectedIds]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    function onDocPointer(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocPointer);
    return () => document.removeEventListener("mousedown", onDocPointer);
  }, []);

  const addToken = (token: BoardSearchToken) => {
    if (selectedIds.has(token.id)) return;
    onChange([...selected, token]);
    setQuery("");
    setOpen(false);
    inputRef.current?.focus();
  };

  const removeToken = (id: string) => {
    onChange(selected.filter((t) => t.id !== id));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => Math.min(i + 1, Math.max(suggestions.length - 1, 0)));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const pick = suggestions[activeIndex];
      if (pick) {
        addToken({
          id: pick.id,
          kind: pick.kind,
          label: pick.label,
          value: pick.value,
        });
      }
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (e.key === "Backspace" && !query && selected.length) {
      removeToken(selected[selected.length - 1]!.id);
    }
  };

  return (
    <div ref={rootRef} className="relative z-40 space-y-2">
      <label className="type-meta font-semibold uppercase tracking-wide text-muted">
        Search board
      </label>
      <div className="rounded-2xl border border-glass-border bg-background px-3 py-2 focus-within:ring-2 focus-within:ring-primary/30">
        <div className="flex flex-wrap items-center gap-1.5">
          {selected.map((token) => (
            <button
              key={token.id}
              type="button"
              onClick={() => removeToken(token.id)}
              className="inline-flex max-w-full items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-xs font-semibold text-primary"
              title="Remove filter"
            >
              <span className="truncate">
                <span className="opacity-70">{KIND_GROUP[token.kind]} · </span>
                {token.label}
              </span>
              <span aria-hidden>×</span>
            </button>
          ))}
          <input
            ref={inputRef}
            type="search"
            value={query}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && suggestions[activeIndex]
                ? `${listId}-${activeIndex}`
                : undefined
            }
            placeholder={
              selected.length
                ? "Add another date, match, market…"
                : "Search by date, match, market, league…"
            }
            className="min-w-0 flex-1 border-0 bg-transparent px-1 py-1.5 text-sm text-foreground outline-none placeholder:text-muted sm:min-w-[12rem]"
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
          />
          {selected.length ? (
            <button
              type="button"
              className="rounded-md px-2 py-1 text-xs font-medium text-muted hover:text-foreground"
              onClick={() => onChange([])}
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {open && suggestions.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-72 w-full overflow-auto rounded-2xl border border-glass-border bg-background py-1 shadow-lg"
        >
          {suggestions.map((s, idx) => {
            const active = idx === activeIndex;
            return (
              <li key={s.id} role="presentation">
                <button
                  type="button"
                  id={`${listId}-${idx}`}
                  role="option"
                  aria-selected={active}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition ${
                    active ? "bg-primary/10 text-foreground" : "hover:bg-surface/70"
                  }`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() =>
                    addToken({
                      id: s.id,
                      kind: s.kind,
                      label: s.label,
                      value: s.value,
                    })
                  }
                >
                  <span className="min-w-0 truncate">
                    <span className="type-meta mr-2 font-semibold uppercase tracking-wide text-muted">
                      {s.group}
                    </span>
                    {s.label}
                  </span>
                  <span className="shrink-0 type-meta tabular-nums text-muted">
                    {s.count}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
