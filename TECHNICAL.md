# Technical Documentation

[← Back to the README](README.md)

1. [Algorithm overview](#algorithm-overview)
2. [Mathematical foundation](#mathematical-foundation)
3. [Implementation details](#implementation-details)
4. [Browser demo](#browser-demo)
5. [Quality measures](#quality-measures)
6. [Size and complexity](#size-and-complexity)
7. [References](#references)

## Algorithm overview

Training, on the 60,000 MNIST training images:

1. **PCA** reduces each image from 784 pixels to 50 numbers, keeping about 82% of the variance.
2. **KDE** stores a random subset of these 50-dimensional points: 5,000 per digit for `ConditionalGenerator`, 10,000 in total for `GlobalGenerator`.

Generation:

1. **Sampling**: pick a stored point at random and add Gaussian noise.
2. **Filter**: compute the log-density of the draw, and start again if it is below the threshold.
3. **Reconstruction**: apply the inverse PCA and clip the pixels to [0, 1].
4. **Cleaning**: remove faint pixels and small isolated spots, then scale the image so that its brightest pixel is 1.

## Mathematical foundation

### 1. Principal component analysis (PCA)

Given a data matrix $X$ with one image per row, and the mean image $\mu$:

```math
\bar{X} = X - \mu, \qquad C = \frac{1}{n-1} \bar{X}^T \bar{X} = V \Lambda V^T
```

The columns of $V$ are the eigenvectors of the covariance matrix, sorted by decreasing eigenvalue. Keeping the first $k$ of them, $V_k$, gives the projection and the reconstruction:

```math
Z = \bar{X} V_k, \qquad \hat{X} = Z V_k^T + \mu
```

The share of variance kept is the sum of the first $k$ eigenvalues over the sum of all of them. With $k = 50$, it is 82.46%.

### 2. Kernel density estimation (KDE)

With $n$ stored points $x_i$ in dimension $d$, a kernel $K$ and a bandwidth $h$:

```math
\hat{f}(x) = \frac{1}{n h^d} \sum_{i=1}^{n} K\left(\frac{x - x_i}{h}\right), \qquad K(u) = \frac{1}{(2\pi)^{d/2}} e^{-\lVert u \rVert^2 / 2}
```

Here $d = 50$, the number of PCA components, and $h = 0.5$.

Drawing from this density takes two steps: pick a stored point $x_i$ uniformly, then add noise.

```math
z = x_i + h \varepsilon, \qquad \varepsilon \sim \mathcal{N}(0, I_d)
```

So every generated image starts from a real MNIST digit.

### 3. Bandwidth selection

The [training notebook](notebooks/train_and_compare.ipynb) runs a grid search with 5-fold cross-validation, scored by the log-likelihood of the held-out points:

- 10 values evenly spaced from 0.5 to 2.5;
- on 5,000 images for the global model, and on 3,000 images of the digit 1 for the conditional one.

Both searches select 0.5, which is the smallest value of the grid. They also use scikit-learn's default tree, whose densities are inaccurate on this data (see [Exact densities](#exact-densities)).

`scripts/measure_quality.py` checks this choice with exact densities, lower bandwidths and images that were not used for training. This is the mean log-density of the 10,000 MNIST test images, each under the KDE of its own digit in `ConditionalGenerator`:

| Bandwidth | 0.3 | 0.4 | 0.5 | 0.6 | 0.7 |
|---|---|---|---|---|---|
| Mean log-density | -47.6 | -38.5 | -38.6 | -41.7 | -45.7 |

Higher is better: 0.4 and 0.5 are nearly equal, and the others are clearly worse.

The noise has the same variance in all 50 directions. [Manifold Parzen Windows](https://proceedings.neurips.cc/paper/2002/hash/2d969e2cee8cfa07ce7ca0bb13c7a36d-Abstract.html) (Vincent and Bengio, 2002) are a possible next step that stays a KDE: each kernel gets its own covariance, estimated from the neighbors of its point.

### 4. Rejection filter

A draw $z$ is accepted if its log-density reaches a threshold:

```math
\log \hat{f}(z) \geq t_p
```

There is no separate proposal distribution and no random acceptance test: the accepted draws follow the KDE restricted to the region where the density is high enough.

**Thresholds.** $t_p$ is the $p$-th percentile of the log-densities of 2,000 draws from the KDE itself, with $p$ = 10, 25 or 50. The training points cannot be used for this: each one sits at the center of its own kernel, so their densities are far higher than those of new draws, and every new draw would be rejected.

**Acceptance rate.** By construction, it is close to $1 - p/100$. Measured on 2,000 other draws per model:

| Percentile | Expected | Conditional, mean of the 10 digits | Global |
|---|---|---|---|
| 10 | 90% | 90.2% | 89.8% |
| 25 (default) | 75% | 74.2% | 74.8% |
| 50 | 50% | 49.1% | 51.6% |

**What the density measures.** In 50 dimensions the stored points are far apart compared with the bandwidth, so the density of a draw comes almost entirely from the point it started from:

```math
\log \hat{f}(z) \approx -\log n - \frac{d}{2} \log(2 \pi h^2) - \frac{\lVert \varepsilon \rVert^2}{2}
```

Only the last term changes from one draw to the next. On the same draws, the correlation between the log-density and $\lVert \varepsilon \rVert^2$ is between -0.93 (digit 1) and -1.00, and the thresholds are within 0.4 of each other for all digits except 1, where they are about 2 higher. The filter therefore rejects the draws that received the most noise. It does not judge whether an image looks like a digit.

### 5. Image cleaning

| Method | Steps |
|---|---|
| `light` | Threshold at 0.2 |
| `medium` (default) | Threshold at 0.25, then remove components under 8 pixels |
| `aggressive` | Bilateral denoising, threshold at 0.3, remove components under 10 pixels, morphological closing |

- **Threshold**: pixels below the value become 0.
- **Components**: groups of pixels above 0.3 that touch by a side. Pixels outside the groups that are kept become 0.
- **Bilateral denoising**: averages each pixel with its neighbors, giving more weight to those that are close in position and in intensity. This smooths the image while preserving edges.
- **Morphological closing**: only selects which pixels to keep. The holes it would fill are already at 0 and stay at 0, so it has no visible effect in this pipeline.

Each image is finally divided by its own maximum.

## Implementation details

### Code

| File | Content |
|---|---|
| `src/generator.py` | `GlobalGenerator`, `ConditionalGenerator`, thresholds and filter |
| `src/image_processing.py` | `ImageCleaner` |
| `models/` | The two trained models, as pickle files |
| `scripts/export_web_model.py` | Export of the conditional model for the browser |
| `scripts/measure_quality.py` | [Quality measures](#quality-measures) |
| `web/` | The demo |

The ten KDEs of `ConditionalGenerator` share one PCA, fitted on all digits.

Only load pickle files that you trust: opening one can run arbitrary code.

### Exact densities

With its default settings, scikit-learn's `KernelDensity` returns wrong log-densities on this data, sometimes by more than 10. `exact_kde` puts all the points in a single tree leaf, which makes scikit-learn sum over every point. Models are rebuilt this way when they are loaded, and the tests compare the result with a direct computation.

### Filter

In Python, draws are made and scored in batches of 10 per requested image, up to 1,000 at a time. Generation stops with an error after 200 draws per requested image. The thresholds of a model are computed the first time they are needed, then kept in memory.

## Browser demo

`web/` is a static page. `web/generator.js` reimplements the generation of the conditional model, without dependencies, and everything is computed in the browser. The `aggressive` cleaning is not available there. The page makes no request to another host: its font is in `web/fonts/`.

Visitors can type a number of up to 8 digits. Each digit is a separate draw from the KDE of that digit, so the digits of a number do not share a writing style. While typing, `web/number.js` keeps the draws of the positions that did not change. The rank and the chart describe one digit at a time, the selected one. The number can be downloaded as a PNG image, with 280 pixels per digit.

`python -m scripts.export_web_model` writes three files:

- `web/model.bin`: the PCA as 32-bit floats, and the KDE points with one byte per coordinate;
- `web/model.json`: how to read `model.bin`, plus the percentiles and the histogram of the log-densities of each digit, used by the filter and the chart;
- `tests/fixtures/reference.json`: one draw per digit with its density and images, computed in Python. The JavaScript tests must find the same values.

With `--check`, the script writes nothing and fails if these files do not match the models. CI runs it before each deployment.

Storing coordinates on one byte changes the images very little: in the tests, on 200 points per digit, no pixel moves by 0.02 or more on a scale from 0 to 1.

## Quality measures

```bash
python -m scripts.measure_quality path/to/mnist.npz
```

The script needs the `mnist.npz` file of Keras and does not download it. Its seeds are fixed. It prints the log-densities of [Bandwidth selection](#3-bandwidth-selection) and a recognition rate.

For that rate, a neural network with one hidden layer of 256 units is trained on the MNIST training images. It then classifies 500 draws of each digit, made with the default filter and cleaning:

| Images | Recognized |
|---|---|
| MNIST test set | 97.6% |
| Generated, all digits | 94.0% |
| Generated, best digit (0) | 98.4% |
| Generated, worst digit (9) | 84.4% |

This network only measures; it takes no part in the generation. The rate says how often a draw can be read as the intended digit. It says nothing about variety or realism, and it favors this model: the draws start from images the classifier was trained on, so copies of them would score high.

## Size and complexity

| Content | Global | Conditional | Browser |
|---|---|---|---|
| PCA (50 × 784 components and mean) | 0.3 MB | 0.3 MB | 0.16 MB |
| KDE points (50 numbers each) | 4.0 MB | 20.0 MB | 2.5 MB |
| **Files, with metadata** | **4.6 MB** | **21.8 MB** | **2.7 MB** |

With $n$ stored points of $d$ = 50 numbers and $m$ = 784 pixels:

| Operation | Cost |
|---|---|
| Draw a point | $O(d)$ |
| Compute its density | $O(nd)$ |
| Rebuild the image | $O(dm)$ |

The density dominates, and it is computed for every draw, including those that are not used. Python scores whole batches of 10 draws per requested image, at most 1,000 at a time. The browser draws one at a time until one is accepted: about 1.3 draws per image at the default level, and 2 at the strictest. In Python, `use_rejection=False` skips the density.

To get smaller models, lower `n_components` or `n_samples_kde` when training.

## References

1. **PCA**: Pearson, K. (1901). "On Lines and Planes of Closest Fit to Systems of Points in Space"
2. **KDE**: Rosenblatt, M. (1956). "Remarks on Some Nonparametric Estimates of a Density Function"
3. **Rejection sampling**: Von Neumann, J. (1951). "Various Techniques Used in Connection with Random Digits"
4. **Manifold Parzen Windows**: Vincent, P. and Bengio, Y. (2002). "Manifold Parzen Windows"
5. **MNIST**: LeCun, Y. et al. (1998). "Gradient-based learning applied to document recognition"
