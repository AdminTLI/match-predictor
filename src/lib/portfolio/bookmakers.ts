export type BookmakerPreset = {
  key: string;
  label: string;
  sortOrder: number;
};

/** NL sports-oriented presets (no Pinnacle). */
export const NL_BOOKMAKER_PRESETS: readonly BookmakerPreset[] = [
  { key: "toto", label: "Toto", sortOrder: 10 },
  { key: "unibet", label: "Unibet", sortOrder: 20 },
  { key: "bet365", label: "bet365", sortOrder: 30 },
  { key: "betcity", label: "BetCity", sortOrder: 40 },
  { key: "jacks", label: "Jack's", sortOrder: 50 },
  { key: "comeon", label: "ComeOn", sortOrder: 60 },
  { key: "betnation", label: "Betnation", sortOrder: 70 },
  { key: "bingoal", label: "Bingoal", sortOrder: 80 },
  { key: "holland-casino", label: "Holland Casino", sortOrder: 90 },
] as const;

export const DEFAULT_BOOKMAKER_KEY = "toto";
export const DEFAULT_STAKE_EUROS = 1;

export function isPresetBookmakerKey(key: string): boolean {
  return NL_BOOKMAKER_PRESETS.some((p) => p.key === key);
}

export function customBookmakerKey(): string {
  return `custom:${crypto.randomUUID()}`;
}
