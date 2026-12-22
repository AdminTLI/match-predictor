#!/usr/bin/env python3
"""
Import per-team xG from saved FootyStats fixtures HTML into glpm_match_team_stats.

Only writes rows that are still shot-proxy / missing. Existing SportMonks,
Understat, xGscore, or Wyscout provider rows are left alone.

Usage:
  python3 scripts/glpm_import_footystats_xg_folder.py \
    --dir "/Users/danishsamsudin/Downloads/xG Gameweeks"
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

# Reuse REST + name matching from the xGscore importer.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from glpm_import_xgscore_folder import (  # noqa: E402
    NAME_ALIASES,
    build_team_index,
    is_provider_row,
    load_env_local,
    load_season_matches,
    load_stats_for_matches,
    normalize_name,
    rest,
    rest_env,
    resolve_team_id,
)

ROOT = Path(__file__).resolve().parents[1]

FILE_SEASON: list[tuple[str, int, str]] = [
    ("premier league", 28083, "Premier League"),
    ("championship", 27903, "Championship"),
    ("eerste divisie", 28037, "Eerste Divisie"),
    ("ekstraklasa", 27919, "Ekstraklasa"),
    ("la liga", 27965, "La Liga"),
    ("serie a", 27895, "Serie A"),
    ("bundesliga", 28321, "Bundesliga"),
    ("eredivisie", 27958, "Eredivisie"),
]

RESULT_ROW_RE = re.compile(
    r'<div class="lgf-m r"[^>]*>(.*?)</div>\s*(?=<div class="lgf-m|\Z)',
    re.S,
)
TEAM_RE = re.compile(
    r'<a class="nm[^"]*"[^>]*>([^<]+)</a>.*?<b class="sc">(\d+)</b>',
    re.S,
)
PAIR_RE = re.compile(
    r'<span class="c(?![^"]*lk)[^"]*">\s*'
    r"<i[^>]*>\s*([0-9.]+)\s*</i>\s*"
    r"<i[^>]*>\s*([0-9.]+)\s*</i>",
    re.S,
)
WHEN_RE = re.compile(r"<b>([A-Za-z]{3}\s+\d{1,2}\s+[A-Za-z]{3})</b>")
MONTH = {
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

EXTRA_ALIASES: dict[str, list[str]] = {
    "lincoln city": ["lincoln city"],
    "west bromwich albion": ["west bromwich albion"],
    "wolverhampton wanderers": ["wolverhampton wanderers"],
    "queens park rangers": ["queens park rangers"],
    "west ham united": ["west ham united"],
    "sheffield united": ["sheffield united"],
    "birmingham city": ["birmingham city"],
    "bristol city": ["bristol city"],
    "charlton athletic": ["charlton athletic"],
    "derby county": ["derby county"],
    "preston north end": ["preston north end"],
    "blackburn rovers": ["blackburn rovers"],
    "bolton wanderers": ["bolton wanderers"],
    "cardiff city": ["cardiff city"],
    "swansea city": ["swansea city"],
    "norwich city": ["norwich city"],
    "stoke city": ["stoke city"],
    "millwall": ["millwall"],
    "wrexham": ["wrexham"],
    "katowice": ["gks katowice", "katowice"],
    "cracovia krakow": ["cracovia"],
    "wisla krakow": ["wisla krakow"],
    "wieczysta krakow": ["wieczysta krakow"],
    "slask wroclaw": ["slask wroclaw"],
    "jong psv": ["jong psv"],
    "jong ajax": ["jong ajax"],
    "jong az": ["jong az"],
    "jong fc utrecht": ["jong fc utrecht"],
    "heracles almelo": ["heracles", "heracles almelo"],
    "almere city": ["almere city"],
    "rkc waalwijk": ["rkc waalwijk"],
    "roda jc kerkrade": ["roda jc kerkrade", "roda jc"],
    "fc den bosch": ["fc den bosch", "den bosch"],
    "fc eindhoven": ["fc eindhoven"],
    "fc dordrecht": ["fc dordrecht"],
    "fc volendam": ["fc volendam"],
    "fc emmen": ["fc emmen"],
    "helmond sport": ["helmond sport"],
    "de graafschap": ["de graafschap"],
    "top oss": ["top oss"],
    "vvv-venlo": ["vvv venlo", "vvv-venlo"],
    "mvv maastricht": ["mvv maastricht"],
    "nac breda": ["nac breda"],
    "paderborn": ["sc paderborn 07", "paderborn"],
    "elversberg": ["sv 07 elversberg", "elversberg"],
    "fc koln": ["1 fc koln", "fc koln", "koln"],
    "rb leipzig": ["rb leipzig"],
    "malaga": ["malaga", "malaga cf"],
    "racing santander": ["racing santander"],
    "cagliari": ["cagliari"],
    "venezia": ["venezia"],
    "lecce": ["lecce"],
    "sassuolo": ["sassuolo"],
    "como": ["como"],
    "bologna": ["bologna"],
    "widzew lodz": ["widzew lodz"],
    "borussia m gladbach": ["borussia monchengladbach"],
    "bayer leverkusen": ["bayer 04 leverkusen", "bayer leverkusen"],
    "koln": ["fc koln", "1 fc koln", "koln"],
    "augsburg": ["fc augsburg", "augsburg"],
    "stuttgart": ["vfb stuttgart", "stuttgart"],
    "mainz 05": ["fsv mainz 05", "mainz"],
    "union berlin": ["fc union berlin", "union berlin"],
    "utrecht ii": ["jong fc utrecht"],
    "psv ii": ["jong psv"],
    "az ii": ["jong az"],
    "ajax ii": ["jong ajax"],
    "oss": ["top oss"],
    "eindhoven": ["fc eindhoven"],
    "vvv": ["vvv venlo"],
    "emmen": ["fc emmen"],
    "mvv": ["mvv maastricht"],
    "dordrecht": ["fc dordrecht"],
    "den bosch": ["fc den bosch"],
    "volendam": ["fc volendam"],
    "heracles": ["heracles almelo"],
    "inter milan": ["inter"],
    "brighton and hove albion": ["brighton hove albion", "brighton"],
    "ac milan": ["ac milan", "milan"],
    "atletico madrid": ["atletico de madrid", "atletico madrid"],
    "sevilla fc": ["sevilla"],
    "malaga cf": ["malaga"],
    "athletic club": ["athletic club"],
    "deportivo alaves": ["deportivo alaves", "alaves"],
    "celta de vigo": ["celta de vigo", "celta"],
}


def season_for_filename(name: str) -> tuple[int, str] | None:
    n = name.casefold()
    for needle, sid, label in FILE_SEASON:
        if needle in n:
            return sid, label
    return None


def parse_when(label: str, year: int) -> str | None:
    parts = label.strip().split()
    if len(parts) != 3:
        return None
    mon = MONTH.get(parts[2][:3].lower())
    if mon is None:
        return None
    try:
        day = int(parts[1])
    except ValueError:
        return None
    return f"{year:04d}-{mon:02d}-{day:02d}"


def parse_result_row(block: str, *, year: int) -> dict[str, Any] | None:
    teams = TEAM_RE.findall(block)
    if len(teams) < 2:
        return None
    home_name, home_goals = html.unescape(teams[0][0]).strip(), int(teams[0][1])
    away_name, away_goals = html.unescape(teams[1][0]).strip(), int(teams[1][1])
    xg_home = xg_away = None
    for a, b in PAIR_RE.findall(block):
        if "." in a or "." in b:
            xg_home, xg_away = float(a), float(b)
            break
    if xg_home is None or xg_away is None:
        return None
    when_m = WHEN_RE.search(block)
    date_s = parse_when(when_m.group(1), year) if when_m else None
    if not date_s:
        return None
    return {
        "date": date_s,
        "home_name": home_name,
        "away_name": away_name,
        "home_goals": home_goals,
        "away_goals": away_goals,
        "home_xg": xg_home,
        "away_xg": xg_away,
    }


def parse_html(path: Path, *, year: int) -> list[dict[str, Any]]:
    html = path.read_text(encoding="utf-8", errors="replace")
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for m in RESULT_ROW_RE.finditer(html):
        row = parse_result_row(m.group(1), year=year)
        if not row:
            continue
        key = (
            f"{row['date']}:"
            f"{normalize_name(row['home_name'])}:"
            f"{normalize_name(row['away_name'])}"
        )
        if key in seen:
            continue
        seen.add(key)
        row["source_file"] = path.name
        out.append(row)
    return out


def apply_extra_aliases() -> None:
    for k, vals in EXTRA_ALIASES.items():
        NAME_ALIASES.setdefault(k, [])
        for v in vals:
            if v not in NAME_ALIASES[k]:
                NAME_ALIASES[k].append(v)


def import_season(
    env: dict[str, str],
    *,
    season_id: int,
    league_label: str,
    fixtures: list[dict[str, Any]],
    dry_run: bool,
    allow_score_mismatch: bool,
) -> Counter[str]:
    counts: Counter[str] = Counter()
    team_index = build_team_index(env, season_id)
    matches = load_season_matches(env, season_id)
    finished = [
        m
        for m in matches
        if m.get("home_score") is not None and m.get("away_score") is not None
    ]
    by_date: dict[str, list[dict[str, Any]]] = {}
    for m in finished:
        day = str(m.get("kickoff_at") or "")[:10]
        if day:
            by_date.setdefault(day, []).append(m)
    stats_by = load_stats_for_matches(env, [int(m["sm_id"]) for m in finished])

    examples: list[str] = []

    def remember(msg: str) -> None:
        if len(examples) < 25:
            examples.append(msg)

    for fx in fixtures:
        home_id = resolve_team_id(team_index, fx["home_name"])
        away_id = resolve_team_id(team_index, fx["away_name"])
        if home_id is None or away_id is None:
            counts["unresolved_team"] += 1
            remember(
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
            nearby: list[dict[str, Any]] = []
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
                for m in finished
                if int(m["home_team_sm_id"]) == home_id
                and int(m["away_team_sm_id"]) == away_id
                and int(m.get("home_score") or -1) == fx["home_goals"]
                and int(m.get("away_score") or -1) == fx["away_goals"]
            ]
            if len(score_hits) == 1:
                candidates = score_hits
                counts["matched_by_score"] += 1
        if not candidates:
            counts["no_db_match"] += 1
            remember(
                f"no DB match {fx['date']} {fx['home_name']} {fx['home_goals']}-"
                f"{fx['away_goals']} {fx['away_name']}"
            )
            continue
        if len(candidates) > 1:
            counts["ambiguous"] += 1
            continue

        match = candidates[0]
        mid = int(match["sm_id"])
        db_hg, db_ag = match.get("home_score"), match.get("away_score")
        if (
            db_hg is not None
            and db_ag is not None
            and (int(db_hg) != fx["home_goals"] or int(db_ag) != fx["away_goals"])
            and not allow_score_mismatch
        ):
            counts["score_mismatch"] += 1
            remember(
                f"score mismatch id={mid} DB {db_hg}-{db_ag} vs FS "
                f"{fx['home_goals']}-{fx['away_goals']} "
                f"{fx['home_name']}/{fx['away_name']}"
            )
            continue

        rows = stats_by.get(mid, [])
        home_row = next((r for r in rows if r.get("is_home")), None)
        away_row = next((r for r in rows if not r.get("is_home")), None)
        if not home_row or not away_row:
            counts["missing_stats"] += 1
            continue

        wrote = False
        for side, row, xg, xga in (
            ("home", home_row, fx["home_xg"], fx["away_xg"]),
            ("away", away_row, fx["away_xg"], fx["home_xg"]),
        ):
            if is_provider_row(row):
                counts[f"skipped_provider_{side}"] += 1
                continue
            payload = (
                row.get("payload") if isinstance(row.get("payload"), dict) else {}
            )
            payload = dict(payload)
            payload["xg_proxy"] = False
            payload["xg_provider"] = "footystats"
            payload["xg_from_footystats"] = True
            payload["xg_from_xgscore"] = False
            payload["xg_from_xgfixture"] = False
            if dry_run:
                counts[f"updated_{side}"] += 1
                wrote = True
                continue
            body = {
                "xg": round(float(xg), 4),
                "xg_conceded": round(float(xga), 4),
                "payload": payload,
                "synced_at": datetime.now(timezone.utc).isoformat(),
            }
            rest(
                env,
                "PATCH",
                (
                    "glpm_match_team_stats?"
                    f"match_sm_id=eq.{mid}&team_sm_id=eq.{int(row['team_sm_id'])}"
                ),
                body,
                prefer="return=minimal",
            )
            counts[f"updated_{side}"] += 1
            wrote = True
        if wrote:
            counts["updated_matches"] += 1
            remember(
                f"{'DRY ' if dry_run else ''}updated {fx['date']} "
                f"{fx['home_name']} {fx['home_xg']}/{fx['away_xg']} {fx['away_name']} "
                f"id={mid}"
            )
        else:
            counts["already_complete"] += 1

    print(json.dumps({"league": league_label, "season_id": season_id, **counts}, indent=2))
    for line in examples:
        print(line)
    return counts


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dir", required=True)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--year", type=int, default=2026)
    ap.add_argument("--allow-score-mismatch", action="store_true")
    args = ap.parse_args()

    apply_extra_aliases()
    load_env_local()
    folder = Path(args.dir).expanduser().resolve()
    if not folder.is_dir():
        raise SystemExit(f"Not a directory: {folder}")

    files = sorted(
        p
        for p in folder.iterdir()
        if p.is_file() and p.suffix.lower() in (".html", ".htm")
    )
    if not files:
        raise SystemExit(f"No HTML files in {folder}")

    env = rest_env()
    grand: Counter[str] = Counter()
    for path in files:
        mapped = season_for_filename(path.name)
        if not mapped:
            print(f"skip unrecognized file: {path.name}")
            continue
        season_id, label = mapped
        fixtures = parse_html(path, year=args.year)
        print(f"Parsed {len(fixtures)} FT rows from {path.name} -> {label}")
        if not fixtures:
            continue
        c = import_season(
            env,
            season_id=season_id,
            league_label=label,
            fixtures=fixtures,
            dry_run=args.dry_run,
            allow_score_mismatch=args.allow_score_mismatch,
        )
        grand.update(c)

    print(json.dumps({"total": dict(grand)}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
