from models.ratings.match_status import matches_before, finished_matches


def test_matches_before_excludes_cutoff_and_later():
    rows = [
        {"match_date": "2026-09-01", "status": "FT"},
        {"match_date": "2026-10-01", "status": "FT"},
        {"match_date": "2026-10-02", "status": "FT"},
    ]
    kept = matches_before(rows, "2026-10-02")
    assert [r["match_date"] for r in kept] == ["2026-09-01", "2026-10-01"]


def test_matches_before_none_passthrough():
    rows = [{"match_date": "2026-09-01"}]
    assert matches_before(rows, None) == rows


def test_finished_then_until_date():
    rows = [
        {"match_date": "2026-09-01", "status": "Full Time"},
        {"match_date": "2026-09-01", "status": "NS"},
        {"match_date": "2026-11-01", "status": "FT"},
    ]
    kept = matches_before(finished_matches(rows), "2026-10-01")
    assert len(kept) == 1
    assert kept[0]["match_date"] == "2026-09-01"
