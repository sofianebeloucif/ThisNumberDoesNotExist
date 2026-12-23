import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  clean, decodeModel, generate, loadModel, logDensity, rank, toImage,
} from '../web/generator.js';

const read = (path) => readFileSync(new URL(path, import.meta.url));
const meta = JSON.parse(read('../web/model.json'));
// A Node buffer may be a slice of a shared pool: copy it into its own buffer
const buffer = new Uint8Array(read('../web/model.bin')).buffer;
const reference = JSON.parse(read('./fixtures/reference.json'));
const model = decodeModel(meta, buffer);

// Deterministic uniform generator in [0, 1) (mulberry32)
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pixels whose raw value sits on a cleaning threshold are not compared:
// rounding there can flip the decision
function close(actual, expected, tolerance, raw = [], thresholds = []) {
  assert.equal(actual.length, expected.length);
  expected.forEach((value, i) => {
    if (thresholds.some((t) => Math.abs(raw[i] - t) < 1e-4)) return;
    assert.ok(Math.abs(actual[i] - value) < tolerance,
      `pixel ${i}: ${actual[i]} instead of ${value}`);
  });
}

// 28x28 image with the given [row, column, value] pixels, the rest black
function draw(pixels) {
  const image = new Float32Array(784);
  for (const [row, column, value] of pixels) image[row * 28 + column] = value;
  return image;
}

const row = (r, length, value) =>
  Array.from({ length }, (_, column) => [r, column, value]);

for (const c of reference) {
  test(`digit ${c.digit} matches Python`, () => {
    assert.ok(
      Math.abs(logDensity(model, c.digit, c.z) - c.logDensity) < 1e-3);
    const raw = toImage(model, c.z);
    close(raw, c.raw, 1e-4);
    close(clean(raw, 'light'), c.light, 1e-3, c.raw, [0.2]);
    close(clean(raw, 'medium'), c.medium, 1e-3, c.raw, [0.25, 0.3]);
  });
}

test('medium removes components under 8 pixels, 4-connected', () => {
  const kept = row(0, 8, 0.8);
  const small = row(3, 7, 0.8);
  const diagonal = Array.from({ length: 8 }, (_, i) => [10 + i, i, 0.8]);
  const faint = [[1, 0, 0.28]];
  const image = draw([...kept, ...small, ...diagonal, ...faint]);

  assert.deepEqual(clean(image, 'medium'), draw(row(0, 8, 1)));
});

test('light drops faint pixels and scales by the maximum', () => {
  const image = draw([[0, 0, 0.5], [0, 1, 0.25], [0, 2, 0.19]]);

  assert.deepEqual(clean(image, 'light'), draw([[0, 0, 1], [0, 1, 0.5]]));
});

test('none leaves the image as it is, in a copy', () => {
  const image = draw([[0, 0, 0.5], [5, 5, 0.1]]);
  const cleaned = clean(image, 'none');

  assert.deepEqual(cleaned, image);
  assert.notEqual(cleaned, image);
});

test('blank image has no NaN', () => {
  for (const method of ['none', 'light', 'medium']) {
    assert.ok(clean(new Float32Array(784), method).every((v) => v === 0));
  }
});

test('rank interpolates between the quantiles', () => {
  const { quantiles } = meta.digits[4];

  assert.equal(rank(model, 4, quantiles[0] - 1), 0);
  assert.equal(rank(model, 4, quantiles[100] + 1), 100);
  assert.equal(rank(model, 4, quantiles[25]), 25);
  const between = rank(model, 4, (quantiles[60] + quantiles[61]) / 2);
  assert.ok(Math.abs(between - 60.5) < 1e-9);
});

test('a draw carries its image, density, rank and tries', () => {
  const result = generate(model, { digit: 3, rng: seeded(1) });

  assert.equal(result.digit, 3);
  assert.equal(result.image.length, 784);
  assert.equal(Math.max(...result.image), 1);
  assert.equal(result.rank, rank(model, 3, result.logDensity));
  assert.ok(result.tries >= 1);
});

test('acceptance follows the filter', () => {
  const rng = seeded(4);
  let totalTries = 0;
  for (let i = 0; i < 500; i++) {
    totalTries += generate(model, { digit: 4, percentile: 50, rng }).tries;
  }
  assert.ok(Math.abs(500 / totalTries - 0.5) < 0.06, `${500 / totalTries}`);
});

test('filtered draws are above the threshold', () => {
  const rng = seeded(25);
  for (let i = 0; i < 50; i++) {
    const result = generate(model, { digit: 7, rng });
    assert.ok(result.logDensity >= meta.digits[7].quantiles[25]);
  }
});

test('percentile 0 accepts the first draw', () => {
  const rng = seeded(0);
  for (let i = 0; i < 50; i++) {
    assert.equal(generate(model, { percentile: 0, rng }).tries, 1);
  }
});

test('random mode covers the ten digits', () => {
  const rng = seeded(10);
  const seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(generate(model, { rng }).digit);
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('unknown options are refused', () => {
  for (const digit of [10, -1, 1.5, '3']) {
    assert.throws(() => generate(model, { digit }), /digit/);
  }
  assert.throws(() => generate(model, { percentile: 30 }), /percentile/);
  assert.throws(() => generate(model, { cleaning: 'aggressive' }),
    /cleaning/);
  assert.throws(() => clean(new Float32Array(784), 'heavy'), /cleaning/);
});

test('truncated model is refused', () => {
  assert.throws(() => decodeModel(meta, buffer.slice(0, 1000)), /bytes/);
});

test('gives up after 200 tries', () => {
  const digits = meta.digits.map(
    (d) => ({ ...d, quantiles: d.quantiles.map(() => Infinity) }));
  const unreachable = decodeModel({ ...meta, digits }, buffer);
  let calls = 0;
  const source = seeded(200);
  const rng = () => { calls += 1; return source(); };

  assert.throws(() => generate(unreachable, { digit: 2, rng }), /200 tries/);
  // One draw picks a training point, then two per component for the noise
  assert.equal(calls, 200 * (1 + 2 * meta.nComponents));
});

// Stands for fetch, serving the exported files; override replaces a response
function fakeFetch(override = {}) {
  const requested = [];
  const fetchFn = async (url) => {
    requested.push(url);
    const name = url.split('/').pop();
    if (override[name]) return override[name];
    return new Response(name === 'model.json' ? JSON.stringify(meta) : buffer);
  };
  return { fetchFn, requested };
}

test('loads both files', async () => {
  for (const baseUrl of ['demo', 'demo/']) {
    const { fetchFn, requested } = fakeFetch();
    const loaded = await loadModel(baseUrl, fetchFn);

    assert.deepEqual(requested.sort(), ['demo/model.bin', 'demo/model.json']);
    const { z, digit } = reference[0];
    assert.equal(logDensity(loaded, digit, z), logDensity(model, digit, z));
  }
});

test('an empty base URL stays relative', async () => {
  const { fetchFn, requested } = fakeFetch();
  await loadModel('', fetchFn);

  assert.deepEqual(requested.sort(), ['model.bin', 'model.json']);
});

test('rejects on 404', async () => {
  for (const name of ['model.json', 'model.bin']) {
    const missing = new Response('Not found', { status: 404 });
    const { fetchFn } = fakeFetch({ [name]: missing });

    await assert.rejects(loadModel('.', fetchFn),
      new RegExp(`${name}.*404`));
  }
});

test('rejects on truncated body', async () => {
  const truncated = new Response(buffer.slice(0, 1000));
  const { fetchFn } = fakeFetch({ 'model.bin': truncated });

  await assert.rejects(loadModel('.', fetchFn), /1000 bytes/);
});
