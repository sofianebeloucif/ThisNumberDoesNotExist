import json
import shutil
from pathlib import Path

import numpy as np
import pytest
from sklearn.neighbors import KernelDensity

from scripts.export_web_model import (EXPORTED_FILES, HIST_RANGE, _histogram,
                                      check, load_web_model)

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "web"


@pytest.fixture(scope="module")
def meta():
    return json.loads((WEB_DIR / "model.json").read_text())


@pytest.fixture
def export_copy(tmp_path):
    for name in EXPORTED_FILES:
        (tmp_path / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / name, tmp_path / name)
    return tmp_path


def test_binary_size(meta):
    expected = 4 * (50 * 784 + 784) + 50000 * 50
    assert meta["byteLength"] == (WEB_DIR / "model.bin").stat().st_size == expected


def test_decoded_images_stay_close_to_the_original(cond_gen):
    model = load_web_model(WEB_DIR)

    def images(points, components, mean):
        return np.clip(points @ components + mean, 0, 1)

    for digit, info in enumerate(model["digits"]):
        original = np.asarray(cond_gen.kde_models[digit].tree_.data)[:200]
        decoded = model["points"][info["offset"]:][:200]
        error = np.abs(
            images(decoded, model["components"], model["mean"])
            - images(original, cond_gen.pca.components_, cond_gen.pca.mean_)
        )
        assert error.max() < 0.02


def test_quantiles_and_histogram(meta):
    assert len(meta["digits"]) == 10
    for d in meta["digits"]:
        assert d["quantiles"] == sorted(d["quantiles"]) and len(d["quantiles"]) == 101
        assert len(d["hist"]) == 30 and sum(d["hist"]) == pytest.approx(100, abs=0.5)


@pytest.mark.parametrize("outlier", [HIST_RANGE[0] - 5, HIST_RANGE[1] + 5])
def test_histogram_rejects_a_range_that_misses_draws(outlier):
    densities = np.full(2000, np.mean(HIST_RANGE))
    densities[:20] = outlier  # exactly 1%: accepted
    assert sum(_histogram(3, densities)) == pytest.approx(100)

    densities[20] = outlier
    with pytest.raises(ValueError, match="digit 3.*HIST_RANGE"):
        _histogram(3, densities)


def test_densities_are_exact(brute_force_log_density):
    # scikit-learn's default tree is off by several units on some draws
    model = load_web_model(WEB_DIR)
    cases = json.loads(
        (ROOT / "tests" / "fixtures" / "reference.json").read_text())

    assert [c["digit"] for c in cases] == list(range(10))
    for case, info in zip(cases, model["digits"]):
        points = model["points"][info["offset"]:][:info["count"]]
        exact = brute_force_log_density(
            np.array([case["z"]]), points, model["bandwidth"])
        assert case["logDensity"] == pytest.approx(exact[0], abs=1e-5)


def test_quantiles_come_from_exact_densities(brute_force_log_density):
    model = load_web_model(WEB_DIR)
    info = model["digits"][3]
    points = model["points"][info["offset"]:][:info["count"]]
    draws = KernelDensity(bandwidth=model["bandwidth"]).fit(points).sample(
        2000, random_state=0)
    exact = brute_force_log_density(draws, points, model["bandwidth"])

    assert info["quantiles"] == pytest.approx(
        np.percentile(exact, np.arange(101)), abs=1e-5)


def test_check_mode_accepts_the_committed_files(export_copy):
    assert check(export_copy)


def test_check_mode_detects_a_change(export_copy):
    path = export_copy / "web" / "model.bin"
    data = bytearray(path.read_bytes())
    data[-1] ^= 1  # last coordinate of the last point
    path.write_bytes(bytes(data))

    assert not check(export_copy)


@pytest.mark.parametrize("name, keys", [
    ("web/model.json", ("digits", 3, "quantiles", 25)),
    ("tests/fixtures/reference.json", (3, "raw", 400)),
])
def test_check_mode_compares_json_values(export_copy, name, keys):
    path = export_copy / name
    content = json.loads(path.read_text())
    target = content
    for key in keys[:-1]:
        target = target[key]
    target[keys[-1]] += 0.01
    path.write_text(json.dumps(content))

    assert not check(export_copy)


def test_check_mode_detects_a_missing_file(export_copy):
    (export_copy / "tests" / "fixtures" / "reference.json").unlink()

    assert not check(export_copy)
