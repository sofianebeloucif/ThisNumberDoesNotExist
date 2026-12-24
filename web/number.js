// The number typed in the field and its draws. No DOM access.

const MAX_DIGITS = 8;

// Digits of a typed or pasted text, limited to the first MAX_DIGITS
export function sanitize(text) {
  return text.replace(/[^0-9]/g, '').slice(0, MAX_DIGITS);
}

// Draws of the digits of text, or of any digit if it is empty. Positions
// whose digit did not change keep their draw. drawDigit(digit) makes a new
// one, with null for any digit.
export function updateDraws(draws, text, drawDigit) {
  if (text === '') return [drawDigit(null)];
  return Array.from(text, Number).map((digit, i) =>
    (draws[i]?.digit === digit ? draws[i] : drawDigit(digit)));
}
