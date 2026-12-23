from pathlib import Path

import pytest

from src.generator import ConditionalGenerator, GlobalGenerator

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"


@pytest.fixture(scope="session")
def cond_gen():
    return ConditionalGenerator.load(MODELS_DIR / "conditional_generator.pkl")


@pytest.fixture(scope="session")
def global_gen():
    return GlobalGenerator.load(MODELS_DIR / "global_generator.pkl")
