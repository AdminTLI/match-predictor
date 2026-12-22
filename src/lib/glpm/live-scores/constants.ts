/**
 * SportMonks in-play state_ids (subset used to gate live polling).
 * See https://docs.sportmonks.com/v3/definitions/states
 */
import { SM_STATE } from "@/lib/sportmonks/fixture-states";

export { SM_STATE };

export const SM_FIXTURE_STATE_INPLAY: ReadonlySet<number> = new Set<number>([
  SM_STATE.INPLAY_1ST_HALF,
  SM_STATE.HT,
  SM_STATE.BREAK,
  SM_STATE.INPLAY_ET,
  SM_STATE.INPLAY_PENALTIES,
  SM_STATE.EXTRA_TIME_BREAK,
  SM_STATE.INPLAY_2ND_HALF,
  SM_STATE.INPLAY_ET_2ND_HALF,
  SM_STATE.PEN_BREAK,
  SM_STATE.PENDING,
]);

/** Pre-match / soft live window states we still want to poll for. */
export const SM_FIXTURE_STATE_LIVE_WINDOW: ReadonlySet<number> = new Set<number>([
  SM_STATE.NS,
  ...SM_FIXTURE_STATE_INPLAY,
]);

/** How far before kickoff we start polling SportMonks livescores. */
export const LIVE_POLL_LEAD_MS = 15 * 60 * 1000;
/** How long after kickoff we keep polling if state is not yet finished. */
export const LIVE_POLL_AFTER_KICKOFF_MS = 130 * 60 * 1000;

export const PLAN_LIVESCORE_INCLUDE = [
  "scores",
  "participants",
  "venue",
  "state",
  "league",
  "round",
  "periods",
  "events",
  "events.type",
  "statistics",
  "xGFixture",
].join(";");

/** Filter livescores events to the main timeline types (goals, cards, subs, pens, VAR). */
export const LIVESCORE_EVENT_TYPE_FILTER =
  "eventTypes:10,14,15,16,17,18,19,20,21,22,23";
