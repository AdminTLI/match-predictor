#!/usr/bin/env python3
"""
Write current minutes-weighted keeper ratings onto the latest team vectors.

Bayesian smoothing can lag after a keeper-model change, so the live team GK
rating is refreshed from player-level prevention ratings.

Usage:
  python3 scripts/glpm_refresh_team_gk_from_players.py --season-id 28083
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


def _load_dotenv() -> None:
    for path in (REPO_ROOT / ".env.local", REPO_ROOT / ".env"):
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, val = line.partition("=")
            key = key.strip()
            val = val.strip().strip("'").strip('"')
            if key and key not in __import__("os").environ:
                __import__("os").environ[key] = val


def main() -> int:
    parser = argparse.ArgumentParser(description="Refresh team GK from player ratings")
    parser.add_argument("--season-id", type=int, required=True)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    _load_dotenv()
    from core.io import get_supabase_client, load_gk_minutes, load_player_gk_ratings
    from core.vector_assembly import aggregate_team_goalkeeper

    client = get_supabase_client()
    player_gk = load_player_gk_ratings(client, season_id=args.season_id)
    minutes = load_gk_minutes(client, season_id=args.season_id)
    if player_gk.empty:
        print("No player GK ratings for season", args.season_id)
        return 1

    vectors = (
        client.table("glpm_team_rating_vectors")
        .select("team_sm_id,season_id,as_of_date,r_goalkeeper,metadata")
        .eq("season_id", args.season_id)
        .execute()
        .data
        or []
    )
    if not vectors:
        print("No rating vectors for season", args.season_id)
        return 1

    latest_as_of = max(str(v["as_of_date"])[:10] for v in vectors)
    latest = [v for v in vectors if str(v["as_of_date"])[:10] == latest_as_of]
    now = datetime.now(timezone.utc).isoformat()
    updated = 0
    for row in latest:
        team_id = int(row["team_sm_id"])
        meta = aggregate_team_goalkeeper(
            player_gk,
            minutes,
            team_sm_id=team_id,
            season_id=args.season_id,
            as_of_date=latest_as_of,
        )
        if meta is None:
            continue
        rating = round(float(meta.current_value), 2)
        payload_meta = row.get("metadata") if isinstance(row.get("metadata"), dict) else {}
        gk_meta = dict(payload_meta.get("goalkeeper") or {})
        gk_meta.update(
            {
                "current_value": rating,
                "confidence": float(meta.confidence),
                "variance": float(meta.variance),
                "last_updated": latest_as_of,
                "matches_used": int(meta.matches_used),
            }
        )
        payload_meta = {**payload_meta, "goalkeeper": gk_meta, "gk_source": "player_prevention"}
        print(
            f"team {team_id}: {row.get('r_goalkeeper')} -> {rating}"
        )
        if args.dry_run:
            continue
        client.table("glpm_team_rating_vectors").update(
            {
                "r_goalkeeper": rating,
                "metadata": payload_meta,
                "updated_at": now,
            }
        ).eq("team_sm_id", team_id).eq("season_id", args.season_id).eq(
            "as_of_date", latest_as_of
        ).execute()
        updated += 1

    print(f"Updated {updated} team GK ratings @ {latest_as_of}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
