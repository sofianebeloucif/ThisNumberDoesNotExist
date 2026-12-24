"""
Export the conditional model for the browser demo

    python -m scripts.export_web_model          write the files
    python -m scripts.export_web_model --check  compare them, write nothing

model.bin holds, little-endian: the PCA components (float32, 50 x 784), the
PCA mean (float32, 784), then the KDE training points grouped by digit, one
byte per coordinate. model.json describes how to read them. reference.json
holds the values the JavaScript implementation is tested against.
"""
import argparse
import functools
import json
import sys
from pathlib import Path

import numpy as np

from src.generator import (ConditionalGenerator, calibration_densities,
                         exact_kde)
from src.image_processing import ImageCleaner

ROOT = Path(__file__).resolve().parent.parent
MODEL_PATH = ROOT / "models" / "conditional_generator.pkl"

MODEL_JSON = "web/model.json"
MODEL_BIN = "web/model.bin"
REFERENCE_JSON = "tests/fixtures/reference.json"
EXPORTED_FILES = (MODEL_JSON, MODEL_BIN, REFERENCE_JSON)

# Log-densities covered by the chart of the page, chosen for a bandwidth of 0.5
HIST_RANGE = (-60, -30)
HIST_BINS = 30
# Share of the draws of a digit that may fall outside of HIST_RANGE
MAX_OUTLIERS = 0.01
# Digit d takes its reference draw with seed REFERENCE_SEED + d
REFERENCE_SEED = 1
# Absorbs rounding differences between library versions
TOLERANCE = 1e-3


def _decode(codes, lo, hi):
    return lo + codes / 255 * (hi - lo)


def _split_binary(data, n_components, n_pixels):
    """PCA components, PCA mean and point codes stored in model.bin"""
    n_floats = n_components * n_pixels + n_pixels
    floats = np.frombuffer(data, dtype="<f4", count=n_floats)
    codes = np.frombuffer(data, dtype=np.uint8, offset=floats.nbytes)
    components, mean = np.split(floats, [n_components * n_pixels])
    return (components.reshape(n_components, n_pixels), mean,
            codes.reshape(-1, n_components))


def load_web_model(directory):
    """
    Read back model.json and model.bin

    Returns the content of model.json plus "components", "mean" and "points",
    the decoded KDE points of all digits.
    """
    directory = Path(directory)
    meta = json.loads((directory / "model.json").read_text())
    components, mean, codes = _split_binary(
        (directory / "model.bin").read_bytes(),
        meta["nComponents"], meta["nPixels"])
    points = _decode(codes, np.array(meta["lo"]), np.array(meta["hi"]))
    return {**meta, "components": components, "mean": mean, "points": points}


def _histogram(digit, densities):
    """Share of the densities in each bin, in %, outliers in the end bins"""
    low, high = HIST_RANGE
    outliers = np.mean((densities < low) | (densities > high))
    if outliers > MAX_OUTLIERS:
        raise ValueError(
            f"{outliers:.1%} of the draws of digit {digit} have a log-density "
            f"outside of HIST_RANGE {HIST_RANGE}: they go from "
            f"{np.min(densities):.1f} to {np.max(densities):.1f}. "
            f"Adjust HIST_RANGE to the new model.")
    counts, _ = np.histogram(np.clip(densities, *HIST_RANGE),
                             bins=HIST_BINS, range=HIST_RANGE)
    return np.round(100 * counts / len(densities), 2).tolist()


def _reference_case(digit, kde, components, mean):
    # Every value derives from z as written, which is what JavaScript reads
    z = np.round(kde.sample(1, random_state=REFERENCE_SEED + digit), 4)
    raw = np.clip(z @ components + mean, 0, 1)

    def pixels(images, decimals):
        return np.round(images, decimals).ravel().tolist()

    case = {
        "digit": digit,
        "z": z[0].tolist(),
        "logDensity": round(float(kde.score_samples(z)[0]), 6),
        "raw": pixels(raw, 5),
    }
    for method in ("light", "medium"):
        cleaned = ImageCleaner.combined_cleaning(
            raw.reshape(1, 28, 28), method=method)
        case[method] = pixels(cleaned, 4)
    return case


def _to_json(value):
    return (json.dumps(value, separators=(",", ":")) + "\n").encode()


@functools.lru_cache(maxsize=None)
def build_export():
    """Content of each exported file, keyed by its path in the repository"""
    generator = ConditionalGenerator.load(MODEL_PATH)
    digits = sorted(generator.kde_models)
    originals = [np.asarray(generator.kde_models[d].tree_.data) for d in digits]

    stacked = np.concatenate(originals)
    lo, hi = stacked.min(axis=0), stacked.max(axis=0)
    codes = np.round((stacked - lo) / (hi - lo) * 255).astype(np.uint8)

    components = generator.pca.components_.astype("<f4")
    mean = generator.pca.mean_.astype("<f4")
    binary = components.tobytes() + mean.tobytes() + codes.tobytes()

    # From here on, only what the browser will have: the decoded model
    components, mean = components.astype(float), mean.astype(float)
    points = _decode(codes, lo, hi)

    entries, cases, offset = [], [], 0
    for digit, original in zip(digits, originals):
        count = len(original)
        kde = exact_kde(points[offset:offset + count], generator.bandwidth)
        densities = calibration_densities(kde)
        quantiles = np.percentile(densities, np.arange(101))

        entries.append({
            "offset": offset,
            "count": count,
            "quantiles": np.round(quantiles, 6).tolist(),
            "hist": _histogram(digit, densities),
        })
        cases.append(_reference_case(digit, kde, components, mean))
        offset += count

    meta = {
        "nComponents": components.shape[0],
        "nPixels": components.shape[1],
        "bandwidth": generator.bandwidth,
        "byteLength": len(binary),
        "lo": lo.tolist(),
        "hi": hi.tolist(),
        "histRange": list(HIST_RANGE),
        "digits": entries,
    }
    return {
        MODEL_JSON: _to_json(meta),
        MODEL_BIN: binary,
        REFERENCE_JSON: _to_json(cases),
    }


def _json_matches(found, expected):
    """Same structure and integers, floats within the tolerance"""
    if isinstance(expected, dict):
        return (isinstance(found, dict) and found.keys() == expected.keys()
                and all(_json_matches(found[k], expected[k]) for k in expected))
    if isinstance(expected, list):
        return (isinstance(found, list) and len(found) == len(expected)
                and all(map(_json_matches, found, expected)))
    if isinstance(expected, float):
        return (isinstance(found, (int, float))
                and abs(found - expected) <= TOLERANCE)
    return found == expected


def _binary_matches(found, expected, meta):
    """Same points, PCA floats within the tolerance"""
    if len(found) != len(expected):
        return False
    shape = meta["nComponents"], meta["nPixels"]
    *found_floats, found_codes = _split_binary(found, *shape)
    *expected_floats, expected_codes = _split_binary(expected, *shape)
    return np.array_equal(found_codes, expected_codes) and all(
        np.allclose(f, e, rtol=0, atol=TOLERANCE)
        for f, e in zip(found_floats, expected_floats))


def check(root=ROOT):
    """Whether the files under root match a fresh export"""
    export = build_export()
    meta = json.loads(export[MODEL_JSON])
    matches = True

    for name, expected in export.items():
        path = Path(root) / name
        if not path.is_file():
            same = False
        elif name == MODEL_BIN:
            same = _binary_matches(path.read_bytes(), expected, meta)
        else:
            same = _json_matches(json.loads(path.read_bytes()),
                                 json.loads(expected))
        if not same:
            print(f"✗ {name} differs from a fresh export")
            matches = False

    return matches


def main():
    parser = argparse.ArgumentParser(description=__doc__.strip().split("\n")[0])
    parser.add_argument("--check", action="store_true",
                        help="compare the files without writing them")

    if parser.parse_args().check:
        if not check():
            sys.exit(1)
        print("✓ Exported files are up to date")
        return

    for name, content in build_export().items():
        path = ROOT / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        print(f"✓ {name}: {len(content):,} bytes")


if __name__ == "__main__":
    main()
