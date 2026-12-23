import numpy as np
import pytest

from src.image_processing import ImageCleaner

METHODS = ("light", "medium", "aggressive")


@pytest.mark.parametrize("method", METHODS)
def test_cleaning_does_not_depend_on_the_batch(cond_gen, method):
    raw = cond_gen.generate(3, n_samples=3, clean_images=False)
    alone = ImageCleaner.combined_cleaning(raw[:1], method=method)
    batch = ImageCleaner.combined_cleaning(raw, method=method)
    np.testing.assert_allclose(batch[0], alone[0])


@pytest.mark.parametrize("method", METHODS)
def test_blank_image_stays_blank(method):
    out = ImageCleaner.combined_cleaning(np.zeros((1, 28, 28)), method=method)
    assert out.shape == (1, 28, 28) and not out.any()


def test_small_components_are_removed():
    img = np.zeros((1, 28, 28))
    img[0, 5:15, 10] = 1
    img[0, 20, 20:27] = 1
    out = ImageCleaner.remove_small_components(img, min_size=8)
    assert out[0, 5:15, 10].all() and not out[0, 20].any()
