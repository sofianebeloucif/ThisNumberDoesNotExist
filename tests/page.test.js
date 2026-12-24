import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { chartGeometry } from '../web/chart.js';
import { pickLang, t, TEXTS } from '../web/i18n.js';

// Three bars centered on -55, -45 and -35, with a threshold p% of the way
// through the range: -60 for 0, -30 for 100
const digit = {
  hist: [25, 50, 25],
  quantiles: Array.from({ length: 101 }, (_, p) => -60 + 0.3 * p),
};
const chart = (logDensity, percentile) =>
  chartGeometry(digit, [-60, -30], logDensity, percentile, 300, 100);

test('marker follows the log-density', () => {
  assert.equal(chart(-45, 25).marker, 150);
});

test('marker stays inside the chart', () => {
  assert.equal(chart(-500, 25).marker, 0);
  assert.equal(chart(10, 25).marker, 300);
});

test('bars share the width and stand on the baseline', () => {
  const { bars } = chart(-45, 25);
  assert.deepEqual(bars.map((bar) => bar.share), [25, 50, 25]);
  assert.deepEqual(bars.map((bar) => bar.height), [50, 100, 50]);
  bars.forEach((bar, i) => {
    assert.equal(bar.y + bar.height, 100);
    assert.ok(bar.width > 0);
    assert.ok(bar.x >= i * 100 && bar.x + bar.width <= (i + 1) * 100);
  });
});

test('a bar is rejected when its center is below the threshold', () => {
  const rejected = (percentile) =>
    chart(-45, percentile).bars.map((bar) => bar.rejected);
  // Thresholds: -57, -52.5 and -42
  assert.deepEqual(rejected(10), [false, false, false]);
  assert.deepEqual(rejected(25), [true, false, false]);
  assert.deepEqual(rejected(60), [true, true, false]);
});

test('no rejected bar without filter', () => {
  // The lowest quantile is above the first bar: only percentile 0 keeps it
  const high = { ...digit, quantiles: digit.quantiles.map((q) => q + 12) };
  const { bars } = chartGeometry(high, [-60, -30], -45, 0, 300, 100);
  assert.deepEqual(bars.map((bar) => bar.rejected), [false, false, false]);
});

test('language comes from the stored choice, then from the browser', () => {
  assert.equal(pickLang(null, ['de-DE']), 'en');
  assert.equal(pickLang(null, ['fr-CA', 'en']), 'fr');
  assert.equal(pickLang(null, ['en-US', 'fr']), 'en');
  assert.equal(pickLang('en', ['fr']), 'en');
  assert.equal(pickLang('xx', ['fr']), 'fr');
  assert.equal(pickLang(null, []), 'en');
});

test('both languages define the same keys', () => {
  assert.deepEqual(
    Object.keys(TEXTS.fr).sort(), Object.keys(TEXTS.en).sort());
});

test('both languages use the same variables', () => {
  const variables = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(TEXTS.en)) {
    assert.deepEqual(variables(TEXTS.fr[key]), variables(TEXTS.en[key]), key);
  }
});

test('every variable is replaced, as often as it appears', () => {
  assert.equal(t('en', 'rank', { digit: 7, rank: 74 }),
    'This 7 is more likely than 74% of the 7s the model draws.');
  assert.equal(t('fr', 'rank', { digit: 7, rank: 74 }),
    'Ce 7 est plus probable que 74\u00a0% des 7 tirés par le modèle.');
});

test('numbers follow the language, with one decimal at most', () => {
  assert.equal(t('en', 'share', { share: 4.15 }), '4.2% of draws');
  assert.equal(t('fr', 'share', { share: 8.8 }), '8,8\u00a0% des tirages');
});

const html = readFileSync(
  new URL('../web/index.html', import.meta.url), 'utf8');

test('the page says it is loading before any script runs', () => {
  const [, status] = html.match(/id="status"[^>]*>([^<]*)</);
  assert.equal(status, t('en', 'loading'));
});

test('the static page holds the English texts', () => {
  const elements = [...html.matchAll(/data-i18n="(\w+)"[^>]*>([^<]*)</g)];
  assert.ok(elements.length > 0);
  for (const [, key, text] of elements) assert.equal(text, t('en', key), key);
});

test('the static field holds the English texts', () => {
  const [field] = html.match(/<input id="field"[^>]*>/);
  assert.ok(field.includes(`placeholder="${t('en', 'placeholder')}"`));
  assert.ok(field.includes(`aria-label="${t('en', 'field')}"`));
});

test('the page loads nothing from another host', () => {
  const css = readFileSync(
    new URL('../web/style.css', import.meta.url), 'utf8');
  const loaded = [
    ...html.matchAll(/<link[^>]*\shref="([^"]*)"/g),
    ...html.matchAll(/\ssrc="([^"]*)"/g),
    ...css.matchAll(/url\(['"]?([^'")]*)/g),
  ].map(([, url]) => url);
  assert.ok(loaded.includes('fonts/jetbrains-mono-400.woff2'));
  assert.deepEqual(loaded.filter((url) => /^(\w+:)?\/\//.test(url)), []);
});
