import type { EntityType, TeamOption } from "@/lib/types/football-lookup";
import { isNationalTeamId } from "@/lib/data/national-team-geography";
import { NATIONS_LEAGUE_2026_TEAMS } from "@/lib/data/nations-league-2026-teams";
import { TEAM_LOGO_ID_TO_NAME, TEAM_LOGO_NAME_TO_ID } from "@/lib/data/team-logo-manifest";
import {
  normalizeNationalTeamName,
  WORLD_CUP_2026_TEAMS,
} from "@/lib/data/world-cup-2026-teams";
import { normalizeTeamName as normalizeTeamNameKey } from "@/lib/soccerdata/normalize";

/** Public path for a locally stored team badge (see scripts/download-team-logos.mjs). */
export function localTeamLogoPath(teamId: number): string {
  return `/team-logos/${teamId}.png`;
}

/** API-Football CDN (used by download script for club badges). */
export function apiSportsTeamLogoUrl(teamId: number): string {
  return `https://media.api-sports.io/football/teams/${teamId}.png`;
}

/**
 * ISO 3166-1 alpha-2 (or flagcdn regional codes) for national sides.
 * Includes World Cup 2026 + UEFA Nations League 2026/27 nations.
 */
const NATIONAL_NAME_TO_ISO: Record<string, string> = {
  Albania: "al",
  Algeria: "dz",
  Andorra: "ad",
  Argentina: "ar",
  Armenia: "am",
  Australia: "au",
  Austria: "at",
  Azerbaijan: "az",
  Belarus: "by",
  Belgium: "be",
  "Bosnia & Herzegovina": "ba",
  Brazil: "br",
  Bulgaria: "bg",
  "Cabo Verde": "cv",
  Canada: "ca",
  Colombia: "co",
  "Côte d'Ivoire": "ci",
  Croatia: "hr",
  Curaçao: "cw",
  Cyprus: "cy",
  Czechia: "cz",
  Denmark: "dk",
  "DR Congo": "cd",
  Ecuador: "ec",
  Egypt: "eg",
  England: "gb-eng",
  Estonia: "ee",
  "Faroe Islands": "fo",
  Finland: "fi",
  France: "fr",
  Georgia: "ge",
  Germany: "de",
  Ghana: "gh",
  Gibraltar: "gi",
  Greece: "gr",
  Haiti: "ht",
  Hungary: "hu",
  Iceland: "is",
  Iran: "ir",
  Iraq: "iq",
  Israel: "il",
  Italy: "it",
  Japan: "jp",
  Jordan: "jo",
  Kazakhstan: "kz",
  Kosovo: "xk",
  Latvia: "lv",
  Liechtenstein: "li",
  Lithuania: "lt",
  Luxembourg: "lu",
  Malta: "mt",
  Mexico: "mx",
  Moldova: "md",
  Montenegro: "me",
  Morocco: "ma",
  Netherlands: "nl",
  "New Zealand": "nz",
  "North Macedonia": "mk",
  "Northern Ireland": "gb-nir",
  Norway: "no",
  Panama: "pa",
  Paraguay: "py",
  Poland: "pl",
  Portugal: "pt",
  Qatar: "qa",
  "Republic of Ireland": "ie",
  Romania: "ro",
  "San Marino": "sm",
  "Saudi Arabia": "sa",
  Scotland: "gb-sct",
  Senegal: "sn",
  Serbia: "rs",
  Slovakia: "sk",
  Slovenia: "si",
  "South Africa": "za",
  "South Korea": "kr",
  Spain: "es",
  Sweden: "se",
  Switzerland: "ch",
  Tunisia: "tn",
  Türkiye: "tr",
  Turkey: "tr",
  Ukraine: "ua",
  Uruguay: "uy",
  USA: "us",
  "United States": "us",
  Uzbekistan: "uz",
  Wales: "gb-wls",
};

const NATIONAL_ISO_BY_NORMALIZED_NAME: Map<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [name, iso] of Object.entries(NATIONAL_NAME_TO_ISO)) {
    map.set(normalizeNationalTeamName(name), iso);
  }
  return map;
})();

const ALL_NATIONAL_TEAMS = [...WORLD_CUP_2026_TEAMS, ...NATIONS_LEAGUE_2026_TEAMS];

/** Nations whose flags are legally square (1:1), not 2:3 or 3:2. */
const SQUARE_NATIONAL_FLAG_NAMES = new Set([
  "Switzerland",
  "Vatican City",
]);

function findCanonicalNationalTeamName(teamName: string): string | undefined {
  const key = normalizeNationalTeamName(teamName);
  return ALL_NATIONAL_TEAMS.find((t) => normalizeNationalTeamName(t.name) === key)?.name;
}

function resolveNationalIso(teamName: string): string | undefined {
  const trimmed = teamName.trim();
  if (!trimmed) return undefined;

  const direct = NATIONAL_NAME_TO_ISO[trimmed];
  if (direct) return direct;

  const key = normalizeNationalTeamName(trimmed);
  const byNormalized = NATIONAL_ISO_BY_NORMALIZED_NAME.get(key);
  if (byNormalized) return byNormalized;

  const canonical = findCanonicalNationalTeamName(trimmed);
  if (canonical) return NATIONAL_NAME_TO_ISO[canonical];

  return undefined;
}

export function isSquareNationalFlag(teamName: string): boolean {
  const canonical = findCanonicalNationalTeamName(teamName) ?? teamName.trim();
  return SQUARE_NATIONAL_FLAG_NAMES.has(canonical);
}

export function nationalFlagUrl(teamName: string): string | undefined {
  const iso = resolveNationalIso(teamName);
  if (!iso) return undefined;
  return `https://flagcdn.com/w160/${iso}.png`;
}

/** Flag for FBref / FIFA display names (resolves Korea Republic → South Korea, etc.). */
export function resolveNationalFlagUrl(displayName: string): string | undefined {
  return nationalFlagUrl(displayName);
}

function logoLookupKeys(team: TeamOption): string[] {
  const keys = new Set<string>();
  for (const raw of [team.name, team.shortName]) {
    if (!raw?.trim()) continue;
    const norm = normalizeTeamNameKey(raw);
    if (norm) keys.add(norm);
  }
  return [...keys];
}

/**
 * Extra display-name aliases not always present in the generated manifest.
 * 9000xxx ids are local SportMonks-sourced PNGs for clubs missing from SofaScore
 * logo pulls (promoted / newly listed 26/27 sides).
 */
const EXTRA_LOGO_NAME_TO_ID: Record<string, number> = {
  spurs: 33,
  "man utd": 35,
  "man city": 17,
  psg: 1644,
  ajax: 2953,
  "afc ajax": 2953,
  "cardiff city": 9000069,
  cardiff: 9000069,
  "bolton wanderers": 9000016,
  bolton: 9000016,
  "sc cambuur": 9001435,
  cambuur: 9001435,
  "willem ii": 9000669,
  "ado den haag": 9001128,
  "den haag": 9001128,
  "lincoln city": 9000305,
  // SportMonks-sourced PNGs for clubs missing (or wrong) in SofaScore pulls.
  "fc dordrecht": 9000822,
  dordrecht: 9000822,
  vitesse: 9000094,
  "jong az": 9003115,
  "top oss": 9002360,
  oss: 9002360,
  "jong psv": 9002971,
  "de graafschap": 9001073,
  graafschap: 9001073,
  "jong fc utrecht": 9002755,
  "jong utrecht": 9002755,
  "almere city": 9001433,
  almere: 9001433,
  "wisła płock": 9002778,
  "wisla plock": 9002778,
  "śląsk wrocław": 9003962,
  "slask wroclaw": 9003962,
  nieciecza: 9002512,
  "bruk bet termalica nieciecza": 9002512,
  katowice: 9002764,
  "gks katowice": 9002764,
  "widzew lodz": 9008761,
  widzew: 9008761,
  "motor lublin": 90011356,
  "radomiak radom": 9003191,
  radomiak: 9003191,
  "korona kielce": 9003260,
  korona: 9003260,
  "raków częstochowa": 9003270,
  "rakow czestochowa": 9003270,
  rakow: 9003270,
  "zagłębie lubin": 9001266,
  "zaglebie lubin": 9001266,
  zaglebie: 9001266,
  "piast gliwice": 9002482,
  piast: 9002482,
  "arka gdynia": 9001228,
  arka: 9001228,
  "pogoń szczecin": 9000808,
  "pogon szczecin": 9000808,
  pogon: 9000808,
  "lechia gdańsk": 9000135,
  "lechia gdansk": 9000135,
  lechia: 9000135,
  "górnik zabrze": 9003781,
  "gornik zabrze": 9003781,
  gornik: 9003781,
  "cracovia kraków": 9001069,
  "cracovia krakow": 9001069,
  cracovia: 9001069,
  "lech poznań": 9000302,
  "lech poznan": 9000302,
  lech: 9000302,
  // Standings / xG clubs that miss SofaScore keys or collide on SportMonks ids.
  "wolverhampton wanderers": 9000029,
  wolverhampton: 9000029,
  wolves: 9000029,
  "celta de vigo": 9000036,
  "celta vigo": 9000036,
  celta: 9000036,
  "deportivo a coruna": 9000429,
  "deportivo coruna": 9000429,
  "a coruna": 9000429,
  "borussia monchengladbach": 9000683,
  monchengladbach: 9000683,
  "borussia mgladbach": 9000683,
  "fsv mainz 05": 2556,
  "mainz 05": 2556,
  mainz: 2556,
  "rkc waalwijk": 9000814,
  waalwijk: 9000814,
  "fc eindhoven": 9000320,
  eindhoven: 9000320,
  "wisła kraków": 9000331,
  "wisla krakow": 9000331,
  "mvv maastricht": 9001731,
  mvv: 9001731,
  maastricht: 9001731,
  "roda jc kerkrade": 9002344,
  "roda jc": 9002344,
  roda: 9002344,
  "vvv venlo": 9002379,
  "vvv-venlo": 9002379,
  venlo: 9002379,
  "fc den bosch": 9002385,
  "den bosch": 9002385,
  "helmond sport": 9002460,
  helmond: 9002460,
  "fc emmen": 9002475,
  emmen: 9002475,
  "jong ajax": 9002783,
  "atletico de madrid": 9007980,
  "atletico madrid": 9007980,
  atletico: 9007980,
  "racing santander": 9009818,
  "racing de santander": 9009818,
  "wieczysta kraków": 9253056,
  "wieczysta krakow": 9253056,
  wieczysta: 9253056,
};

/** Labels for EXTRA local logo ids (wrong-crest checks / tests). */
const EXTRA_LOGO_ID_TO_NAME: Record<number, string> = {
  9000069: "Cardiff City",
  9000016: "Bolton Wanderers",
  9001435: "SC Cambuur",
  9000669: "Willem II",
  9001128: "ADO Den Haag",
  9000305: "Lincoln City",
  9000822: "FC Dordrecht",
  9000094: "Vitesse",
  9003115: "Jong AZ",
  9002360: "TOP Oss",
  9002971: "Jong PSV",
  9001073: "De Graafschap",
  9002755: "Jong FC Utrecht",
  9001433: "Almere City",
  9002778: "Wisła Płock",
  9003962: "Śląsk Wrocław",
  9002512: "Nieciecza",
  9002764: "Katowice",
  9008761: "Widzew Lodz",
  90011356: "Motor Lublin",
  9003191: "Radomiak Radom",
  9003260: "Korona Kielce",
  9003270: "Raków Częstochowa",
  9001266: "Zagłębie Lubin",
  9002482: "Piast Gliwice",
  9001228: "Arka Gdynia",
  9000808: "Pogoń Szczecin",
  9000135: "Lechia Gdańsk",
  9003781: "Górnik Zabrze",
  9001069: "Cracovia Kraków",
  9000302: "Lech Poznań",
  9000029: "Wolverhampton Wanderers",
  9000036: "Celta de Vigo",
  9000429: "Deportivo A Coruña",
  9000683: "Borussia Mönchengladbach",
  9000814: "RKC Waalwijk",
  9000320: "FC Eindhoven",
  9000331: "Wisła Kraków",
  9001731: "MVV Maastricht",
  9002344: "Roda JC Kerkrade",
  9002379: "VVV-Venlo",
  9002385: "FC Den Bosch",
  9002460: "Helmond Sport",
  9002475: "FC Emmen",
  9002783: "Jong Ajax",
  9007980: "Atlético de Madrid",
  9009818: "Racing Santander",
  9253056: "Wieczysta Kraków",
};

function resolveLogoIdByName(team: TeamOption): number | null {
  for (const key of logoLookupKeys(team)) {
    // Curated SportMonks extras win over SofaScore manifest (missing/wrong crests).
    const byName = EXTRA_LOGO_NAME_TO_ID[key] ?? TEAM_LOGO_NAME_TO_ID[key];
    if (byName) return byName;
  }
  return null;
}

/** True when manifest label and display name refer to the same club. */
function logoIdMatchesTeamName(logoId: number, team: TeamOption): boolean {
  const expected = TEAM_LOGO_ID_TO_NAME[logoId] ?? EXTRA_LOGO_ID_TO_NAME[logoId];
  if (!expected) return false;
  const expectedNorm = normalizeTeamNameKey(expected);
  if (!expectedNorm) return false;
  for (const key of logoLookupKeys(team)) {
    if (!key) continue;
    if (key === expectedNorm) return true;
    if (expectedNorm.includes(key) || key.includes(expectedNorm)) return true;
  }
  return false;
}

/**
 * SofaScore / SportAPI team id for local badge path.
 * Prefer name when upstream id exists in manifest but does not match the display name
 * (common when API-Football ids collide with SofaScore ids on stored rows).
 */
export function resolveLogoIdForTeam(team: TeamOption): number | null {
  const byName = resolveLogoIdByName(team);

  if (
    team.id &&
    (TEAM_LOGO_ID_TO_NAME[team.id] || EXTRA_LOGO_ID_TO_NAME[team.id])
  ) {
    if (logoIdMatchesTeamName(team.id, team)) return team.id;
    // SportMonks ids often collide with SofaScore logo ids (e.g. Wolves 29 vs Stoke 29).
    // Prefer the name match; never keep a mismatched crest id.
    if (byName != null) return byName;
    return null;
  }

  return byName;
}

export function resolveTeamLogo(team: TeamOption, entityType?: EntityType): string {
  const treatAsNational =
    entityType === "national" || (team.id != null && isNationalTeamId(team.id));

  if (treatAsNational) {
    const flag = resolveNationalFlagUrl(team.name);
    if (flag) return flag;
    const id = resolveLogoIdForTeam(team);
    return id ? localTeamLogoPath(id) : "";
  }

  const id = resolveLogoIdForTeam(team);
  if (id) return localTeamLogoPath(id);

  return "";
}

export function enrichTeamWithLogo(team: TeamOption, entityType?: EntityType): TeamOption {
  const logo = resolveTeamLogo(team, entityType);
  return {
    ...team,
    logo: logo || undefined,
  };
}

export function enrichTeamsWithLogos(
  teams: TeamOption[],
  entityType?: EntityType
): TeamOption[] {
  return teams.map((t) => enrichTeamWithLogo(t, entityType));
}
