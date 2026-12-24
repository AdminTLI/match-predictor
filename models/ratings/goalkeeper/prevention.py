"""
Season goalkeeper ratings from goals conceded vs expected.

Primary signal: PSxG faced minus goals conceded (xG conceded if PSxG is missing).
Rates are per 90 and shrunk toward league-average prevention when minutes are thin.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from models.ratings.scale import GlpmCalibrator

# ~5 full matches of evidence before the raw rate is trusted.
SHRINK_MINUTES = 450.0
MIN_RATING = 20.0
MAX_RATING = 100.0


def _finite(value: Any) -> float | None:
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if np.isfinite(v) else None


def expected_conceded(row: pd.Series) -> float | None:
    psxg = _finite(row.get("psxg_faced"))
    if psxg is not None:
        return psxg
    return _finite(row.get("xg_conceded"))


def match_goals_prevented(row: pd.Series) -> float | None:
    expected = expected_conceded(row)
    conceded = _finite(row.get("goals_conceded"))
    if expected is None or conceded is None:
        raw = _finite(row.get("goals_prevented"))
        return raw
    return expected - conceded


def season_prevention_table(
    match_frame: pd.DataFrame,
    *,
    shrink_minutes: float = SHRINK_MINUTES,
) -> pd.DataFrame:
    """One row per keeper: minutes, goals, expected, prevented, shrunk p90."""
    if match_frame.empty:
        return pd.DataFrame(
            columns=[
                "player_sm_id",
                "team_sm_id",
                "minutes",
                "matches",
                "goals_conceded",
                "expected_conceded",
                "goals_prevented",
                "prevented_p90",
                "prevented_p90_shrunk",
            ]
        )

    rows: list[dict[str, Any]] = []
    work = match_frame.copy()
    for player_id, hist in work.groupby("player_sm_id"):
        minutes = 0.0
        conceded = 0.0
        expected = 0.0
        prevented = 0.0
        used = 0
        team_id = None
        for _, row in hist.iterrows():
            gp = match_goals_prevented(row)
            mins = _finite(row.get("minutes_played")) or 0.0
            if gp is None or mins <= 0:
                continue
            exp = expected_conceded(row)
            gc = _finite(row.get("goals_conceded"))
            minutes += mins
            prevented += gp
            if exp is not None:
                expected += exp
            if gc is not None:
                conceded += gc
            used += 1
            if team_id is None and pd.notna(row.get("team_sm_id")):
                team_id = int(row["team_sm_id"])
        if used == 0 or minutes <= 0:
            continue
        p90 = prevented / minutes * 90.0
        weight = minutes / (minutes + float(shrink_minutes))
        rows.append(
            {
                "player_sm_id": int(player_id),
                "team_sm_id": team_id,
                "minutes": minutes,
                "matches": used,
                "goals_conceded": conceded,
                "expected_conceded": expected,
                "goals_prevented": prevented,
                "prevented_p90": p90,
                "prevented_p90_shrunk": weight * p90,
            }
        )
    return pd.DataFrame(rows)


def calibrate_prevention_ratings(
    prevention: pd.DataFrame,
    *,
    model_version: str = "gk_v2",
) -> tuple[pd.DataFrame, GlpmCalibrator | None]:
    """Map shrunk prevention rates onto the GLPM 0-100 scale."""
    out = prevention.copy()
    if out.empty:
        out["rating_goalkeeper"] = []
        return out, None
    scores = out["prevented_p90_shrunk"].astype(float).to_numpy()
    finite = scores[np.isfinite(scores)]
    if finite.size == 0:
        out["rating_goalkeeper"] = np.nan
        return out, None
    cal = GlpmCalibrator(version=model_version)
    cal.fit(finite)
    ratings = []
    for score in scores:
        if not np.isfinite(score):
            ratings.append(np.nan)
            continue
        ratings.append(float(np.clip(cal.transform_one(float(score)), MIN_RATING, MAX_RATING)))
    out["rating_goalkeeper"] = ratings
    return out, cal
