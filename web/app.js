// The page: one state, and render() which writes all of it to the DOM

import { chartGeometry } from './chart.js';
import { generate, loadModel } from './generator.js';
import { pickLang, t } from './i18n.js';
import { sanitize, updateDraws } from './number.js';

const WIDTH = 400;
const HEIGHT = 112;
// Room above the bars for the label of the marker
const TOP = 24;
// Side of a digit in the downloaded image
const DOWNLOAD_SIDE = 280;
// Duration of the appearance of a new digit, in milliseconds
const REVEAL = 450;

const $ = (id) => document.getElementById(id);

const state = {
  lang: pickLang(readLang(), navigator.languages),
  text: '', // digits to write, empty for any digit
  percentile: 25,
  cleaning: 'medium',
  model: null,
  draws: [], // one per digit of the number, none if it could not be drawn
  selected: 0, // position of the digit that the chart describes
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
  const { lang, percentile, model, draws, selected, error } = state;
  const draw = draws[selected];
  const several = draws.length > 1;
  document.documentElement.lang = lang;
  $('intro').dataset.i18n = several ? 'introNumber' : 'intro';
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = text(element.dataset.i18n);
  }
  $('field').placeholder = text('placeholder');
  $('field').setAttribute('aria-label', text('field'));

  for (const button of document.querySelectorAll('[data-set]')) {
    const { set, value } = button.dataset;
    button.setAttribute('aria-pressed', value === String(state[set]));
    if (set === 'percentile' && value !== '0') {
      button.textContent = text('percent', { p: Number(value) });
    }
  }

  const loading = !model && !error;
  $('status').textContent = loading ? text('loading') : error ? text(error) : '';
  $('go').textContent = text(error === 'error' ? 'retry' : 'again');
  $('go').disabled = loading;
  $('download').disabled = !draw;

  renderNumber();
  $('rank').textContent = draw
    ? text('rank', { digit: draw.digit, rank: Math.floor(draw.rank) })
    : '';
  $('score').textContent = draw
    ? text('percent', { p: Math.floor(draw.rank) })
    : '';
  $('select').hidden = !several;
  $('rejected').textContent = draw && percentile > 0
    ? text('rejected', { p: percentile })
    : '';
  $('tip').hidden = true;
  $('chart').innerHTML = draw ? chartMarkup() : '';
}

function renderNumber() {
  const { draws, selected } = state;
  // Elements are kept while the length does not change, along with the focus
  if ($('number').children.length !== draws.length) {
    $('number').replaceChildren(...draws.map(
      draws.length > 1 ? createDigitButton : createCanvas));
  }
  draws.forEach(({ digit, image }, i) => {
    const element = $('number').children[i];
    if (draws.length > 1) {
      element.setAttribute('aria-pressed', i === selected);
      element.setAttribute(
        'aria-label', text('position', { digit, position: i + 1 }));
      show(element.firstChild, image);
    } else {
      element.setAttribute('role', 'img');
      element.setAttribute('aria-label', text('image', { digit }));
      show(element, image);
    }
  });
}

function createCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 28;
  canvas.height = 28;
  return canvas;
}

function createDigitButton(_, position) {
  const button = document.createElement('button');
  button.type = 'button';
  button.append(createCanvas());
  button.addEventListener('click', () => {
    state.selected = position;
    render();
  });
  return button;
}

function paint(canvas, image) {
  // White pixels, more or less opaque over the background of the page
  const pixels = new ImageData(28, 28);
  image.forEach((value, i) => {
    pixels.data.set([255, 255, 255, Math.round(value * 255)], i * 4);
  });
  canvas.getContext('2d').putImageData(pixels, 0, 0);
}

// Show an image: a new one emerges from noise, pixel by pixel
const revealed = new WeakSet(); // images already shown once
const shown = new WeakMap(); // canvas -> image it shows or is revealing
function show(canvas, image) {
  if (shown.get(canvas) === image) return;
  const isNew = !revealed.has(image);
  shown.set(canvas, image);
  revealed.add(image);
  if (!isNew || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    paint(canvas, image);
    return;
  }
  // Moment at which each pixel settles, as a share of the duration
  const settles = image.map(() => Math.random());
  const start = performance.now();
  const step = (now) => {
    if (shown.get(canvas) !== image) return; // replaced in the meantime
    const progress = (now - start) / REVEAL;
    paint(canvas, image.map((value, i) =>
      (progress >= settles[i] ? value : Math.random() * 0.4)));
    if (progress < 1) requestAnimationFrame(step);
  };
  step(start);
}

function chartMarkup() {
  const { model, draws, selected, percentile } = state;
  const draw = draws[selected];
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
  const { hist } = state.model.digits[state.draws[state.selected].digit];
  $('tip').textContent = text('share', { share: hist[bar] });
  const center = (Number(bar) + 0.5) / hist.length * 100;
  $('tip').style.left = `${Math.min(82, Math.max(18, center))}%`;
}

// Draw the positions of the number that have no draw of the right digit
function draw() {
  const { model, percentile, cleaning } = state;
  try {
    state.draws = updateDraws(state.draws, state.text, (digit) =>
      generate(model, { digit, percentile, cleaning }));
    state.error = null;
  } catch (error) {
    console.error(error);
    state.draws = [];
    state.error = 'drawError';
  }
  state.selected = Math.min(
    state.selected, Math.max(0, state.draws.length - 1));
}

function redraw() {
  state.draws = [];
  draw();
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
    state[set] = set === 'percentile' ? Number(value) : value;
    // While the model loads, the first draw will use the choice
    if (state.model) redraw();
  }
  render();
}

function readField() {
  const { value, selectionStart } = $('field');
  const digits = sanitize(value);
  if (digits !== value) {
    const caret = sanitize(value.slice(0, selectionStart)).length;
    $('field').value = digits;
    $('field').setSelectionRange(caret, caret);
  }
  if (digits === state.text) return;
  state.text = digits;
  // While the model loads, the first draw will use the number
  if (!state.model) return;
  draw();
  render();
}

function download() {
  const { draws } = state;
  const canvas = document.createElement('canvas');
  canvas.width = draws.length * DOWNLOAD_SIDE;
  canvas.height = DOWNLOAD_SIDE;
  const context = canvas.getContext('2d');
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = false;
  draws.forEach(({ image }, i) => {
    // Not the canvas of the page, which may still be showing noise
    const digit = createCanvas();
    paint(digit, image);
    context.drawImage(
      digit, i * DOWNLOAD_SIDE, 0, DOWNLOAD_SIDE, DOWNLOAD_SIDE);
  });

  const link = document.createElement('a');
  const number = draws.map(({ digit }) => digit).join('');
  link.download = `this-number-does-not-exist-${number}.png`;
  link.href = canvas.toDataURL();
  link.click();
}

for (const button of document.querySelectorAll('[data-set]')) {
  button.addEventListener('click', () => choose(button.dataset));
}

$('field').addEventListener('input', readField);
$('download').addEventListener('click', download);

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (state.model) {
    redraw();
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
// The number may have been typed before this script ran
readField();
load();
