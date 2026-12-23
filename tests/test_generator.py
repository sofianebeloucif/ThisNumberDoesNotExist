import numpy as np
import pytest

from src.generator import sample_with_rejection


@pytest.mark.parametrize("digit", range(10))
@pytest.mark.parametrize("p", [10, 25, 50])
def test_conditional_acceptance_matches_percentile(cond_gen, digit, p):
    kde = cond_gen.kde_models[digit]
    d = kde.score_samples(kde.sample(1000, random_state=99))
    accepted = (d >= cond_gen.thresholds(digit)[p]).mean()
    assert accepted == pytest.approx(1 - p / 100, abs=0.06)


@pytest.mark.parametrize("p", [10, 25, 50])
def test_global_acceptance_matches_percentile(global_gen, p):
    kde = global_gen.kde
    d = kde.score_samples(kde.sample(1000, random_state=99))
    accepted = (d >= global_gen.thresholds()[p]).mean()
    assert accepted == pytest.approx(1 - p / 100, abs=0.06)


def test_generated_images_pass_the_filter_shape_and_range(cond_gen):
    img = cond_gen.generate(7, n_samples=4, percentile=50)
    assert img.shape == (4, 28, 28)
    assert img.min() >= 0 and img.max() <= 1


def test_impossible_threshold_raises(cond_gen):
    with pytest.raises(RuntimeError):
        sample_with_rejection(cond_gen.kde_models[0], 1, np.inf)


def test_unknown_percentile_raises(cond_gen):
    with pytest.raises(ValueError):
        cond_gen.generate(1, percentile=33)


def test_unknown_percentile_raises_for_global(global_gen):
    with pytest.raises(ValueError):
        global_gen.generate(percentile=33)
