// 투수와 타자의 힘겨루기: 포수가 부르는 공과 컴퓨터 타자의 방망이
import test from 'node:test';
import assert from 'node:assert/strict';
import { aiSwing, catcherSign } from '../src/sim/aibat.js';
import { rng, stir } from '../src/sim/base.js';
import { SoloMatch } from '../src/game/solo.js';
import { KIND } from '../src/play/pitches.js';

const ARMS = ['four', 'two', 'slider', 'sweeper', 'curve', 'fork', 'change', 'kick'];
// 60개를 던지는 동안 포수가 직구 계열을 부른 비율. seedOf(n): n번째 공의 씨앗
const fast = (seedOf) => { let seen = [], n = 0; for (let i = 1; i <= 60; i++) { const { type } = catcherSign({ balls: i % 3, strikes: i % 2 }, { arms: ARMS, seen, r: rng(seedOf(i)) }); if (KIND[type] === 'fast') n++; seen = [...seen.slice(-3), { type }]; } return n / 60; };

test('포수는 어느 경기에서나 직구와 변화구를 골고루 부른다', () => { for (let s = 1; s <= 40; s++) { const M = new SoloMatch({ seed: s * 24_593_771 }), k = fast(() => M.sit().seed); assert.ok(k > 0.25 && k < 0.7, `씨앗 ${s}: 직구 ${k}`); } });
test('한 타석 안에서도 부르는 공이 달라진다', () => { for (let s = 1; s <= 40; s++) { const k = fast((n) => stir(s * 24_593_771 + n)); assert.ok(k > 0.25 && k < 0.7, `씨앗 ${s}: 직구 ${k}`); } });
test('keen이 클수록 헛스윙이 줄어든다', () => {
  const miss = (keen) => { const r = rng(stir(9)); let n = 0; for (let i = 0; i < 3000; i++) { const P = { r, p: { type: 'slider', to: [0.12, 0.62] }, pt: { kmh: 134 }, state: { balls: 1, strikes: 1 }, batter: { b: { left: false } }, swingClip: 'Swing_A' }; if (aiSwing(P, { seen: [{ type: 'four', kmh: 146, to: [0, 0.8] }], keen })?.miss) n++; } return n; };
  const [a, b, c] = [0, 0.22, 0.45].map(miss); assert.ok(a > b * 1.15 && b > c * 1.15, `${a} ${b} ${c}`);
});
