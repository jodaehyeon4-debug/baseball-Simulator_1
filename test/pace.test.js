// 기기의 빠르기에 맞춰 그림 크기를 고르는 부분: 여러 기기를 흉내 내어 알맞은 칸에 머무는지 봄
import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace, rungsFor } from '../src/game/pace.js';

// gpu: 배율 1일 때 그리는 시간(ms), cpu: 배율과 상관없이 드는 시간, hz: 화면이 바뀌는 횟수
function run({ gpu = 5, cpu = 3, hz = 60, look = 'auto', px = 1, secs = 90, sync = true, at = 0, load = () => 1 }) {
  const L = rungsFor(look, px), log = []; let s = L[at].s, lite = false, t = 0; const P = new Pace({ rungs: L, at, set: (r, i) => { s = r.s; lite = r.lite; log.push([+t.toFixed(1), i]); } }), v = 1000 / hz, stay = {};
  while (t < secs) { const g = gpu * s * s * (lite ? 0.85 : 1) * load(t), w = Math.max(g, cpu), dt = sync ? Math.ceil(w / v - 1e-6) * v : Math.max(v, w); P.frame(dt / 1000); t += dt / 1000; if (t > secs * 0.4) stay[P.i] = (stay[P.i] || 0) + dt; }
  const best = +Object.entries(stay).sort((a, b) => b[1] - a[1])[0][0]; return { L, log, i: P.i, best, moves: log.length - 1 };
}

test('빠른 기기는 가장 좋은 칸에 그대로 머문다', () => { const r = run({ gpu: 6 }); assert.equal(r.best, 0); assert.equal(r.moves, 0); });
test('조금 느린 기기는 60장이 나오는 칸을 찾아 머문다', () => { for (const sync of [true, false]) { const r = run({ gpu: 24, sync }); assert.ok(r.best > 0 && r.best < r.L.length, JSON.stringify(r.log)); assert.ok(24 * r.L[r.best].s ** 2 < 21.8, JSON.stringify(r.log)); assert.ok(r.moves < 12, `옮긴 횟수 ${r.moves}`); } });
test('1초에 30번만 바뀌는 화면에서는 그림을 낮추지 않는다', () => { const r = run({ gpu: 6, hz: 30 }); assert.equal(r.best, 0, JSON.stringify(r.log)); assert.ok(r.moves < 8, `옮긴 횟수 ${r.moves}`); });
test('그림이 아니라 계산이 느린 기기에서도 헛되이 낮추지 않는다', () => { const r = run({ gpu: 6, cpu: 30 }); assert.equal(r.best, 0, JSON.stringify(r.log)); });
test('잠깐 무거웠다가 가벼워지면 다시 올라온다', () => { const r = run({ gpu: 12, load: (t) => (t < 6 ? 3 : 1), secs: 200 }); assert.equal(r.i, 0, JSON.stringify(r.log)); });
test('아주 느린 기기는 가장 가벼운 칸으로 간다', () => { const r = run({ gpu: 70, sync: false }); assert.equal(r.best, r.L.length - 1, JSON.stringify(r.log)); });
test('지난번에 찾은 칸에서 시작하면 한동안 흔들리지 않는다', () => { const r = run({ gpu: 22, at: 1, secs: 50 }); assert.equal(r.moves, 0, JSON.stringify(r.log)); });
test('설정마다 칸이 있고, 그림이 너무 작아지지는 않는다', () => { for (const look of ['auto', 'low', 'mid', 'high']) for (const px of [1, 1.25, 1.5, 2, 3]) { const L = rungsFor(look, px); assert.ok(L.length >= 2); assert.ok(L.every((r) => r.s >= 0.5 && r.s <= 2)); assert.ok(L.every((r, i) => !i || r.s < L[i - 1].s)); } });
