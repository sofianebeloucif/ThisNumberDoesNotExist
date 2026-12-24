# This Number Does Not Exist

[![CI](https://github.com/sofianebeloucif/ThisNumberDoesNotExist/actions/workflows/ci.yml/badge.svg)](https://github.com/sofianebeloucif/ThisNumberDoesNotExist/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Live demo](https://img.shields.io/badge/Live-demo-brightgreen.svg)](https://sofianebeloucif.github.io/ThisNumberDoesNotExist/)

Handwritten digits that nobody wrote, generated without a neural network: a real MNIST digit, some random noise, and a filter that rejects the least likely results.

**[Try it in your browser](https://sofianebeloucif.github.io/ThisNumberDoesNotExist/)**: type a number of up to 8 digits and download it as an image.

<p align="center">
  <a href="https://sofianebeloucif.github.io/ThisNumberDoesNotExist/"><img src="assets/demo.gif" width="880" alt="The demo page drawing a random digit, then the number 2026 as it is typed, with a chart showing how likely the selected digit is"></a>
</p>

## How it works

```mermaid
flowchart LR
    A["Real digit<br/>as 50 numbers"] --> B["Add<br/>noise"]
    B --> C{"Likely<br/>enough?"}
    C -- no --> A
    C -- yes --> D["Back to<br/>an image"]
    D --> E["Clean<br/>up"]
```

1. **Pick a real digit.** PCA sums up each 28×28 MNIST image as 50 numbers. The model stores 5,000 images of each digit in that form and picks one at random.
2. **Add noise.** Gaussian noise with a standard deviation of 0.5 is added to each of the 50 numbers. This is how you draw from a kernel density estimate (KDE), and there is one KDE per digit.
3. **Filter.** The KDE gives the density of the result. The 25% least dense draws are rejected by default (10% or 50% on request), and the model tries again.
4. **Turn it back into an image.** Inverse PCA gives 28×28 pixels, then a threshold and the removal of small isolated spots clean them up.

The formulas and implementation choices are in [TECHNICAL.md](TECHNICAL.md).

## Run it locally

```bash
git clone https://github.com/sofianebeloucif/ThisNumberDoesNotExist.git
cd ThisNumberDoesNotExist
```

### Demo

The page is static, so Python is all you need to serve it. Open http://localhost:8000 after running this command (on Windows, type `python` instead of `python3`):

```bash
python3 -m http.server -d web
```

### Python

Tested with Python 3.11 and 3.12. Training also needs TensorFlow, whose current release supports Python 3.10 to 3.14. For the JavaScript tests, use Node.js 22 or later.

```bash
python3 -m venv venv      # Windows: python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

The trained models are in the repository. From its root, this writes eight sevens to `sevens.png`:

```python
import numpy as np
from PIL import Image

from src.generator import ConditionalGenerator

generator = ConditionalGenerator.load("models/conditional_generator.pkl")
sevens = generator.generate(digit=7, n_samples=8)  # (8, 28, 28), from 0 to 1

strip = Image.fromarray((np.hstack(sevens) * 255).astype("uint8"))
strip.resize((8 * 112, 112), Image.NEAREST).save("sevens.png")
```

scikit-learn may warn that the models were saved with another version. The tests check that the densities are still right.

`GlobalGenerator` works the same way with a single KDE for all digits, so you cannot choose which one you get.

### Training

The notebook downloads MNIST, trains both models and overwrites the files in `models/`:

```bash
pip install -r requirements-train.txt
jupyter notebook notebooks/train_and_compare.ipynb
```

Then update the files used by the demo:

```bash
python -m scripts.export_web_model
```

### Tests

The JavaScript generator is tested against values computed by the Python one. `npm test` needs no packages.

```bash
pip install pytest
pytest
npm test
```

## Results

![Eight draws of each digit, from 0 to 9](assets/samples_mosaic.png)

*Eight draws of each digit with the default settings and a fixed seed, not hand-picked.*

| Model | Training images kept | Size |
|---|---|---|
| Conditional, one KDE per digit | 10 × 5,000 | 21.8 MB |
| Global, one KDE | 10,000 | 4.6 MB |
| Browser version of the conditional model | 10 × 5,000 | 2.7 MB |

- The 50 PCA components keep about 82% of the variance of MNIST.
- The three filter levels accept about 90%, 75% and 50% of the draws, as intended.
- **A classifier recognizes 94.0% of the generated digits** as the intended one, against 97.6% of the real images of the MNIST test set. The rate goes from 84% for the 9s to 98% for the 0s.

That rate says whether the digits can be read. It does not say whether they look handwritten, whether they are varied, or how far they are from the real digit they started from: exact copies of real digits would score high too. It uses 500 draws per digit with the default settings.

To measure it again (about a minute), give the script the `mnist.npz` file of Keras, which training leaves in `~/.keras/datasets/`:

```bash
python -m scripts.measure_quality path/to/mnist.npz
```

## Limits

- **Every image starts from a real MNIST digit.** The model adds noise to existing digits; it does not learn how to write new ones.
- **"More likely" does not mean "more realistic".** The density mostly reflects how much noise was added. Some draws that pass the filter are hard to read, as the mosaic shows.
- **The noise is the same in every direction**, although handwriting does not vary that way. Less noise would not explain real digits better: on the MNIST test set, 0.4 and 0.5 give nearly the same density, and 0.3 a much lower one. A possible next step that stays a KDE is [Manifold Parzen Windows](https://proceedings.neurips.cc/paper/2002/hash/2d969e2cee8cfa07ce7ca0bb13c7a36d-Abstract.html) (Vincent and Bengio, 2002), which shapes the noise of each point after its neighbors.
- **Realism and variety have not been measured**, with FID or any other score.

## Contributing

Bug reports, ideas and pull requests are welcome: [open an issue](https://github.com/sofianebeloucif/ThisNumberDoesNotExist/issues) to get started.

## Author

**Sofiane Beloucif**

- Portfolio: [sofianebeloucif.com](https://sofianebeloucif.com)
- GitHub: [@SofianeBeloucif](https://github.com/sofianebeloucif)

Thanks to Yann LeCun and co-authors for [MNIST](http://yann.lecun.com/exdb/mnist/), to the [scikit-learn](https://scikit-learn.org/) team, and to [This Person Does Not Exist](https://thispersondoesnotexist.com/) for the idea.

## License and citation

[MIT](LICENSE). To cite this project:

```bibtex
@misc{thisnumberdoesnotexist2025,
  author = {Beloucif, Sofiane},
  title = {This Number Does Not Exist: MNIST Generation with PCA + KDE},
  year = {2025},
  publisher = {GitHub},
  url = {https://github.com/sofianebeloucif/ThisNumberDoesNotExist}
}
```
