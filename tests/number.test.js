import assert from 'node:assert/strict';
import test from 'node:test';

import { sanitize, updateDraws } from '../web/number.js';

test('only the digits are kept, with their leading zeros', () => {
  assert.equal(sanitize('2026'), '2026');
  assert.equal(sanitize('0070'), '0070');
  assert.equal(sanitize(' a1b-2,3.4e5 '), '12345');
  assert.equal(sanitize('١٢٣'), '');
  assert.equal(sanitize(''), '');
});

test('eight digits at most, counted without the other characters', () => {
  assert.equal(sanitize('1234567890'), '12345678');
  assert.equal(sanitize('12 34 56 78 90'), '12345678');
});

// Each call returns a new object, so that kept draws can be recognized
const drawDigit = (digit) => ({ digit: digit ?? 6 });
const numberOf = (draws) => draws.map(({ digit }) => digit).join('');

test('new positions are drawn, the others keep their draw', () => {
  const before = updateDraws([], '202', drawDigit);
  const after = updateDraws(before, '2026', drawDigit);
  assert.equal(numberOf(after), '2026');
  assert.deepEqual([0, 1, 2].map((i) => after[i] === before[i]),
    [true, true, true]);
});

test('only the positions whose digit changed are drawn again', () => {
  const before = updateDraws([], '2026', drawDigit);
  const after = updateDraws(before, '2126', drawDigit);
  assert.equal(numberOf(after), '2126');
  assert.deepEqual(after.map((draw, i) => draw === before[i]),
    [true, false, true, true]);
});

test('removed positions are dropped', () => {
  const before = updateDraws([], '2026', drawDigit);
  const after = updateDraws(before, '20', drawDigit);
  assert.deepEqual(after, before.slice(0, 2));
});

test('equal digits get separate draws', () => {
  const [first, second] = updateDraws([], '00', drawDigit);
  assert.notEqual(first, second);
});

test('an empty text gives one new draw of any digit', () => {
  const asked = [];
  const before = updateDraws([], '62', drawDigit);
  const after = updateDraws(before, '', (digit) => {
    asked.push(digit);
    return drawDigit(digit);
  });
  assert.deepEqual(asked, [null]);
  assert.equal(numberOf(after), '6');
  assert.notEqual(after[0], before[0]);
});
