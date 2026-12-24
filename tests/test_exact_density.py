import numpy as np
import pytest

from src.generator import ConditionalGenerator, GlobalGenerator


def assert_exact(kde, oracle):
    draws = kde.sample(500, random_state=0)
    expected = oracle(
        draws, np.asarray(kde.tree_.data), kde.bandwidth)
    np.testing.assert_allclose(
        kde.score_samples(draws), expected, rtol=0, atol=1e-6)


@pytest.mark.parametrize("digit", [0, 3, 6])
def test_loaded_conditional_densities_are_exact(
        cond_gen, brute_force_log_density, digit):
    assert_exact(cond_gen.kde_models[digit], brute_force_log_density)


def test_loaded_global_densities_are_exact(global_gen, brute_force_log_density):
    assert_exact(global_gen.kde, brute_force_log_density)


def test_fitted_densities_are_exact(brute_force_log_density):
    # Clustered data in 50 dimensions, where the default tree goes wrong
    rng = np.random.default_rng(0)
    centers = rng.normal(0, 3, (10, 50))
    labels = rng.integers(0, 10, 3000)
    X = (centers[labels] + rng.normal(0, 1, (3000, 50))) @ rng.normal(0, 0.2, (50, 784))

    conditional = ConditionalGenerator(bandwidth=0.5)
    conditional.fit(X, np.zeros(len(X), dtype=int))
    assert_exact(conditional.kde_models[0], brute_force_log_density)

    single = GlobalGenerator(bandwidth=0.5)
    single.fit(X)
    assert_exact(single.kde, brute_force_log_density)
