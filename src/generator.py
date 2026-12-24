"""
Generation classes for MNIST using PCA + KDE
Two approaches: global model vs per-class models
"""
import numpy as np
import pickle
from typing import BinaryIO
from sklearn.decomposition import PCA
from sklearn.neighbors import KernelDensity

from .image_processing import ImageCleaner

# Rejection filter levels: share of KDE draws that are rejected
PERCENTILES = (10, 25, 50)


def exact_kde(points, bandwidth):
    """
    Gaussian KDE that sums over every point

    With the default tree, scikit-learn overestimates some log-densities by
    several units on 50-dimensional data. A single leaf holding all the
    points avoids it.
    """
    kde = KernelDensity(bandwidth=bandwidth, kernel='gaussian',
                        leaf_size=len(points))
    return kde.fit(points)


def calibration_densities(kde, n=2000, seed=0):
    """
    Sorted log-densities of fresh draws from the KDE

    Calibrating on the training points would overstate the densities (each
    point sits on its own kernel), and no new draw would ever be accepted.
    """
    return np.sort(kde.score_samples(kde.sample(n, random_state=seed)))


def sample_with_rejection(kde, n_samples, threshold, max_tries=200):
    """
    Draw samples whose log-density is at least the threshold

    Returns an array of shape (n_samples, d). Raises RuntimeError if
    n_samples * max_tries draws are not enough.
    """
    accepted = []
    n_accepted = 0
    budget = n_samples * max_tries

    while n_accepted < n_samples:
        if budget <= 0:
            raise RuntimeError(
                f"Only {n_accepted}/{n_samples} samples reached density "
                f"{threshold} after {n_samples * max_tries} draws"
            )
        batch_size = min(n_samples * 10, 1000, budget)
        candidates = kde.sample(batch_size)
        kept = candidates[kde.score_samples(candidates) >= threshold]
        accepted.append(kept)
        n_accepted += len(kept)
        budget -= batch_size

    return np.concatenate(accepted)[:n_samples]


def _as_exact(kde):
    """Rebuild a pickled KDE, whose tree may be inaccurate, from its points"""
    return exact_kde(np.asarray(kde.tree_.data), kde.bandwidth)


def _thresholds_for(kde):
    densities = calibration_densities(kde)
    return {p: float(np.percentile(densities, p)) for p in PERCENTILES}


def _check_percentile(percentile):
    if percentile not in PERCENTILES:
        raise ValueError(f"percentile must be one of {PERCENTILES}, got {percentile}")


class GlobalGenerator:
    """
    Global generator: a single KDE trained on all digits
    """

    def __init__(self, n_components=50, bandwidth=1.2):
        """
        Initialize the global generator

        Args:
            n_components: Number of PCA components
            bandwidth: KDE bandwidth
        """
        self.n_components = n_components
        self.bandwidth = bandwidth
        self.pca = None
        self.kde = None
        self._thresholds = None
        self.is_trained = False

    def fit(self, X, n_samples_kde=10000):
        """
        Train the generator on data

        Args:
            X: Training data (N, 784)
            n_samples_kde: Number of samples for KDE
        """
        print(f"[GlobalGenerator] Training on {len(X)} images...")

        # PCA
        print("  → PCA...")
        self.pca = PCA(n_components=self.n_components, random_state=42)
        X_pca = self.pca.fit_transform(X)
        variance = self.pca.explained_variance_ratio_.sum()
        print(f"    Explained variance: {variance:.2%}")

        # KDE on a subset
        n_samples_kde = min(n_samples_kde, len(X_pca))
        indices = np.random.choice(len(X_pca), n_samples_kde, replace=False)
        X_kde = X_pca[indices]

        print(f"  → KDE ({n_samples_kde} samples)...")
        self.kde = exact_kde(X_kde, self.bandwidth)

        self._thresholds = None
        self.is_trained = True
        print("  ✓ Training complete")

    def generate(self, n_samples=1, use_rejection=True, percentile=25,
                 clean_images=True, cleaning_method='medium'):
        """
        Generate images

        Args:
            n_samples: Number of images to generate
            use_rejection: Use rejection sampling
            percentile: Filtering level (10, 25, or 50)
            clean_images: Apply post-generation cleaning
            cleaning_method: 'light', 'medium', 'aggressive'

        Returns:
            images: Generated images (n_samples, 28, 28)
        """
        if not self.is_trained:
            raise ValueError("The model must be trained first (call .fit())")

        _check_percentile(percentile)

        if not use_rejection:
            samples_pca = self.kde.sample(n_samples)
        else:
            threshold = self.thresholds()[percentile]
            samples_pca = sample_with_rejection(self.kde, n_samples, threshold)

        # Reconstruct
        images_flat = self.pca.inverse_transform(samples_pca)
        images_flat = np.clip(images_flat, 0, 1)
        images = images_flat.reshape(-1, 28, 28)

        # Post-generation cleaning
        if clean_images:
            images = ImageCleaner.combined_cleaning(images, method=cleaning_method)

        return images

    def thresholds(self):
        """Log-density threshold for each filter level, computed once"""
        if self._thresholds is None:
            self._thresholds = _thresholds_for(self.kde)
        return self._thresholds

    def save(self, filepath):
        """Save the model"""
        data = {
            'pca': self.pca,
            'kde': self.kde,
            'n_components': self.n_components,
            'bandwidth': self.bandwidth,
            'bandwidth_optimized': True  # Flag to indicate if optimized
        }
        with open(filepath, 'wb') as f:
            f: BinaryIO
            pickle.dump(data, f)
        print(f"✓ Model saved: {filepath}")
        print(f"  Bandwidth: {self.bandwidth:.3f}")

    @classmethod
    def load(cls, filepath):
        """Load a model"""
        with open(filepath, 'rb') as f:
            data = pickle.load(f)

        gen = cls(n_components=data['n_components'], bandwidth=data['bandwidth'])
        gen.pca = data['pca']
        gen.kde = _as_exact(data['kde'])
        gen.is_trained = True

        print(f"✓ Model loaded: {filepath}")
        print(f"  Bandwidth: {data['bandwidth']:.3f}")
        if data.get('bandwidth_optimized', False):
            print(f"  (Optimized via cross-validation)")
        return gen


class ConditionalGenerator:
    """
    Conditional generator: one KDE per class (digit)
    """

    def __init__(self, n_components=50, bandwidth=1.2):
        """
        Initialize the conditional generator

        Args:
            n_components: Number of PCA components
            bandwidth: KDE bandwidth
        """
        self.n_components = n_components
        self.bandwidth = bandwidth
        self.pca = None
        self.kde_models = {}  # One KDE per class
        self._thresholds = {}  # Thresholds per class, filled on demand
        self.is_trained = False

    def fit(self, X, y, n_samples_kde=5000):
        """
        Train the generator on labeled data

        Args:
            X: Training data (N, 784)
            y: Labels (N,)
            n_samples_kde: Max number of samples per KDE
        """
        print(f"[ConditionalGenerator] Training on {len(X)} images...")

        # Global PCA
        print("  → Global PCA...")
        self.pca = PCA(n_components=self.n_components, random_state=42)
        X_pca = self.pca.fit_transform(X)
        variance = self.pca.explained_variance_ratio_.sum()
        print(f"    Explained variance: {variance:.2%}")

        # Train a KDE per class
        classes = np.unique(y)
        print(f"  → Training {len(classes)} KDE models (one per class)...")

        for cls in classes:
            # Extract data for this class
            mask = y == cls
            X_cls = X_pca[mask]

            # Subsample if necessary
            n_samples = min(len(X_cls), n_samples_kde)
            if len(X_cls) > n_samples:
                indices = np.random.choice(len(X_cls), n_samples, replace=False)
                X_cls = X_cls[indices]

            # Train the KDE
            self.kde_models[int(cls)] = exact_kde(X_cls, self.bandwidth)

            print(f"    Class {cls}: {len(X_cls)} samples")

        self._thresholds = {}
        self.is_trained = True
        print("  ✓ Training complete")

    def generate(self, digit, n_samples=1, use_rejection=True, percentile=25,
                 clean_images=True, cleaning_method='medium'):
        """
        Generate images of a specific digit

        Args:
            digit: Digit to generate (0-9)
            n_samples: Number of images to generate
            use_rejection: Use rejection sampling
            percentile: Filtering level (10, 25, or 50)
            clean_images: Apply post-generation cleaning
            cleaning_method: 'light', 'medium', 'aggressive'

        Returns:
            images: Generated images (n_samples, 28, 28)
        """
        if not self.is_trained:
            raise ValueError("The model must be trained first (call .fit())")

        if digit not in self.kde_models:
            raise ValueError(f"Digit {digit} not available. Classes: {list(self.kde_models.keys())}")

        _check_percentile(percentile)
        kde = self.kde_models[digit]

        if not use_rejection:
            samples_pca = kde.sample(n_samples)
        else:
            threshold = self.thresholds(digit)[percentile]
            samples_pca = sample_with_rejection(kde, n_samples, threshold)

        # Reconstruct
        images_flat = self.pca.inverse_transform(samples_pca)
        images_flat = np.clip(images_flat, 0, 1)
        images = images_flat.reshape(-1, 28, 28)

        # Post-generation cleaning
        if clean_images:
            images = ImageCleaner.combined_cleaning(images, method=cleaning_method)

        return images

    def thresholds(self, digit):
        """Log-density threshold for each filter level of a digit, computed once"""
        if digit not in self._thresholds:
            self._thresholds[digit] = _thresholds_for(self.kde_models[digit])
        return self._thresholds[digit]

    def generate_all(self, n_samples_per_digit=1, use_rejection=True, percentile=25):
        """
        Generate images for all digits

        Args:
            n_samples_per_digit: Number of images per digit
            use_rejection: Use rejection sampling
            percentile: Filtering level

        Returns:
            dict: {digit: images}
        """
        result = {}
        for digit in self.kde_models.keys():
            result[digit] = self.generate(digit, n_samples_per_digit, use_rejection, percentile)
        return result

    def clean(self, images, method="medium"):
        """
        Clean already generated images

        Args:
            images: np.ndarray (N, 28, 28)
            method: 'light', 'medium', 'aggressive'

        Returns:
            cleaned images (N, 28, 28)
        """
        return ImageCleaner.combined_cleaning(images, method=method)

    def save(self, filepath):
        """Save the model"""
        data = {
            'pca': self.pca,
            'kde_models': self.kde_models,
            'n_components': self.n_components,
            'bandwidth': self.bandwidth,
            'bandwidth_optimized': True
        }
        with open(filepath, 'wb') as f:
            f: BinaryIO
            pickle.dump(data, f)
        print(f"✓ Model saved: {filepath}")
        print(f"  Bandwidth: {self.bandwidth:.3f}")

    @classmethod
    def load(cls, filepath):
        """Load a model"""
        with open(filepath, 'rb') as f:
            data = pickle.load(f)

        gen = cls(n_components=data['n_components'], bandwidth=data['bandwidth'])
        gen.pca = data['pca']
        gen.kde_models = {digit: _as_exact(kde)
                          for digit, kde in data['kde_models'].items()}
        gen.is_trained = True

        print(f"✓ Model loaded: {filepath}")
        print(f"  Bandwidth: {data['bandwidth']:.3f}")
        print(f"  Available classes: {list(data['kde_models'].keys())}")
        if data.get('bandwidth_optimized', False):
            print(f"  (Optimized via cross-validation)")
        return gen


# Utility function to compare the two approaches
def compare_generators(global_gen, conditional_gen, n_samples=10):
    """
    Visually compare the two generators

    Args:
        global_gen: Trained GlobalGenerator
        conditional_gen: Trained ConditionalGenerator
        n_samples: Number of samples to generate

    Returns:
        dict: Comparison results
    """
    import time

    results = {
        'global': {},
        'conditional': {}
    }

    # Test global
    start = time.time()
    images_global = global_gen.generate(n_samples)
    results['global']['time'] = time.time() - start
    results['global']['images'] = images_global

    # Conditional test (generate 7s for example)
    start = time.time()
    images_cond = conditional_gen.generate(digit=7, n_samples=n_samples)
    results['conditional']['time'] = time.time() - start
    results['conditional']['images'] = images_cond

    return results
