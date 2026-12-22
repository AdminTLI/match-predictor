/**
 * SportMonks football fixture `state_id` values (API v3).
 * Short names are not unique: Penalties (9) and Pending (26) both use "PEN".
 * https://docs.sportmonks.com/v3/definitions/states
 */
export const SM_STATE = {
  NS: 1,
  INPLAY_1ST_HALF: 2,
  HT: 3,
  BREAK: 4,
  FT: 5,
  INPLAY_ET: 6,
  AET: 7,
  FT_PEN: 8,
  INPLAY_PENALTIES: 9,
  POSTPONED: 10,
  SUSPENDED: 11,
  CANCELLED: 12,
  TBA: 13,
  WO: 14,
  ABANDONED: 15,
  DELAYED: 16,
  AWARDED: 17,
  INTERRUPTED: 18,
  AWAITING_UPDATES: 19,
  DELETED: 20,
  EXTRA_TIME_BREAK: 21,
  INPLAY_2ND_HALF: 22,
  INPLAY_ET_2ND_HALF: 23,
  PEN_BREAK: 25,
  PENDING: 26,
} as const;
