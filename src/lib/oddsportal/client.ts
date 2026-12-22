import { parseOddsPortalJson } from "@/lib/oddsportal/crypto";
import type { ProviderNameMap } from "@/lib/oddsportal/book-select";

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "x-requested-with": "XMLHttpRequest",
  "x-client-platform": "next-op",
  "X-language": "en",
  Accept: "*/*",
};

export type ArchiveRow = {
  encodeEventId: string;
  "home-name": string;
  "away-name": string;
  "date-start-timestamp": number;
  "tournament-name"?: string;
  "event-stage-id"?: number;
  url?: string;
};

export type ArchivePage = {
  total: number;
  page: number;
  rows: ArchiveRow[];
  pagination?: { pageCount: number; url: string };
};

export type OddsPortalAjaxEnvelope<T> = {
  s: number;
  d: T;
  refresh?: number;
};

export type DatBackEntry = {
  handicap?: string;
  outcomeId: Record<string, string> | string[];
  odds: Record<string, Record<string, number> | number[]>;
};

export type DatPayload = OddsPortalAjaxEnvelope<{
  oddsdata?: { back?: Record<string, DatBackEntry> };
}>;

const BASE = "https://www.oddsportal.com";

/**
 * Book/column filter token OddsPortal appends to archive URLs.
 * Shared across football tournaments (verified on EPL + LaLiga).
 */
const ARCHIVE_FILTER =
  "X413777934X277471496X83969X0X2097664X583168X540928X0X25165824X8388608X4194304X32X4096X673251332X134479872X131712X5242880X541139008X1568X274729004X59899904X952271106X1X8388608X0X8389120X134217730X134228480X537004554X704684544X520X41975848X524320X36350082X671088640X8192X133280X41953290X136454656X8396800X134217760X134217728X2097664X131072";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function fetchText(
  pathOrUrl: string,
  referer: string,
  delayMs = 0
): Promise<string> {
  if (delayMs > 0) await sleep(delayMs);
  const url = pathOrUrl.startsWith("http")
    ? pathOrUrl
    : `${BASE}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
  const res = await fetch(url, {
    headers: { ...DEFAULT_HEADERS, Referer: referer },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`OddsPortal HTTP ${res.status} for ${url}`);
  }
  return res.text();
}

export function extractArchivePaginationFromHtml(
  html: string
): { pageCount: number; pageOneUrl: string } | null {
  const m = html.match(
    /pagination\\":\{\\"pageCount\\":(\d+),\\"activePage\\":\d+,\\"url\\":\\"(https:\/\/www\.oddsportal\.com\/ajax-sport-country-tournament-archive_[^"]+)\\"/
  );
  if (!m) return null;
  const full = m[2]!.replace(/\\\//g, "/");
  const pageCount = Number(m[1]);
  if (!Number.isFinite(pageCount) || pageCount < 1) return null;
  return { pageCount, pageOneUrl: full };
}

export function extractTournamentEncodeId(html: string): string | null {
  const decoded = html
    .replace(/&quot;/g, '"')
    .replace(/\\\//g, "/")
    .replace(/\\u002F/gi, "/");
  const m = decoded.match(
    /ajax-sport-country-tournament-archive_\/1\/([A-Za-z0-9]+)\//
  );
  return m?.[1] ?? null;
}

function archivePageOneUrl(tournamentEncodeId: string): string {
  return `${BASE}/ajax-sport-country-tournament-archive_/1/${tournamentEncodeId}/${ARCHIVE_FILTER}/1/0`;
}

/** Page 1 uses bare archive URL; page 2+ uses `/proxy/.../1/0/page/{n}/`. */
export function buildArchiveFetchUrl(pageOneUrl: string, page: number): string {
  const normalized = pageOneUrl.replace(/\/$/, "").replace(/\/\d+\/0$/, "/1/0");
  if (page <= 1) {
    return normalized.startsWith("http")
      ? normalized.replace(BASE, "")
      : normalized;
  }
  const pathOnly = normalized.replace(BASE, "");
  return `/proxy${pathOnly.startsWith("/") ? pathOnly : `/${pathOnly}`}/page/${page}/`;
}

export async function fetchArchivePage(
  pageOnePaginationUrl: string,
  page: number,
  referer: string,
  delayMs = 0
): Promise<ArchivePage> {
  const path = buildArchiveFetchUrl(pageOnePaginationUrl, page);
  const raw = await fetchText(path, referer, delayMs);
  const json = parseOddsPortalJson<OddsPortalAjaxEnvelope<ArchivePage>>(raw);
  return json.d;
}

export async function loadArchiveIndex(
  resultsPageUrl: string,
  delayMs = 0
): Promise<{ rows: ArchiveRow[]; pageCount: number; reportedTotal: number }> {
  const html = await fetchText(resultsPageUrl, resultsPageUrl, 0);
  let pag = extractArchivePaginationFromHtml(html);
  if (!pag) {
    const tournamentId = extractTournamentEncodeId(html);
    if (!tournamentId) {
      throw new Error("Could not find archive pagination on results page");
    }
    pag = { pageCount: 1, pageOneUrl: archivePageOneUrl(tournamentId) };
  }
  const all: ArchiveRow[] = [];
  let reportedTotal = 0;
  for (let page = 1; page <= pag.pageCount; page++) {
    const data = await fetchArchivePage(
      pag.pageOneUrl,
      page,
      resultsPageUrl,
      page === 1 ? 0 : delayMs
    );
    if (page === 1) {
      reportedTotal = data.total ?? 0;
      const fromApi = data.pagination?.pageCount;
      if (fromApi && fromApi > pag.pageCount) pag.pageCount = fromApi;
      if (data.pagination?.url) pag.pageOneUrl = data.pagination.url;
    }
    all.push(...data.rows);
  }
  return { rows: all, pageCount: pag.pageCount, reportedTotal };
}

export async function loadAllArchiveRows(
  resultsPageUrl: string,
  delayMs = 0
): Promise<ArchiveRow[]> {
  const index = await loadArchiveIndex(resultsPageUrl, delayMs);
  return index.rows;
}

export async function loadProviderNames(): Promise<ProviderNameMap> {
  const raw = await fetchText(
    "/ajax-providers-bonus-data/en/?logged=0",
    `${BASE}/football/england/premier-league/results/`,
    0
  );
  const json = parseOddsPortalJson<
    OddsPortalAjaxEnvelope<{ providersNames?: ProviderNameMap }>
  >(raw);
  return { ...(json.d.providersNames ?? {}) };
}

export async function fetchMatchEventDat(
  encodeEventId: string,
  bettingTypeId: number,
  scopeId = 2,
  delayMs = 0,
  datToken?: string
): Promise<DatPayload> {
  const token = datToken ? `-${datToken}` : "";
  const path = `/proxy/match-event/1-1-${encodeEventId}-${bettingTypeId}-${scopeId}${token}.dat?geo=en&lang=en`;
  const referer = `${BASE}/football/h2h/x/y/#${encodeEventId}`;
  const raw = await fetchText(path, referer, delayMs);
  return parseOddsPortalJson<DatPayload>(raw);
}

/** Betting type ids on OddsPortal (football, metadata). */
export const OP_BETTING_TYPE = {
  "1X2": 1,
  OU: 2,
  DC: 4,
  AH: 5,
  DNB: 6,
  EH: 12,
  BTTS: 13,
} as const;

export function parseHandicapFromUkey(ukey: string): number | null {
  // Keys encode negatives as `--0.5`; split("-") would drop the sign.
  const negative = ukey.match(/--(\d+(?:\.\d+)?)(?:-|$)/);
  if (negative) {
    const n = -Number(negative[1]);
    return Number.isFinite(n) ? n : null;
  }
  const parts = ukey.split("-");
  if (parts.length < 2) return null;
  const raw = parts[parts.length - 2];
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function normalizeOddsMap(
  odds: Record<string, number> | number[]
): Record<string, number> {
  if (Array.isArray(odds)) {
    const out: Record<string, number> = {};
    odds.forEach((p, i) => {
      out[String(i)] = p;
    });
    return out;
  }
  return odds;
}