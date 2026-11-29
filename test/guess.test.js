import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inGuess, contactResult, rng } from '../src/play/atbat.js';

test('노림수 구역 판정', () => {
  assert.equal(inGuess(null, 0, 0.8), null);
  assert.equal(inGuess('high', 0, 0.98), true);
  assert.equal(inGuess('high', 0, 0.6), false);
  assert.equal(inGuess('low', 0.1, 0.58), true);
  assert.equal(inGuess('mid', 0.02, 0.78), true);
  assert.equal(inGuess('mid', 0.3, 0.78), false);
});

test('노림수가 맞으면 헛스윙이 줄고, 틀리면 늘어남', () => {
  const whiff = (guess) => { const r = rng(11); let w = 0; for (let i = 0; i < 3000; i++) if (contactResult({ state: { strikes: 0 }, pitch: 'slider', x: 0.05, z: 0.95, timing: 0, r, guess }).kind === 'whiff') w++; return w / 3000; };
  const none = whiff(null), right = whiff('high'), wrong = whiff('low');
  assert.ok(right < none && none < wrong, `${right} < ${none} < ${wrong}`);
});
