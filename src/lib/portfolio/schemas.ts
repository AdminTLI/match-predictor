import { DEFAULT_BOOKMAKER_KEY, DEFAULT_STAKE_EUROS } from "@/lib/portfolio/bookmakers";

export type ParseOk<T> = { ok: true; data: T };
export type ParseErr = { ok: false; error: string };

function asRecord(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  return body as Record<string, unknown>;
}

function readNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    // Accept EU-style decimals ("2,50") as well as "2.50".
    const n = Number(value.trim().replace(",", "."));
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t.length ? t : null;
}

function readOptionalString(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const t = value.trim();
  if (!t) return null;
  return t.slice(0, max);
}

function readOptionalInt(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const n = readNumber(value);
  if (n == null || !Number.isInteger(n) || n <= 0) return null;
  return n;
}

export function parsePositiveOdds(value: unknown): number | null {
  const n = readNumber(value);
  if (n == null || n <= 1 || n > 1000) return null;
  return n;
}

export function parsePositiveStake(value: unknown): number | null {
  const n = readNumber(value);
  if (n == null || n <= 0 || n > 1_000_000) return null;
  return n;
}

export type SlipItemUpsert = {
  matchSmId: number;
  leagueSmId: number | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  kickoffAt: string | null;
  rowId: string;
  marketLabel: string;
  family: string | null;
  marketKey: string | null;
  bookmakerKey: string;
  bookOdds: number;
  stake: number;
  modelProb: number | null;
  fairOdds: number | null;
  source: string;
};

export function parseSlipItemUpsert(body: unknown): ParseOk<SlipItemUpsert> | ParseErr {
  const r = asRecord(body);
  if (!r) return { ok: false, error: "Invalid body" };

  const matchSmId = readNumber(r.matchSmId);
  if (matchSmId == null || !Number.isInteger(matchSmId) || matchSmId <= 0) {
    return { ok: false, error: "matchSmId is required" };
  }

  const rowId = readString(r.rowId);
  const marketLabel = readString(r.marketLabel);
  if (!rowId || rowId.length > 80) return { ok: false, error: "rowId is required" };
  if (!marketLabel || marketLabel.length > 120) {
    return { ok: false, error: "marketLabel is required" };
  }

  const bookOdds = parsePositiveOdds(r.bookOdds);
  if (bookOdds == null) return { ok: false, error: "bookOdds must be > 1" };

  const stake =
    r.stake === undefined || r.stake === null
      ? DEFAULT_STAKE_EUROS
      : parsePositiveStake(r.stake);
  if (stake == null) return { ok: false, error: "stake must be > 0" };

  const bookmakerKey =
    readString(r.bookmakerKey)?.slice(0, 80) ?? DEFAULT_BOOKMAKER_KEY;

  let modelProb: number | null = null;
  if (r.modelProb != null) {
    const p = readNumber(r.modelProb);
    if (p == null || p < 0 || p > 1) return { ok: false, error: "modelProb invalid" };
    modelProb = p;
  }

  let fairOdds: number | null = null;
  if (r.fairOdds != null) {
    fairOdds = parsePositiveOdds(r.fairOdds);
    if (fairOdds == null) return { ok: false, error: "fairOdds invalid" };
  }

  return {
    ok: true,
    data: {
      matchSmId,
      leagueSmId: readOptionalInt(r.leagueSmId) ?? null,
      homeTeamName: readOptionalString(r.homeTeamName, 120) ?? null,
      awayTeamName: readOptionalString(r.awayTeamName, 120) ?? null,
      kickoffAt: normalizeKickoff(readOptionalString(r.kickoffAt, 64) ?? null),
      rowId,
      marketLabel,
      family: readOptionalString(r.family, 80) ?? null,
      marketKey: readOptionalString(r.marketKey, 120) ?? null,
      bookmakerKey,
      bookOdds,
      stake,
      modelProb,
      fairOdds,
      source: readString(r.source)?.slice(0, 40) ?? "glpm",
    },
  };
}

function normalizeKickoff(value: string | null): string | null {
  if (!value) return null;
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return null;
  return new Date(t).toISOString();
}

export type FollowUpsert = {
  matchSmId: number;
  leagueSmId: number | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  kickoffAt: string | null;
  source: string;
};

export function parseFollowUpsert(body: unknown): ParseOk<FollowUpsert> | ParseErr {
  const r = asRecord(body);
  if (!r) return { ok: false, error: "Invalid body" };
  const matchSmId = readNumber(r.matchSmId);
  if (matchSmId == null || !Number.isInteger(matchSmId) || matchSmId <= 0) {
    return { ok: false, error: "matchSmId is required" };
  }
  return {
    ok: true,
    data: {
      matchSmId,
      leagueSmId: readOptionalInt(r.leagueSmId) ?? null,
      homeTeamName: readOptionalString(r.homeTeamName, 120) ?? null,
      awayTeamName: readOptionalString(r.awayTeamName, 120) ?? null,
      kickoffAt: normalizeKickoff(readOptionalString(r.kickoffAt, 64) ?? null),
      source: readString(r.source)?.slice(0, 40) ?? "glpm",
    },
  };
}

export function parseCustomBookmaker(
  body: unknown
): ParseOk<{ label: string }> | ParseErr {
  const r = asRecord(body);
  if (!r) return { ok: false, error: "Invalid body" };
  const label = readString(r.label);
  if (!label || label.length > 60) return { ok: false, error: "label is required" };
  return { ok: true, data: { label } };
}

export function parsePatchBookmaker(
  body: unknown
): ParseOk<{ label?: string; isEnabled?: boolean; sortOrder?: number }> | ParseErr {
  const r = asRecord(body);
  if (!r) return { ok: false, error: "Invalid body" };
  const out: { label?: string; isEnabled?: boolean; sortOrder?: number } = {};
  if (r.label !== undefined) {
    const label = readString(r.label);
    if (!label || label.length > 60) return { ok: false, error: "label invalid" };
    out.label = label;
  }
  if (r.isEnabled !== undefined) {
    if (typeof r.isEnabled !== "boolean") return { ok: false, error: "isEnabled invalid" };
    out.isEnabled = r.isEnabled;
  }
  if (r.sortOrder !== undefined) {
    const n = readNumber(r.sortOrder);
    if (n == null || !Number.isInteger(n) || n < 0 || n > 10_000) {
      return { ok: false, error: "sortOrder invalid" };
    }
    out.sortOrder = n;
  }
  return { ok: true, data: out };
}

export type CommitSlipLineOverride = {
  id: string;
  stake?: number;
  bookOdds?: number;
  bookmakerKey?: string;
};

export type CommitSlipInput = {
  itemIds?: string[];
  /** Final stake/odds/book from the bet slip UI - applied atomically at commit. */
  lines?: CommitSlipLineOverride[];
};

export function parseCommitSlip(body: unknown): ParseOk<CommitSlipInput> | ParseErr {
  if (body == null) return { ok: true, data: {} };
  const r = asRecord(body);
  if (!r) return { ok: false, error: "Invalid body" };

  const out: CommitSlipInput = {};

  if (r.itemIds !== undefined) {
    if (!Array.isArray(r.itemIds)) return { ok: false, error: "itemIds invalid" };
    const itemIds: string[] = [];
    for (const id of r.itemIds) {
      if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
        return { ok: false, error: "itemIds invalid" };
      }
      itemIds.push(id);
    }
    out.itemIds = itemIds;
  }

  if (r.lines !== undefined) {
    if (!Array.isArray(r.lines)) return { ok: false, error: "lines invalid" };
    const lines: CommitSlipLineOverride[] = [];
    for (const raw of r.lines) {
      const line = asRecord(raw);
      if (!line) return { ok: false, error: "lines invalid" };
      const id = readString(line.id);
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
        return { ok: false, error: "lines invalid" };
      }
      const entry: CommitSlipLineOverride = { id };
      if (line.stake !== undefined) {
        const stake = parsePositiveStake(line.stake);
        if (stake == null) return { ok: false, error: "stake must be > 0" };
        entry.stake = stake;
      }
      if (line.bookOdds !== undefined) {
        const bookOdds = parsePositiveOdds(line.bookOdds);
        if (bookOdds == null) return { ok: false, error: "bookOdds must be > 1" };
        entry.bookOdds = bookOdds;
      }
      if (line.bookmakerKey !== undefined) {
        const bookmakerKey = readString(line.bookmakerKey)?.slice(0, 80);
        if (!bookmakerKey) return { ok: false, error: "bookmakerKey invalid" };
        entry.bookmakerKey = bookmakerKey;
      }
      lines.push(entry);
    }
    out.lines = lines;
  }

  return { ok: true, data: out };
}
