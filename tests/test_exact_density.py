import numpy as np
import pytest
from scipy.spatial.distance import cdist
from scipy.special import logsumexp

from src.generator import ConditionalGenerator, GlobalGenerator


def brute_force_log_density(draws, points, bandwidth):
    """Gaussian KDE summed point by point"""
    sq = cdist(draws, points, "sqeuclidean")
    norm = len(points) * (2 * np.pi * bandwidth**2) ** (points.shape[1] / 2)
    return logsumexp(-sq / (2 * bandwidth**2), axis=1) - np.log(norm)


def assert_exact(kde):
    draws = kde.sample(500, random_state=0)
    expected = brute_force_log_density(
        draws, np.asarray(kde.tree_.data), kde.bandwidth)
    np.testing.assert_allclose(
        kde.score_samples(draws), expected, rtol=0, atol=1e-6)


@pytest.mark.parametrize("digit", [0, 3, 6])
def test_loaded_conditional_densities_are_exact(cond_gen, digit):
    assert_exact(cond_gen.kde_models[digit])


def test_loaded_global_densities_are_exact(global_gen):
    assert_exact(global_gen.kde)


def test_fitted_densities_are_exact():
    # Clustered data in 50 dimensions, where the default tree goes wrong
    rng = np.random.default_rng(0)
    centers = rng.normal(0, 3, (10, 50))
    labels = rng.integers(0, 10, 3000)
    X = (centers[labels] + rng.normal(0, 1, (3000, 50))) @ rng.normal(0, 0.2, (50, 784))

    conditional = ConditionalGenerator(bandwidth=0.5)
    conditional.fit(X, np.zeros(len(X), dtype=int))
    assert_exact(conditional.kde_models[0])

    single = GlobalGenerator(bandwidth=0.5)
    single.fit(X)
    assert_exact(single.kde)
