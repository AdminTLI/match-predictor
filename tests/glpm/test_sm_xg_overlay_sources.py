import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "glpm_import_sm_xg_season_ratings",
    ROOT / "scripts" / "glpm_import_sm_xg_season_ratings.py",
)
mod = importlib.util.module_from_spec(spec)
assert spec.loader is not None
spec.loader.exec_module(mod)


def test_manual_xgscore_payload_is_usable():
    assert (
        mod._is_proxy_xg({"xg_from_xgscore": True, "xg_proxy": True}, None) is False
    )


def test_footystats_source_and_payload_are_usable():
    assert mod._is_proxy_xg({}, "footystats") is False
    assert mod._is_proxy_xg({"xg_from_footystats": True}, None) is False
    assert mod._is_proxy_xg({"xg_provider": "footystats"}, None) is False


def test_shot_proxy_is_not_usable():
    assert mod._is_proxy_xg({"xg_proxy": True}, None) is True
    assert mod._is_proxy_xg({"xg_from_proxy": True}, None) is True


def test_sportmonks_column_is_usable():
    assert mod._is_proxy_xg({}, "sportmonks") is False
