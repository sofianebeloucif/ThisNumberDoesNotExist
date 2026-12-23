// Digit generation in the browser: the computation of src/generator.py and
// src/image_processing.py, from the files written by
// scripts/export_web_model.py. No DOM access.

const SIDE = 28;
const PERCENTILES = [0, 10, 25, 50];
const CLEANINGS = ['none', 'light', 'medium'];
const MAX_TRIES = 200;
const MIN_COMPONENT_SIZE = 8;

// meta is the content of model.json, buffer that of model.bin
export function decodeModel(meta, buffer) {
  if (buffer.byteLength !== meta.byteLength) {
    throw new Error(
      `model.bin has ${buffer.byteLength} bytes, not ${meta.byteLength}`);
  }
  // The floats are little-endian, like every platform browsers run on
  const nComponentValues = meta.nComponents * meta.nPixels;
  const components = new Float32Array(buffer, 0, nComponentValues);
  const mean = new Float32Array(
    buffer, components.byteLength, meta.nPixels);
  const codes = new Uint8Array(
    buffer, components.byteLength + mean.byteLength);
  return { ...meta, components, mean, codes, points: [] };
}

// Fetch and decode the two model files found under baseUrl
export async function loadModel(baseUrl, fetchFn = fetch) {
  // An empty base URL means the current directory, not the site root
  const base = baseUrl && !baseUrl.endsWith('/') ? `${baseUrl}/` : baseUrl;
  const request = async (name) => {
    const response = await fetchFn(base + name);
    if (!response.ok) {
      throw new Error(`Could not load ${name}: HTTP ${response.status}`);
    }
    return response;
  };
  const [meta, buffer] = await Promise.all([
    request('model.json').then((response) => response.json()),
    request('model.bin').then((response) => response.arrayBuffer()),
  ]);
  return decodeModel(meta, buffer);
}

// KDE training points of a digit, decoded on first use and then kept
function pointsOf(model, digit) {
  if (!model.points[digit]) {
    const { nComponents, lo, hi, codes } = model;
    const { offset, count } = model.digits[digit];
    const points = new Float32Array(count * nComponents);
    for (let i = 0; i < points.length; i++) {
      const k = i % nComponents;
      const code = codes[offset * nComponents + i];
      points[i] = code / 255 * (hi[k] - lo[k]) + lo[k];
    }
    model.points[digit] = points;
  }
  return model.points[digit];
}

// Log-density of z under the Gaussian KDE of a digit, summed over all its
// points and normalized as scikit-learn does
export function logDensity(model, digit, z) {
  const { nComponents, bandwidth } = model;
  const points = pointsOf(model, digit);
  const count = model.digits[digit].count;
  const exponents = new Float64Array(count);
  let highest = -Infinity;

  for (let i = 0; i < count; i++) {
    let squared = 0;
    for (let k = 0; k < nComponents; k++) {
      const difference = z[k] - points[i * nComponents + k];
      squared += difference * difference;
    }
    exponents[i] = -squared / (2 * bandwidth * bandwidth);
    highest = Math.max(highest, exponents[i]);
  }

  // log-sum-exp: factoring out the highest term avoids underflow
  let sum = 0;
  for (const exponent of exponents) sum += Math.exp(exponent - highest);

  return highest + Math.log(sum) - Math.log(count)
    - nComponents / 2 * Math.log(2 * Math.PI)
    - nComponents * Math.log(bandwidth);
}

// Inverse PCA, clipped to [0, 1]
export function toImage(model, z) {
  const { nComponents, nPixels, components, mean } = model;
  const image = new Float32Array(nPixels);
  for (let p = 0; p < nPixels; p++) {
    let value = mean[p];
    for (let k = 0; k < nComponents; k++) {
      value += z[k] * components[k * nPixels + p];
    }
    image[p] = Math.min(1, Math.max(0, value));
  }
  return image;
}

// Zero the 4-connected components of pixels above 0.3 that are too small,
// along with every pixel outside of the others
function removeSmallComponents(image) {
  const kept = new Float32Array(image.length);
  const seen = new Uint8Array(image.length);

  for (let start = 0; start < image.length; start++) {
    if (seen[start] || !(image[start] > 0.3)) continue;
    seen[start] = 1;
    const component = [start];
    // The array grows while it is walked, until the component is complete
    for (const p of component) {
      const column = p % SIDE;
      const neighbors = [p - SIDE, p + SIDE];
      if (column > 0) neighbors.push(p - 1);
      if (column < SIDE - 1) neighbors.push(p + 1);
      for (const n of neighbors) {
        // Out of range indices read undefined, which is not above 0.3
        if (image[n] > 0.3 && !seen[n]) {
          seen[n] = 1;
          component.push(n);
        }
      }
    }
    if (component.length >= MIN_COMPONENT_SIZE) {
      for (const p of component) kept[p] = image[p];
    }
  }
  return kept;
}

function checkOption(name, value, allowed) {
  if (!allowed.includes(value)) {
    throw new Error(
      `${name} must be one of ${allowed.join(', ')}, got ${value}`);
  }
}

// Cleaned copy of an image, scaled by its own maximum unless method is none
export function clean(image, method) {
  checkOption('cleaning', method, CLEANINGS);
  if (method === 'none') return Float32Array.from(image);

  const threshold = method === 'light' ? 0.2 : 0.25;
  let result = image.map((v) => (v < threshold ? 0 : v));
  if (method === 'medium') result = removeSmallComponents(result);

  const peak = result.reduce((a, b) => Math.max(a, b), 0);
  return peak > 0 ? result.map((v) => v / peak) : result;
}

// Position, from 0 to 100, of a log-density among the calibration draws
export function rank(model, digit, value) {
  const { quantiles } = model.digits[digit];
  if (value <= quantiles[0]) return 0;
  const above = quantiles.findIndex((q) => q >= value);
  if (above === -1) return 100;
  const below = quantiles[above - 1];
  return above - 1 + (value - below) / (quantiles[above] - below);
}

// Standard normal value (Box-Muller)
function gaussian(rng) {
  // 1 - rng() is in (0, 1], so the logarithm is finite
  const radius = Math.sqrt(-2 * Math.log(1 - rng()));
  return radius * Math.cos(2 * Math.PI * rng());
}

// A draw from the KDE: a training point picked at random, plus noise
function sample(model, digit, rng) {
  const { nComponents, bandwidth } = model;
  const points = pointsOf(model, digit);
  const start = Math.floor(rng() * model.digits[digit].count) * nComponents;
  return Float64Array.from(
    { length: nComponents },
    (_, k) => points[start + k] + bandwidth * gaussian(rng));
}

// New image of a digit (null: any digit). percentile is the share of draws
// rejected for being the least likely, 0 to keep them all.
export function generate(model, {
  digit = null,
  percentile = 25,
  cleaning = 'medium',
  rng = Math.random,
} = {}) {
  if (digit !== null) checkOption('digit', digit, [...model.digits.keys()]);
  checkOption('percentile', percentile, PERCENTILES);
  checkOption('cleaning', cleaning, CLEANINGS);

  const chosen = digit ?? Math.floor(rng() * model.digits.length);
  const threshold = percentile === 0
    ? -Infinity
    : model.digits[chosen].quantiles[percentile];

  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    const z = sample(model, chosen, rng);
    const density = logDensity(model, chosen, z);
    if (density >= threshold) {
      return {
        digit: chosen,
        image: clean(toImage(model, z), cleaning),
        logDensity: density,
        rank: rank(model, chosen, density),
        tries,
      };
    }
  }
  throw new Error(
    `No draw of ${chosen} passed the filter after ${MAX_TRIES} tries`);
}
