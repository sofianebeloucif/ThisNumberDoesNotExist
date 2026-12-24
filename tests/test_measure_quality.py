import numpy as np
import pytest

from scripts.measure_quality import (load_mnist, mean_log_density,
                                     recognition_rates)


def test_load_mnist_flattens_and_scales(tmp_path):
    train = np.zeros((3, 28, 28), dtype=np.uint8)
    train[0, 0, 1] = 255
    path = tmp_path / "mnist.npz"
    np.savez(path, x_train=train, y_train=[0, 1, 2],
             x_test=train[:2], y_test=[3, 4])

    x_train, y_train, x_test, y_test = load_mnist(path)

    assert x_train.shape == (3, 784) and x_test.shape == (2, 784)
    assert x_train[0, 1] == 1 and x_train.sum() == 1
    assert y_train.tolist() == [0, 1, 2] and y_test.tolist() == [3, 4]


def test_recognition_rates_compare_with_the_intended_digit():
    class FirstPixel:
        def predict(self, rows):
            return rows[:, 0]

    images = np.zeros((4, 28, 28))
    images[:, 0, 0] = [7, 7, 7, 1]

    assert recognition_rates(FirstPixel(), {7: images, 1: images}) == {
        7: 0.75, 1: 0.25}


def test_mean_log_density_uses_the_points_of_each_digit(
        brute_force_log_density):
    rng = np.random.default_rng(0)
    points = {0: rng.normal(size=(20, 3)), 1: rng.normal(5, 1, (30, 3))}
    held_out = rng.normal(size=(5, 3))
    labels = np.array([0, 1, 0, 0, 1])

    expected = np.mean([
        brute_force_log_density(held_out[[i]], points[label], 0.5)[0]
        for i, label in enumerate(labels)])

    assert mean_log_density(points, held_out, labels, 0.5) == pytest.approx(
        expected)
