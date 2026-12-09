import { DEFAULT_THEME, THEME_STORAGE_KEY } from "@/lib/theme";

/** Runs before paint; only reads explicit saved choice, not system light/dark. */
export function buildThemeInitScript(): string {
  const key = JSON.stringify(THEME_STORAGE_KEY);
  const legacyKeys = JSON.stringify(["dynamixg-theme", "match-predictor-theme"]);
  const fallback = DEFAULT_THEME;
  return `(function(){try{var k=${key};var legs=${legacyKeys};var t=localStorage.getItem(k);if(t!=='dark'&&t!=='light'){for(var i=0;i<legs.length;i++){var o=localStorage.getItem(legs[i]);if(o==='dark'||o==='light'){localStorage.setItem(k,o);t=o;break;}}}var theme=t==='dark'||t==='light'?t:'${fallback}';document.documentElement.dataset.theme=theme;}catch(e){document.documentElement.dataset.theme='${fallback}';}})();`;
}
