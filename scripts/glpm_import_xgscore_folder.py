#!/usr/bin/env python3
"""
Import team xG from saved xGscore league HTML folders into glpm_match_team_stats.

Only overwrites shot-proxy rows. SportMonks / Understat / existing xgscore
provider rows are left alone.

Usage:
  python3 scripts/glpm_import_xgscore_folder.py \
    --dir "/Users/danishsamsudin/Downloads/La Liga" \
    --season-id 27965

  python3 scripts/glpm_import_xgscore_folder.py \
    --dir "/Users/danishsamsudin/Downloads/Danish" \
    --season-id 28083 --xgscore-league epl
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]

PROVIDER_SOURCES = frozenset(
    {"sportmonks", "understat", "xgscore", "wyscout", "footystats"}
)

# Short xGscore labels / slug tokens -> DB-oriented aliases (normalized later).
NAME_ALIASES: dict[str, list[str]] = {
    # EPL
    "brighton": ["brighton hove albion", "brighton"],
    "man city": ["manchester city"],
    "man united": ["manchester united"],
    "nottingham forest": ["nottingham forest"],
    "nott'm forest": ["nottingham forest"],
    "nottm forest": ["nottingham forest"],
    "newcastle": ["newcastle united"],
    "tottenham": ["tottenham hotspur"],
    "leeds": ["leeds united"],
    "bournemouth": ["afc bournemouth", "bournemouth"],
    "coventry": ["coventry city"],
    "ipswich": ["ipswich town"],
    "ipswich town": ["ipswich town"],
    "hull": ["hull city"],
    "hull city": ["hull city"],
    "crystal palace": ["crystal palace"],
    # Serie A
    "milan": ["ac milan", "milan"],
    "inter": ["inter"],
    "roma": ["roma"],
    "venice": ["venezia"],
    "venezia": ["venezia"],
    # Bundesliga
    "bayern m.": ["fc bayern munchen", "bayern munchen", "bayern"],
    "bayern munich": ["fc bayern munchen", "bayern munchen"],
    "borussia d.": ["borussia dortmund"],
    "borussia m.": ["borussia monchengladbach"],
    "eintracht": ["eintracht frankfurt"],
    "union": ["fc union berlin", "union berlin"],
    "koln": ["fc koln", "koln"],
    "mainz": ["fsv mainz 05", "mainz"],
    "augsburg": ["fc augsburg", "augsburg"],
    "freiburg": ["sc freiburg", "freiburg"],
    "hamburg": ["hamburger sv", "hamburg"],
    "stuttgart": ["vfb stuttgart", "stuttgart"],
    "hoffenheim": ["tsg hoffenheim", "hoffenheim"],
    "werder": ["werder bremen"],
    "bayer": ["bayer 04 leverkusen", "bayer leverkusen"],
    "schalke": ["schalke 04", "schalke"],
    "rb leipzig": ["rb leipzig"],
    "paderborn": ["paderborn"],
    "elversberg": ["elversberg"],
    # Eredivisie
    "den haag": ["ado den haag"],
    "ado den haag": ["ado den haag"],
    "fortune s.": ["fortuna sittard"],
    "fortuna s.": ["fortuna sittard"],
    "sparta r.": ["sparta rotterdam"],
    "zwolle": ["pec zwolle"],
    "cambuur": ["sc cambuur"],
    "heerenveen": ["sc heerenveen"],
    "groningen": ["fc groningen"],
    "twente": ["fc twente"],
    "utrecht": ["fc utrecht"],
    "nec": ["nec nijmegen"],
    "go ahead eagles": ["go ahead eagles"],
    "az alkmaar": ["az alkmaar"],
    "az alkmar": ["az alkmaar"],
    # La Liga (kept)
    "alaves": ["deportivo alaves", "alaves"],
    "athletic": ["athletic club"],
    "atletico": ["atletico de madrid", "atletico madrid"],
    "barcelona": ["fc barcelona", "barcelona"],
    "celta": ["celta de vigo", "celta"],
    "la-coruna": ["deportivo a coruna", "deportivo la coruna"],
    "la coruna": ["deportivo a coruna"],
    "r-vallecano": ["rayo vallecano"],
    "r vallecano": ["rayo vallecano"],
    "racing-santander": ["racing santander"],
    "racing santander": ["racing santander"],
    "real-betis": ["real betis"],
    "real betis": ["real betis"],
    "real-madrid": ["real madrid"],
    "real madrid": ["real madrid"],
    "real-sociedad": ["real sociedad"],
    "real sociedad": ["real sociedad"],
    "r. sociedad": ["real sociedad"],
    "r sociedad": ["real sociedad"],
    # Ekstraklasa
    "legia": ["legia warszawa", "legia"],
    "lech": ["lech poznan"],
    "lech poznan": ["lech poznan"],
    "rakow": ["rakow czestochowa"],
    "jagiellonia": ["jagiellonia bialystok"],
    "pogon": ["pogon szczecin"],
    "gornik": ["gornik zabrze"],
    "zaglebie": ["zaglebie lubin"],
    "cracovia": ["cracovia"],
    "widzew": ["widzew lodz"],
    "motor": ["motor lublin"],
    "piast": ["piast gliwice"],
    "korona": ["korona kielce"],
    "radomiak": ["radomiak radom"],
    "arka": ["arka gdynia"],
    "gks": ["gks katowice"],
    "nieciecza": ["termalica nieciecza", "nieciecza"],
    "wisla plock": ["wisla plock"],
}

# Optional slug overrides when alt text is missing (La Liga style).
XGSCORE_SLUG_TO_NAME: dict[str, str] = {
    "alaves": "Deportivo Alavés",
    "athletic": "Athletic Club",
    "atletico": "Atlético de Madrid",
    "barcelona": "FC Barcelona",
    "celta": "Celta de Vigo",
    "elche": "Elche",
    "espanyol": "Espanyol",
    "getafe": "Getafe",
    "la-coruna": "Deportivo A Coruña",
    "levante": "Levante",
    "malaga": "Málaga",
    "osasuna": "Osasuna",
    "r-vallecano": "Rayo Vallecano",
    "racing-santander": "Racing Santander",
    "real-betis": "Real Betis",
    "real-madrid": "Real Madrid",
    "real-sociedad": "Real Sociedad",
    "sevilla": "Sevilla",
    "valencia": "Valencia",
    "villarreal": "Villarreal",
}

HREF_RE = re.compile(
    r'href="https://xgscore\.io/(?P<league>[^"/]+)/(?P<slug>[^"/]+)/xg-statistics"'
)
LABEL_RE = re.compile(r">\s*([A-Za-z]{3}\s+\d{1,2})\s*<")
PRIMARY_GOALS_RE = re.compile(r"bg-primary[^>]*>\s*(\d+)\s*<")
PRIMARY_XG_RE = re.compile(
    r"xgs-team-goals_xg text-primary[^>]*>\s*([0-9.]+)\s*<"
)
SECONDARY_GOALS_RE = re.compile(r"bg-secondary[^>]*>\s*(\d+)\s*<")
SECONDARY_XG_RE = re.compile(
    r"xgs-team-goals_xg text-secondary[^>]*>\s*([0-9.]+)\s*<"
)
ALT_RE = re.compile(r'alt="([^"]+)"')
SLUG_DATE_RE = re.compile(
    r"^(?P<body>.+)-(?P<dd>\d{2})-(?P<mm>\d{2})-(?P<yy>\d{2})$"
)
MONTH_LABEL = {
    "jan": 1,
    "feb": 2,
    "mar": 3,
    "apr": 4,
    "may": 5,
    "jun": 6,
    "jul": 7,
    "aug": 8,
    "sep": 9,
    "oct": 10,
    "nov": 11,
    "dec": 12,
}


def load_env_local() -> None:
    env_path = ROOT / ".env.local"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        t = line.strip()
        if not t or t.startswith("#") or "=" not in t:
            continue
        key, _, rest = t.partition("=")
        val = rest.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def rest_env() -> dict[str, str]:
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise SystemExit("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")
    return {"url": url.rstrip("/"), "key": key}


def rest(
    env: dict[str, str],
    method: str,
    path: str,
    body: Any | None = None,
    prefer: str | None = None,
) -> Any:
    headers = {
        "apikey": env["key"],
        "Authorization": f"Bearer {env['key']}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        f"{env['url']}/rest/v1/{path}",
        data=data,
        headers=headers,
        method=method,
    )
    try:
        with urllib.request.urlopen(req) as resp:
            raw = resp.read()
            if not raw:
                return None
            return json.loads(raw)
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"{method} {path} -> {e.code}: {detail[:500]}") from e


def normalize_name(name: str) -> str:
    s = name.casefold().strip()
    for a, b in [
        ("á", "a"),
        ("é", "e"),
        ("í", "i"),
        ("ó", "o"),
        ("ú", "u"),
        ("ñ", "n"),
        ("ü", "u"),
        ("ä", "a"),
        ("ö", "o"),
        ("ß", "ss"),
        ("ç", "c"),
        ("ł", "l"),
        ("ń", "n"),
        ("ś", "s"),
        ("ź", "z"),
        ("ż", "z"),
        ("ą", "a"),
        ("ę", "e"),
        ("ć", "c"),
        ("’", "'"),
        ("`", "'"),
    ]:
        s = s.replace(a, b)
    s = s.replace("&", " and ")
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def parse_month_label(label: str | None, default_year: int) -> str | None:
    if not label:
        return None
    parts = label.strip().split()
    if len(parts) != 2:
        return None
    mon = MONTH_LABEL.get(parts[0][:3].lower())
    if mon is None:
        return None
    try:
        day = int(parts[1])
    except ValueError:
        return None
    return f"{default_year:04d}-{mon:02d}-{day:02d}"


def split_slug_body(body: str) -> tuple[str, str] | None:
    slugs = sorted(XGSCORE_SLUG_TO_NAME.keys(), key=len, reverse=True)
    for home in slugs:
        prefix = home + "-"
        if body.startswith(prefix):
            away = body[len(prefix) :]
            if away in XGSCORE_SLUG_TO_NAME:
                return home, away
    return None


def team_alts_from_block(block: str) -> list[str]:
    alts: list[str] = []
    for a in ALT_RE.findall(block):
        a = a.strip()
        if not a:
            continue
        if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", a):
            continue
        if a.lower() in {"logo", "xgscore"}:
            continue
        if a not in alts:
            alts.append(a)
    return alts


def parse_fixture_block(
    block: str, *, default_year: int, xgscore_league: str | None
) -> dict[str, Any] | None:
    hm = HREF_RE.search(block)
    if not hm:
        return None
    league = hm.group("league")
    if xgscore_league and league != xgscore_league:
        return None
    slug = hm.group("slug")
    label_m = LABEL_RE.search(block)
    label = label_m.group(1) if label_m else None
    pg = PRIMARY_GOALS_RE.search(block)
    px = PRIMARY_XG_RE.search(block)
    sg = SECONDARY_GOALS_RE.search(block)
    sx = SECONDARY_XG_RE.search(block)
    if not (pg and px and sg and sx):
        return None

    dm = SLUG_DATE_RE.match(slug)
    if dm:
        body = dm.group("body")
        year = 2000 + int(dm.group("yy"))
        date_s = f"{year:04d}-{dm.group('mm')}-{dm.group('dd')}"
    else:
        body = slug
        date_s = parse_month_label(label, default_year)
        if not date_s:
            return None

    alts = team_alts_from_block(block)
    home_name = alts[0] if len(alts) >= 1 else None
    away_name = alts[1] if len(alts) >= 2 else None
    if not home_name or not away_name:
        parts = split_slug_body(body)
        if parts:
            home_name = home_name or XGSCORE_SLUG_TO_NAME[parts[0]]
            away_name = away_name or XGSCORE_SLUG_TO_NAME[parts[1]]
    if not home_name or not away_name:
        return None

    return {
        "league": league,
        "slug": slug,
        "date": date_s,
        "home_name": home_name,
        "away_name": away_name,
        "home_goals": int(pg.group(1)),
        "home_xg": float(px.group(1)),
        "away_goals": int(sg.group(1)),
        "away_xg": float(sx.group(1)),
    }


def parse_xgscore_dir(
    folder: Path,
    *,
    default_year: int = 2026,
    only_substrings: list[str] | None = None,
    xgscore_league: str | None = None,
) -> list[dict[str, Any]]:
    files = sorted(
        [
            p
            for p in folder.iterdir()
            if p.is_file() and p.suffix.lower() in (".html", ".htm")
        ]
    )
    if only_substrings:
        files = [p for p in files if any(s in p.name for s in only_substrings)]
    if not files:
        raise SystemExit(f"No .html/.htm files in {folder}")

    by_key: dict[str, dict[str, Any]] = {}
    skipped = 0
    href_hits = 0
    # Window must clear both team logos + xG marks ( ~1.8kb on dense pages).
    window_size = 2800
    for path in files:
        html = path.read_text(encoding="utf-8", errors="replace")
        matches = list(HREF_RE.finditer(html))
        href_hits += len(matches)
        if not matches:
            skipped += 1
            continue
        for m in matches:
            chunk = html[m.start() : m.start() + window_size]
            row = parse_fixture_block(
                chunk, default_year=default_year, xgscore_league=xgscore_league
            )
            if not row:
                skipped += 1
                continue
            row["source_file"] = path.name
            key = (
                f"{row['date']}:"
                f"{normalize_name(row['home_name'])}:"
                f"{normalize_name(row['away_name'])}"
            )
            by_key[key] = row

    print(
        f"Parsed {len(by_key)} unique dated fixtures "
        f"({href_hits} hrefs, {skipped} skipped) from {len(files)} HTML files"
        + (f" [league={xgscore_league}]" if xgscore_league else "")
    )
    return sorted(
        by_key.values(), key=lambda r: (r["date"], r["home_name"], r["away_name"])
    )


def is_provider_row(row: dict[str, Any]) -> bool:
    xs = row.get("xg_source")
    if isinstance(xs, str) and xs.lower() in PROVIDER_SOURCES:
        return True
    payload = row.get("payload") if isinstance(row.get("payload"), dict) else {}
    if payload.get("xg_proxy") is False:
        return True
    if str(payload.get("xg_provider") or "").lower() in PROVIDER_SOURCES:
        return True
    return False


def build_team_index(env: dict[str, str], season_id: int) -> dict[str, int]:
    matches = (
        rest(
            env,
            "GET",
            (
                f"glpm_matches?season_id=eq.{season_id}"
                "&select=home_team_sm_id,away_team_sm_id&limit=2000"
            ),
        )
        or []
    )
    ids = sorted(
        {
            int(m["home_team_sm_id"])
            for m in matches
            if m.get("home_team_sm_id") is not None
        }
        | {
            int(m["away_team_sm_id"])
            for m in matches
            if m.get("away_team_sm_id") is not None
        }
    )
    if not ids:
        raise SystemExit(f"No teams found for season_id={season_id}")
    q = ",".join(str(i) for i in ids)
    teams = rest(env, "GET", f"glpm_teams?select=sm_id,name&sm_id=in.({q})") or []
    out: dict[str, int] = {}
    for t in teams:
        tid = int(t["sm_id"])
        name = str(t.get("name") or "")
        keys = {normalize_name(name)}
        # Drop common prefixes for softer matching.
        for prefix in ("fc ", "sc ", "afc ", "vfb ", "tsg ", "fsv ", "rb ", "ac "):
            nn = normalize_name(name)
            if nn.startswith(prefix):
                keys.add(nn[len(prefix) :])
        if name.startswith("Deportivo "):
            keys.add(normalize_name(name.replace("Deportivo ", "", 1)))
        if name.startswith("Borussia "):
            keys.add(normalize_name(name))
        for k in keys:
            if k:
                out[k] = tid
    return out


def candidate_keys_for_name(name: str) -> list[str]:
    base = normalize_name(name)
    keys = [base]
    if base in NAME_ALIASES:
        keys.extend(normalize_name(a) for a in NAME_ALIASES[base])
    # also try raw alias map on unnormalized short forms
    raw = name.casefold().strip()
    if raw in NAME_ALIASES:
        keys.extend(normalize_name(a) for a in NAME_ALIASES[raw])
    # de-dupe
    seen: list[str] = []
    for k in keys:
        if k and k not in seen:
            seen.append(k)
    return seen


def resolve_team_id(index: dict[str, int], name: str) -> int | None:
    for key in candidate_keys_for_name(name):
        if key in index:
            return index[key]
    # soft contains
    for key in candidate_keys_for_name(name):
        for k, tid in index.items():
            if key == k:
                return tid
            if len(key) >= 4 and (key in k or k in key):
                return tid
    return None


def load_season_matches(env: dict[str, str], season_id: int) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        chunk = (
            rest(
                env,
                "GET",
                (
                    f"glpm_matches?season_id=eq.{season_id}"
                    "&select=sm_id,kickoff_at,status,home_team_sm_id,away_team_sm_id,"
                    "home_score,away_score"
                    f"&order=kickoff_at.asc&limit=1000&offset={offset}"
                ),
            )
            or []
        )
        rows.extend(chunk)
        if len(chunk) < 1000:
            break
        offset += 1000
    return rows


def load_stats_for_matches(
    env: dict[str, str], match_ids: list[int]
) -> dict[int, list[dict[str, Any]]]:
    by: dict[int, list[dict[str, Any]]] = {}
    for i in range(0, len(match_ids), 80):
        chunk = match_ids[i : i + 80]
        if not chunk:
            continue
        q = ",".join(str(x) for x in chunk)
        rows = (
            rest(
                env,
                "GET",
                (
                    "glpm_match_team_stats?"
                    "select=match_sm_id,team_sm_id,is_home,xg,xg_conceded,xg_source,payload"
                    f"&match_sm_id=in.({q})"
                ),
            )
            or []
        )
        for r in rows:
            by.setdefault(int(r["match_sm_id"]), []).append(r)
    return by


def patch_team_xg(
    env: dict[str, str],
    *,
    match_sm_id: int,
    team_sm_id: int,
    xg: float,
    xg_conceded: float,
    prev_payload: dict[str, Any],
    dry_run: bool,
    set_xg_source: bool,
) -> None:
    payload = dict(prev_payload)
    payload["xg_proxy"] = False
    payload["xg_provider"] = "xgscore"
    payload["xg_from_xgscore"] = True
    payload["xg_from_xgfixture"] = False
    body: dict[str, Any] = {
        "xg": round(float(xg), 4),
        "xg_conceded": round(float(xg_conceded), 4),
        "payload": payload,
        "synced_at": datetime.now(timezone.utc).isoformat(),
    }
    if set_xg_source:
        body["xg_source"] = "xgscore"
    if dry_run:
        return
    try:
        rest(
            env,
            "PATCH",
            (
                "glpm_match_team_stats?"
                f"match_sm_id=eq.{match_sm_id}&team_sm_id=eq.{team_sm_id}"
            ),
            body,
            prefer="return=minimal",
        )
    except RuntimeError as e:
        if set_xg_source and "23514" in str(e):
            body.pop("xg_source", None)
            rest(
                env,
                "PATCH",
                (
                    "glpm_match_team_stats?"
                    f"match_sm_id=eq.{match_sm_id}&team_sm_id=eq.{team_sm_id}"
                ),
                body,
                prefer="return=minimal",
            )
        else:
            raise


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dir", required=True, help="Folder of saved xGscore HTML pages")
    ap.add_argument("--season-id", type=int, required=True, help="SportMonks season id")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument(
        "--only",
        action="append",
        default=[],
        help="Only parse HTML filenames containing this substring (repeatable)",
    )
    ap.add_argument(
        "--xgscore-league",
        default=None,
        help="Only fixtures from this xGscore path (epl, serie-a, bundesliga, eredivisie, la-liga)",
    )
    ap.add_argument(
        "--year",
        type=int,
        default=2026,
        help="Year used when xGscore shows 'Mon DD' without a year (default 2026)",
    )
    ap.add_argument(
        "--allow-score-mismatch",
        action="store_true",
        help="Still write xG when xGscore score differs from DB (default: skip)",
    )
    args = ap.parse_args()

    load_env_local()
    folder = Path(args.dir).expanduser().resolve()
    if not folder.is_dir():
        raise SystemExit(f"Not a directory: {folder}")

    fixtures = parse_xgscore_dir(
        folder,
        default_year=args.year,
        only_substrings=args.only or None,
        xgscore_league=args.xgscore_league,
    )
    env = rest_env()
    team_index = build_team_index(env, args.season_id)
    matches = load_season_matches(env, args.season_id)
    ft = [
        m
        for m in matches
        if str(m.get("status") or "")
        in ("Full Time", "FT", "AET", "After Extra Time", "After Pen.")
    ]
    stats_by = load_stats_for_matches(env, [int(m["sm_id"]) for m in ft])

    by_date: dict[str, list[dict[str, Any]]] = {}
    for m in ft:
        kick = str(m.get("kickoff_at") or "")
        day = kick[:10]
        if day:
            by_date.setdefault(day, []).append(m)

    counts: Counter[str] = Counter()
    examples: list[str] = []

    for fx in fixtures:
        home_id = resolve_team_id(team_index, fx["home_name"])
        away_id = resolve_team_id(team_index, fx["away_name"])
        if home_id is None or away_id is None:
            counts["unresolved_team"] += 1
            if len(examples) < 30:
                examples.append(
                    f"unresolved {fx['date']} {fx['home_name']} vs {fx['away_name']}"
                )
            continue

        candidates = [
            m
            for m in by_date.get(fx["date"], [])
            if int(m["home_team_sm_id"]) == home_id
            and int(m["away_team_sm_id"]) == away_id
        ]
        if not candidates:
            d0 = date.fromisoformat(fx["date"])
            nearby = []
            for delta in (-1, 1):
                day = (d0 + timedelta(days=delta)).isoformat()
                nearby.extend(
                    m
                    for m in by_date.get(day, [])
                    if int(m["home_team_sm_id"]) == home_id
                    and int(m["away_team_sm_id"]) == away_id
                )
            candidates = nearby
        if not candidates:
            score_hits = [
                m
                for m in ft
                if int(m["home_team_sm_id"]) == home_id
                and int(m["away_team_sm_id"]) == away_id
                and m.get("home_score") is not None
                and m.get("away_score") is not None
                and int(m["home_score"]) == fx["home_goals"]
                and int(m["away_score"]) == fx["away_goals"]
            ]
            if len(score_hits) == 1:
                candidates = score_hits
                counts["matched_by_score"] += 1
        if not candidates:
            counts["no_db_match"] += 1
            if len(examples) < 40:
                examples.append(
                    f"no DB match {fx['date']} {fx['home_name']} {fx['home_goals']}-"
                    f"{fx['away_goals']} {fx['away_name']}"
                )
            continue
        if len(candidates) > 1:
            counts["ambiguous"] += 1
            continue

        match = candidates[0]
        mid = int(match["sm_id"])
        db_hg = match.get("home_score")
        db_ag = match.get("away_score")
        if (
            db_hg is not None
            and db_ag is not None
            and (int(db_hg) != fx["home_goals"] or int(db_ag) != fx["away_goals"])
            and not args.allow_score_mismatch
        ):
            counts["score_mismatch"] += 1
            if len(examples) < 40:
                examples.append(
                    f"score mismatch id={mid} DB {db_hg}-{db_ag} vs xGscore "
                    f"{fx['home_goals']}-{fx['away_goals']} "
                    f"{fx['home_name']}/{fx['away_name']}"
                )
            continue

        rows = stats_by.get(mid, [])
        if len(rows) < 2:
            counts["missing_stats"] += 1
            continue
        if any(is_provider_row(r) for r in rows):
            counts["skipped_provider"] += 1
            continue

        home_row = next((r for r in rows if r.get("is_home")), None)
        away_row = next((r for r in rows if not r.get("is_home")), None)
        if not home_row or not away_row:
            counts["missing_stats"] += 1
            continue

        try:
            patch_team_xg(
                env,
                match_sm_id=mid,
                team_sm_id=int(home_row["team_sm_id"]),
                xg=fx["home_xg"],
                xg_conceded=fx["away_xg"],
                prev_payload=home_row.get("payload")
                if isinstance(home_row.get("payload"), dict)
                else {},
                dry_run=args.dry_run,
                set_xg_source=True,
            )
            patch_team_xg(
                env,
                match_sm_id=mid,
                team_sm_id=int(away_row["team_sm_id"]),
                xg=fx["away_xg"],
                xg_conceded=fx["home_xg"],
                prev_payload=away_row.get("payload")
                if isinstance(away_row.get("payload"), dict)
                else {},
                dry_run=args.dry_run,
                set_xg_source=True,
            )
            counts["updated"] += 1
            if len(examples) < 15:
                examples.append(
                    f"{'DRY ' if args.dry_run else ''}updated {fx['date']} "
                    f"{fx['home_name']} {fx['home_xg']}/{fx['away_xg']} {fx['away_name']} "
                    f"id={mid}"
                )
        except Exception as e:
            counts["error"] += 1
            examples.append(f"error id={mid}: {e}")

    print(
        json.dumps(
            {
                "season_id": args.season_id,
                "dir": str(folder),
                "xgscore_league": args.xgscore_league,
                **counts,
            },
            indent=2,
        )
    )
    for line in examples[:25]:
        print(line)
    return 1 if counts.get("error") else 0


if __name__ == "__main__":
    sys.exit(main())
