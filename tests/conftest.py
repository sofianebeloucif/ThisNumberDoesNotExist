from pathlib import Path

import numpy as np
import pytest
from scipy.spatial.distance import cdist
from scipy.special import logsumexp

from src.generator import ConditionalGenerator, GlobalGenerator

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"


@pytest.fixture(scope="session")
def cond_gen():
    return ConditionalGenerator.load(MODELS_DIR / "conditional_generator.pkl")


@pytest.fixture(scope="session")
def global_gen():
    return GlobalGenerator.load(MODELS_DIR / "global_generator.pkl")


def _brute_force_log_density(draws, points, bandwidth):
    """Gaussian KDE summed point by point, as the browser computes it"""
    sq = cdist(draws, points, "sqeuclidean")
    norm = len(points) * (2 * np.pi * bandwidth**2) ** (points.shape[1] / 2)
    return logsumexp(-sq / (2 * bandwidth**2), axis=1) - np.log(norm)


@pytest.fixture(scope="session")
def brute_force_log_density():
    """Reference for the densities, independent of scikit-learn"""
    return _brute_force_log_density
