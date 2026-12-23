// The page: one state, and render() which writes all of it to the DOM

import { chartGeometry } from './chart.js';
import { generate, loadModel } from './generator.js';
import { pickLang, t } from './i18n.js';

const WIDTH = 400;
const HEIGHT = 112;
// Room above the bars for the label of the marker
const TOP = 24;

const $ = (id) => document.getElementById(id);

const state = {
  lang: pickLang(readLang(), navigator.languages),
  digit: null, // null: any digit
  percentile: 25,
  cleaning: 'medium',
  model: null,
  draw: null,
  error: null, // key of the message to show, if any
};

// localStorage throws when the browser blocks it: the choice is then
// forgotten when the page closes
function readLang() {
  try {
    return localStorage.getItem('lang');
  } catch {
    return null;
  }
}

function storeLang(lang) {
  try {
    localStorage.setItem('lang', lang);
  } catch {
    // Nothing to do
  }
}

const text = (key, vars) => t(state.lang, key, vars);

function render() {
  const { lang, percentile, model, draw, error } = state;
  document.documentElement.lang = lang;
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = text(element.dataset.i18n);
  }
  $('digits').setAttribute('aria-label', text('digits'));

  for (const button of document.querySelectorAll('[data-set]')) {
    const { set, value } = button.dataset;
    button.setAttribute('aria-pressed', value === String(state[set] ?? 'random'));
    if (set === 'percentile' && value !== '0') {
      button.textContent = text('percent', { p: Number(value) });
    }
  }

  const loading = !model && !error;
  $('status').textContent = loading ? text('loading') : error ? text(error) : '';
  $('go').textContent = text(error === 'error' ? 'retry' : 'again');
  $('go').disabled = loading;

  $('image').hidden = !draw;
  $('rank').textContent = draw
    ? text('rank', { digit: draw.digit, rank: Math.floor(draw.rank) })
    : '';
  $('rejected').textContent = draw && percentile > 0
    ? text('rejected', { p: percentile })
    : '';
  $('tip').hidden = true;
  $('chart').innerHTML = draw ? chartMarkup() : '';
  if (draw) renderImage();
}

function renderImage() {
  const { digit, image } = state.draw;
  $('image').setAttribute('aria-label', text('image', { digit }));
  // White pixels, more or less opaque over the background of the page
  const pixels = new ImageData(28, 28);
  image.forEach((value, i) => {
    pixels.data.set([255, 255, 255, Math.round(value * 255)], i * 4);
  });
  $('image').getContext('2d').putImageData(pixels, 0, 0);
}

function chartMarkup() {
  const { model, draw, percentile } = state;
  const { bars, marker } = chartGeometry(
    model.digits[draw.digit], model.histRange, draw.logDensity, percentile,
    WIDTH, HEIGHT);
  const base = TOP + HEIGHT;
  const step = WIDTH / bars.length;

  const drawn = bars.filter((bar) => bar.share > 0).map((bar) => {
    const y = TOP + bar.y;
    if (!bar.rejected) {
      return `<rect x="${bar.x}" y="${y}" width="${bar.width}" height="${bar.height}" rx="2" fill="#7a7a7a"/>`;
    }
    // The outline is drawn inside the bar
    const height = Math.max(bar.height - 0.5, 0.5);
    return `<rect x="${bar.x + 0.5}" y="${y + 0.5}" width="${bar.width - 1}" height="${height}" rx="1.5" fill="none" stroke="#7a7a7a"/>`;
  });
  // Full height hover targets, so that short bars are easy to reach
  const targets = bars.map((bar, i) =>
    `<rect data-bar="${i}" x="${i * step}" y="${TOP}" width="${step}" height="${HEIGHT}" fill="transparent"/>`);
  const anchor = marker > 330 ? 'end' : marker < 70 ? 'start' : 'middle';
  const line = `x1="${marker}" x2="${marker}" y1="${TOP - 6}" y2="${base}"`;

  return `${drawn.join('')}${targets.join('')}
    <line x1="0" x2="${WIDTH}" y1="${base}" y2="${base}" stroke="#444"/>
    <g pointer-events="none">
      <line ${line} stroke="#050505" stroke-width="6"/>
      <line ${line} stroke="#fff" stroke-width="2"/>
      <text class="marker" x="${marker}" y="${TOP - 12}" text-anchor="${anchor}">${text('marker')}</text>
    </g>
    <text x="0" y="${base + 20}">${text('low')}</text>
    <text x="${WIDTH}" y="${base + 20}" text-anchor="end">${text('high')}</text>`;
}

function showTip(event) {
  const bar = event.target.dataset?.bar;
  $('tip').hidden = bar === undefined;
  if (bar === undefined) return;
  const { hist } = state.model.digits[state.draw.digit];
  $('tip').textContent = text('share', { share: hist[bar] });
  const center = (Number(bar) + 0.5) / hist.length * 100;
  $('tip').style.left = `${Math.min(82, Math.max(18, center))}%`;
}

function draw() {
  const { model, digit, percentile, cleaning } = state;
  try {
    state.draw = generate(model, { digit, percentile, cleaning });
    state.error = null;
  } catch (error) {
    console.error(error);
    state.draw = null;
    state.error = 'drawError';
  }
}

async function load() {
  state.error = null;
  render();
  try {
    state.model = await loadModel('');
    draw();
  } catch (error) {
    console.error(error);
    state.error = 'error';
  }
  render();
}

function choose({ set, value }) {
  if (set === 'lang') {
    state.lang = value;
    storeLang(value);
  } else {
    if (set === 'cleaning') state.cleaning = value;
    else state[set] = value === 'random' ? null : Number(value);
    // While the model loads, the first draw will use the choice
    if (state.model) draw();
  }
  render();
}

for (const button of document.querySelectorAll('[data-set]')) {
  button.addEventListener('click', () => choose(button.dataset));
}

$('go').addEventListener('click', async () => {
  if (state.model) {
    draw();
    render();
    return;
  }
  await load();
  // Disabling the button while loading took the keyboard focus away from it
  if (document.activeElement === document.body) $('go').focus();
});

// On the whole document, so that moving or tapping elsewhere hides the tip
document.addEventListener('pointerover', showTip);

// Tell the inline script of index.html to stop watching the start
document.dispatchEvent(new Event('demostart'));
load();
