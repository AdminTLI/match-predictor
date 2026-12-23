/**
 * SportMonks Football API v3 client.
 * Base: https://api.sportmonks.com/v3/football
 * Auth: SPORTMONKS_API_TOKEN (api_token query or Authorization header)
 *
 * Fixture includes for SportMonks Starter + xG Basic (see {@link PLAN_FIXTURE_INCLUDE}).
 */

import type {
  SmApiResponse,
  SmCoach,
  SmFixture,
  SmPagination,
  SmPlayer,
  SmTeam,
  SmXgFixtureRow,
} from "./types";
import { chunkIds, DEFAULT_GLPM_LEAGUE_IDS } from "./constants";

export {
  SM_LEAGUE,
  SM_SEASON_2026_27,
  DEFAULT_GLPM_LEAGUE_IDS,
  DEFAULT_GLPM_SEASON_IDS_2026_27,
  parseIdList,
  chunkIds,
} from "./constants";

/** Full player profile includes (monthly sync). Some may 403 on lower plans — client falls back. */
export const PLAN_PLAYER_INCLUDE = [
  "country",
  "city",
  "nationality",
  "teams",
  "statistics",
  "position",
  "detailedPosition",
  "lineups",
  "latest",
  "trophies",
  "metadata",
  "transfers",
  "pendingTransfers",
  "sport",
].join(";");

export const PLAN_PLAYER_INCLUDE_MINIMAL = ["country", "nationality", "teams", "position"].join(";");

const DEFAULT_BASE = "https://api.sportmonks.com/v3/football";

/**
 * Fixture includes for SportMonks Starter + xG Basic.
 * `xGFixture` is often empty even with xG Basic; prefer {@link SportmonksClient.listExpectedFixtureStats}
 * (`/expected/fixtures`) and {@link attachExpectedXgToFixtures}.
 * lineups.details.type supplies GK counting stats.
 */
export const PLAN_FIXTURE_INCLUDE = [
  "round",
  "stage",
  "group",
  "aggregate",
  "season",
  "coaches",
  "tvStations",
  "venue",
  "state",
  "weatherReport",
  "events",
  "timeline",
  "comments",
  "trends",
  "statistics",
  "periods",
  "lineups",
  "lineups.details.type",
  "lineups.xGLineup",
  "xGFixture",
  "sport",
  "participants",
  "sidelined",
  "sidelined.sideline",
  "sidelined.player",
  "sidelined.type",
  "predictedLineups",
  "referees",
  "formations",
  "scores",
  "metadata",
  "league",
].join(";");

const PLAN_FIXTURE_INCLUDE_SET = new Set(PLAN_FIXTURE_INCLUDE.split(";"));

/** SportMonks sometimes returns next_cursor as a full URL instead of the token. */
export function sportmonksNextCursorToken(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const value = raw.trim();
  if (!value) return undefined;
  if (value.startsWith("http://") || value.startsWith("https://")) {
    try {
      return new URL(value).searchParams.get("cursor") ?? undefined;
    } catch {
      return undefined;
    }
  }
  return value;
}

/** Drop unknown includes; allow nested lineup/events paths and xGFixture. */
export function sanitizeFixtureInclude(include: string): string {
  const parts = include
    .split(";")
    .map((p) => p.trim())
    .filter(
      (p) =>
        p.length > 0 &&
        (PLAN_FIXTURE_INCLUDE_SET.has(p) ||
          p.startsWith("lineups.") ||
          p.startsWith("events.") ||
          p.startsWith("sidelined.") ||
          p === "predictedLineups" ||
          p === "xGFixture")
    );
  return parts.length > 0 ? parts.join(";") : PLAN_FIXTURE_INCLUDE;
}

/** @deprecated Use PLAN_FIXTURE_INCLUDE — kept as alias for older imports. */
export const FIXTURE_INCLUDE_CORE = PLAN_FIXTURE_INCLUDE;

/** @deprecated Use PLAN_FIXTURE_INCLUDE. */
export const DEFAULT_FIXTURE_INCLUDE = PLAN_FIXTURE_INCLUDE;

export type SportmonksClientOptions = {
  apiToken?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  minIntervalMs?: number;
  maxRetries?: number;
  /** Per-request fetch timeout (ms). Default 60s; override with SPORTMONKS_FETCH_TIMEOUT_MS. */
  fetchTimeoutMs?: number;
  /**
   * Bulk backfills: on 429 wait for Retry-After / resets_in_seconds up to 1h
   * instead of capping at 30s (avoids thrashing a ~2000 entities/hour budget).
   * Also enabled via SPORTMONKS_BULK_MODE=1.
   */
  bulkMode?: boolean;
};

const DEFAULT_FETCH_TIMEOUT_MS = 60_000;

function resolveFetchTimeoutMs(opts: SportmonksClientOptions): number {
  if (opts.fetchTimeoutMs != null && Number.isFinite(opts.fetchTimeoutMs)) {
    return Math.max(1_000, opts.fetchTimeoutMs);
  }
  const fromEnv = Number(process.env.SPORTMONKS_FETCH_TIMEOUT_MS);
  if (Number.isFinite(fromEnv) && fromEnv > 0) return Math.max(1_000, fromEnv);
  return DEFAULT_FETCH_TIMEOUT_MS;
}

export class SportmonksApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly path: string,
    public readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "SportmonksApiError";
  }
}

function resolveToken(opts: SportmonksClientOptions): string {
  const token = opts.apiToken ?? process.env.SPORTMONKS_API_TOKEN ?? "";
  if (!token) throw new Error("Missing SPORTMONKS_API_TOKEN");
  return token;
}

export class SportmonksClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;
  private readonly minIntervalMs: number;
  private readonly maxRetries: number;
  private readonly fetchTimeoutMs: number;
  /** When true, honor SportMonks resets_in_seconds on 429 up to 1h (bulk backfills). */
  private readonly bulkMode: boolean;
  private lastRequestAt = 0;

  constructor(opts: SportmonksClientOptions = {}) {
    this.token = resolveToken(opts);
    this.baseUrl = (opts.baseUrl ?? process.env.SPORTMONKS_BASE_URL ?? DEFAULT_BASE).replace(
      /\/$/,
      ""
    );
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.minIntervalMs = opts.minIntervalMs ?? 150;
    this.maxRetries = opts.maxRetries ?? 3;
    this.fetchTimeoutMs = resolveFetchTimeoutMs(opts);
    this.bulkMode =
      opts.bulkMode === true ||
      process.env.SPORTMONKS_BULK_MODE === "1" ||
      process.env.SPORTMONKS_BULK_MODE === "true";
  }

  private async throttle(): Promise<void> {
    const elapsed = Date.now() - this.lastRequestAt;
    if (elapsed < this.minIntervalMs) {
      await new Promise((r) => setTimeout(r, this.minIntervalMs - elapsed));
    }
    this.lastRequestAt = Date.now();
  }

  async get<T = unknown>(
    path: string,
    query?: Record<string, string | number | boolean | undefined>
  ): Promise<T> {
    let attempt = 0;
    while (true) {
      await this.throttle();
      const url = new URL(`${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`);
      url.searchParams.set("api_token", this.token);
      if (query) {
        for (const [k, v] of Object.entries(query)) {
          if (v === undefined) continue;
          url.searchParams.set(k, String(v));
        }
      }
      const timeoutMs = this.fetchTimeoutMs;
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      let res: Response;
      try {
        res = await this.fetchImpl(url.toString(), {
          method: "GET",
          headers: {
            Authorization: this.token,
            Accept: "application/json",
          },
          signal: ac.signal,
        });
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof Error && err.name === "AbortError") {
          throw new SportmonksApiError(
            `SportMonks GET ${path} timed out after ${timeoutMs}ms`,
            408,
            path
          );
        }
        throw err;
      }
      clearTimeout(timer);

      if (res.status === 429 && attempt < this.maxRetries) {
        const retryAfterRaw = Number(res.headers.get("retry-after") ?? "2");
        const maxWaitSec = this.bulkMode ? 3600 : 30;
        // Interactive paths cap at 30s so Pro maxDuration is not burned.
        // Bulk mode honors up to 1h for the ~2000 entities/hour SportMonks budget.
        const retryAfterSec = Math.min(
          maxWaitSec,
          Math.max(1, Number.isFinite(retryAfterRaw) ? retryAfterRaw : 2)
        );
        if (this.bulkMode) {
          console.warn(
            `[sportmonks] 429 on ${path}; waiting ${retryAfterSec}s (bulk mode, attempt ${attempt + 1}/${this.maxRetries})`
          );
        }
        await new Promise((r) => setTimeout(r, retryAfterSec * 1000));
        attempt += 1;
        continue;
      }

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new SportmonksApiError(
          `SportMonks GET ${path} failed (${res.status}): ${body.slice(0, 200)}`,
          res.status,
          path
        );
      }
      return (await res.json()) as T;
    }
  }

  getFixture(id: number, include: string = PLAN_FIXTURE_INCLUDE) {
    return this.get(`/fixtures/${id}`, { include: sanitizeFixtureInclude(include) });
  }

  getFixturesMulti(ids: number[], include: string = PLAN_FIXTURE_INCLUDE) {
    const chunk = ids.slice(0, 50).join(",");
    return this.get<SmApiResponse<SmFixture[]>>(`/fixtures/multi/${chunk}`, {
      include: sanitizeFixtureInclude(include),
    });
  }

  /** All fixtures on a calendar date (SportMonks date), optionally filtered to GLPM leagues. */
  getFixturesByDate(
    dateYmd: string,
    options?: { leagueIds?: number[]; include?: string; maxPages?: number }
  ) {
    const leagueIds = options?.leagueIds ?? DEFAULT_GLPM_LEAGUE_IDS;
    return this.listAllPages<SmFixture>(
      `/fixtures/date/${dateYmd}`,
      {
        include: sanitizeFixtureInclude(options?.include ?? PLAN_FIXTURE_INCLUDE),
        filters: `fixtureLeagues:${leagueIds.join(",")}`,
      },
      { maxPages: options?.maxPages }
    );
  }

  getLeague(id: number, include?: string) {
    return this.get(`/leagues/${id}`, include ? { include } : undefined);
  }

  getSeason(id: number) {
    return this.get(`/seasons/${id}`);
  }

  getSeasonSchedule(seasonId: number) {
    return this.get(`/schedules/seasons/${seasonId}`);
  }

  getTeam(id: number, include?: string) {
    return this.get(`/teams/${id}`, include ? { include } : undefined);
  }

  getTeamSquad(seasonId: number, teamId: number, include = "player;position;detailedPosition") {
    return this.get(`/squads/seasons/${seasonId}/teams/${teamId}`, { include });
  }

  getPlayer(id: number, include?: string) {
    return this.get(`/players/${id}`, include ? { include } : undefined);
  }

  getCoach(id: number) {
    return this.get(`/coaches/${id}`);
  }

  /** Walk cursor-based pages until `has_more` is false. */
  async listAllPages<T>(
    path: string,
    query?: Record<string, string | number | boolean | undefined>,
    options?: { maxPages?: number }
  ): Promise<T[]> {
    const rows: T[] = [];
    let cursor: string | undefined;
    let pages = 0;
    const maxPages = options?.maxPages ?? Infinity;

    while (pages < maxPages) {
      const { per_page: perPageFromQuery, ...queryRest } = query ?? {};
      // SportMonks rejects per_page when a cursor is present.
      const pageQuery: Record<string, string | number | boolean | undefined> = cursor
        ? { ...queryRest, cursor }
        : { ...queryRest, per_page: perPageFromQuery ?? 50 };
      const res = await this.get<SmApiResponse<T[]>>(path, pageQuery);
      const page = Array.isArray(res.data) ? res.data : [];
      // SportMonks sometimes sets has_more with an empty next page — stop early.
      if (!page.length) break;
      rows.push(...page);
      pages += 1;

      const pagination: SmPagination | undefined = res.pagination;
      const next = sportmonksNextCursorToken(pagination?.next_cursor);
      if (!pagination?.has_more || !next) break;
      cursor = next;
    }

    return rows;
  }

  /**
   * Team-level expected metrics (xG Basic / Advanced).
   * Prefer this over fixture `include=xGFixture`, which is often empty on Starter+xG Basic.
   */
  listExpectedFixtureStats(
    query?: Record<string, string | number | boolean | undefined>,
    options?: { maxPages?: number }
  ) {
    return this.listAllPages<SmXgFixtureRow>("/expected/fixtures", query, options);
  }

  /** Player-level expected metrics (xG Basic). Type 5304 is expected goals. */
  listExpectedLineupStats(
    query?: Record<string, string | number | boolean | undefined>,
    options?: { maxPages?: number }
  ) {
    return this.listAllPages<SmXgFixtureRow & { player_id?: number }>(
      "/expected/lineups",
      query,
      options
    );
  }

  async getExpectedLineupStatsByFixtureIds(
    fixtureIds: number[],
    options?: { chunkSize?: number; maxScanPages?: number }
  ): Promise<Array<SmXgFixtureRow & { player_id?: number }>> {
    const unique = [...new Set(fixtureIds.filter((id) => Number.isFinite(id) && id > 0))];
    if (!unique.length) return [];
    const want = new Set(unique);
    const out: Array<SmXgFixtureRow & { player_id?: number }> = [];
    const hits = new Set<number>();
    const take = (row: SmXgFixtureRow & { player_id?: number }) => {
      const fid = Number(row.fixture_id);
      if (!want.has(fid)) return;
      if (Number(row.type_id) !== 5304) return;
      out.push(row);
      hits.add(fid);
    };
    const allHave = () => unique.every((id) => hits.has(id));
    const chunkSize = options?.chunkSize ?? 25;
    for (const chunk of chunkIds(unique, chunkSize)) {
      const res = await this.get<SmApiResponse<Array<SmXgFixtureRow & { player_id?: number }>>>(
        "/expected/lineups",
        { filters: `fixtureIds:${chunk.join(",")}`, per_page: 50 }
      );
      for (const row of Array.isArray(res.data) ? res.data : []) take(row);
    }
    if (allHave()) return out;
    const maxScanPages = options?.maxScanPages ?? 80;
    let cursor: string | undefined;
    for (let pageIdx = 0; pageIdx < maxScanPages; pageIdx += 1) {
      const pageQuery: Record<string, string | number | boolean | undefined> = cursor
        ? { cursor }
        : { per_page: 50 };
      const res = await this.get<SmApiResponse<Array<SmXgFixtureRow & { player_id?: number }>>>(
        "/expected/lineups",
        pageQuery
      );
      const page = Array.isArray(res.data) ? res.data : [];
      if (!page.length) break;
      for (const row of page) take(row);
      if (allHave()) break;
      const next = sportmonksNextCursorToken(res.pagination?.next_cursor);
      if (!res.pagination?.has_more || !next) break;
      cursor = next;
    }
    return out;
  }

  /**
   * Expected rows for specific fixtures.
   *
   * `filters=fixtureIds:…` is unreliable on xG Basic (often returns unrelated
   * recent rows). We still try it first, then scan the global
   * `/expected/fixtures` feed (newest first) until every id has Expected Goals
   * (5304) or `maxScanPages` is hit.
   */
  async getExpectedFixtureStatsByFixtureIds(
    fixtureIds: number[],
    options?: { chunkSize?: number; maxScanPages?: number }
  ): Promise<SmXgFixtureRow[]> {
    const unique = [...new Set(fixtureIds.filter((id) => Number.isFinite(id) && id > 0))];
    if (!unique.length) return [];

    const want = new Set(unique);
    const out: SmXgFixtureRow[] = [];
    const xgHits = new Map<number, number>();

    const take = (row: SmXgFixtureRow) => {
      const fid = Number(row.fixture_id);
      if (!want.has(fid)) return;
      out.push(row);
      if (Number(row.type_id) === 5304) {
        xgHits.set(fid, (xgHits.get(fid) ?? 0) + 1);
      }
    };
    const allHaveXg = () => unique.every((id) => (xgHits.get(id) ?? 0) >= 1);

    const chunkSize = options?.chunkSize ?? 25;
    for (const chunk of chunkIds(unique, chunkSize)) {
      const res = await this.get<SmApiResponse<SmXgFixtureRow[]>>("/expected/fixtures", {
        filters: `fixtureIds:${chunk.join(",")}`,
        per_page: 50,
      });
      for (const row of Array.isArray(res.data) ? res.data : []) take(row);
    }
    if (allHaveXg()) return out;

    const maxScanPages = options?.maxScanPages ?? 220;
    let cursor: string | undefined;
    for (let pageIdx = 0; pageIdx < maxScanPages; pageIdx += 1) {
      const pageQuery: Record<string, string | number | boolean | undefined> = cursor
        ? { cursor }
        : { per_page: 50 };
      const res = await this.get<SmApiResponse<SmXgFixtureRow[]>>(
        "/expected/fixtures",
        pageQuery
      );
      const page = Array.isArray(res.data) ? res.data : [];
      if (!page.length) break;
      for (const row of page) take(row);
      if (allHaveXg()) break;

      const next = sportmonksNextCursorToken(res.pagination?.next_cursor);
      if (!res.pagination?.has_more || !next) break;
      cursor = next;
    }

    return out;
  }

  listTeams(query?: Record<string, string | number | boolean | undefined>) {
    return this.listAllPages<SmTeam>("/teams", query);
  }

  listPlayers(query?: Record<string, string | number | boolean | undefined>, options?: { maxPages?: number }) {
    return this.listAllPages<SmPlayer>("/players", query, options);
  }

  listCoaches(query?: Record<string, string | number | boolean | undefined>, options?: { maxPages?: number }) {
    return this.listAllPages<SmCoach>("/coaches", query, options);
  }

  listPlayersBySeasons(seasonIds: number[], include: string = PLAN_PLAYER_INCLUDE, options?: { maxPages?: number }) {
    return this.listPlayers(
      {
        include,
        filters: `playerStatisticSeasons:${seasonIds.join(",")}`,
      },
      options
    );
  }

  listTeamsByIds(teamIds: number[], include?: string) {
    return this.listTeams({
      ...(include ? { include } : {}),
      filters: `teamIds:${teamIds.join(",")}`,
    });
  }

  /**
   * In-play (+ soft ±15m) livescores. Prefer over fixtures for the live board.
   * Filter with `fixtureLeagues` so Starter plans only burn quota on owned leagues.
   */
  async getInplayLivescores(options?: {
    leagueIds?: number[];
    include?: string;
    /** Extra SportMonks filter clauses joined with `;` (e.g. eventTypes:14,19). */
    extraFilters?: string;
  }): Promise<SmFixture[]> {
    const leagueIds = options?.leagueIds ?? DEFAULT_GLPM_LEAGUE_IDS;
    const include = sanitizeFixtureInclude(
      options?.include ??
        "scores;participants;venue;state;league;round;periods;events;events.type;statistics;xGFixture"
    );
    const filters = [
      `fixtureLeagues:${leagueIds.join(",")}`,
      options?.extraFilters?.trim(),
    ]
      .filter(Boolean)
      .join(";");
    const res = await this.get<SmApiResponse<SmFixture[]>>("/livescores/inplay", {
      include,
      filters,
    });
    return Array.isArray(res.data) ? res.data : [];
  }

  /** Fixtures updated in the last ~10s (efficient high-frequency poll). */
  async getLatestLivescores(options?: {
    leagueIds?: number[];
    include?: string;
    extraFilters?: string;
  }): Promise<SmFixture[]> {
    const leagueIds = options?.leagueIds ?? DEFAULT_GLPM_LEAGUE_IDS;
    const include = sanitizeFixtureInclude(
      options?.include ??
        "scores;participants;venue;state;league;round;periods;events;events.type;statistics;xGFixture"
    );
    const filters = [
      `fixtureLeagues:${leagueIds.join(",")}`,
      options?.extraFilters?.trim(),
    ]
      .filter(Boolean)
      .join(";");
    const res = await this.get<SmApiResponse<SmFixture[]>>("/livescores/latest", {
      include,
      filters,
    });
    return Array.isArray(res.data) ? res.data : [];
  }

  async getFixturesBetween(
    start: string,
    end: string,
    options?: { leagueIds?: number[]; include?: string; maxPages?: number }
  ): Promise<SmFixture[]> {
    const leagueIds = options?.leagueIds ?? DEFAULT_GLPM_LEAGUE_IDS;
    const include = options?.include;
    if (include) {
      return this.listAllPages<SmFixture>(
        `/fixtures/between/${start}/${end}`,
        {
          include: sanitizeFixtureInclude(include),
          filters: `fixtureLeagues:${leagueIds.join(",")}`,
        },
        { maxPages: options?.maxPages }
      );
    }
    const res = await this.get<SmApiResponse<SmFixture[]>>(
      `/fixtures/between/${start}/${end}`,
      {
        filters: `fixtureLeagues:${leagueIds.join(",")}`,
      }
    );
    return Array.isArray(res.data) ? res.data : [];
  }
}

export function createSportmonksClient(opts?: SportmonksClientOptions): SportmonksClient {
  return new SportmonksClient(opts);
}
