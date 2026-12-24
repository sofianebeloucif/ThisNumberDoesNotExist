"""
Measure the conditional model on the MNIST test set

    python -m scripts.measure_quality path/to/mnist.npz

mnist.npz is the MNIST file distributed with Keras. This script does not
download it: training the models with TensorFlow leaves it in
~/.keras/datasets/, and it is also available at
https://storage.googleapis.com/tensorflow/tf-keras-datasets/mnist.npz

It prints two measures:

- how many generated digits a classifier recognizes as the intended digit,
  next to its accuracy on real digits. This shows whether the digits can be
  read, not whether they are new or varied;
- the mean log-density of the test images under the KDE of their digit, for
  several bandwidths. Higher is better.
"""
import argparse
import warnings

import numpy as np
from sklearn.exceptions import ConvergenceWarning
from sklearn.neural_network import MLPClassifier

from scripts.export_web_model import MODEL_PATH
from src.generator import ConditionalGenerator, exact_kde

SEED = 0
DRAWS_PER_DIGIT = 500
BANDWIDTHS = (0.3, 0.4, 0.5, 0.6, 0.7)


def load_mnist(path):
    """Training images, their labels, test images and their labels"""
    with np.load(path) as data:
        return (_scaled_rows(data["x_train"]), data["y_train"],
                _scaled_rows(data["x_test"]), data["y_test"])


def _rows(images):
    return images.reshape(len(images), -1)


def _scaled_rows(images):
    """One row per image, with pixels scaled from bytes to 0-1"""
    return _rows(images).astype(np.float32) / 255


def recognition_rates(classifier, images_by_digit):
    """Share of the images of each digit classified as that digit"""
    return {digit: float(np.mean(classifier.predict(_rows(images)) == digit))
            for digit, images in images_by_digit.items()}


def mean_log_density(points_by_digit, held_out, labels, bandwidth):
    """Mean exact log-density of held-out points, each under its own digit"""
    total = 0.0
    for digit, points in points_by_digit.items():
        kde = exact_kde(points, bandwidth)
        total += kde.score_samples(held_out[labels == digit]).sum()
    return total / len(held_out)


def main():
    parser = argparse.ArgumentParser(description=__doc__.strip().split("\n")[0])
    parser.add_argument("mnist", help="path to the mnist.npz file of Keras")
    x_train, y_train, x_test, y_test = load_mnist(parser.parse_args().mnist)
    generator = ConditionalGenerator.load(MODEL_PATH)

    classifier = MLPClassifier((256,), batch_size=500, max_iter=10,
                               random_state=SEED)
    # Few passes over the data are enough: stopping early is intended
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", ConvergenceWarning)
        classifier.fit(x_train, y_train)
    # KernelDensity.sample draws from the global random state of NumPy
    np.random.seed(SEED)
    # The defaults of generate() are those of the page
    images = {digit: generator.generate(digit, DRAWS_PER_DIGIT)
              for digit in generator.kde_models}
    rates = recognition_rates(classifier, images)

    print(f"\nRecognized as the intended digit ({DRAWS_PER_DIGIT} draws each)")
    for digit, rate in rates.items():
        print(f"  {digit}: {rate:.1%}")
    print(f"  All generated digits: {np.mean(list(rates.values())):.1%}")
    print(f"  MNIST test images: {classifier.score(x_test, y_test):.1%}")

    points = {digit: np.asarray(kde.tree_.data)
              for digit, kde in generator.kde_models.items()}
    held_out = generator.pca.transform(x_test)
    print("\nMean log-density of the MNIST test images")
    for bandwidth in BANDWIDTHS:
        density = mean_log_density(points, held_out, y_test, bandwidth)
        print(f"  bandwidth {bandwidth}: {density:.1f}")


if __name__ == "__main__":
    main()
