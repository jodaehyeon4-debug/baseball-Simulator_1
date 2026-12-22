// 사람들이 서로 뚫고 지나가거나 순간 이동을 하지 않는지: 모든 상황을 로봇이 끝까지 하게 하고, 자리를 매 순간 잼
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, ace } from './headless.js';
import { ALL, byId, deal } from '../src/game/sits/index.js';
import { clearSpot, lineGap, segGap } from '../src/sim/space.js';

test('두 선분 사이의 거리', () => {
  assert.equal(segGap([0, 0], [2, 2], [0, 2], [2, 0]), 0); assert.equal(segGap([0, 0], [2, 0], [0, 1], [2, 1]), 1); assert.ok(Math.abs(segGap([0, 0], [1, 0], [4, 4], [4, 5]) - 5) < 1e-9);
});

test('베이스를 비켜 설 때 주자가 지나는 길을 건너지 않는다', () => {
  const b = [27.43, 27.43]; for (const [p, L] of [[[26.3, 26.2], [[26.2, 27.44], b]], [[28.8, 26.3], [[27.4, 20], b, [22.4, 27.43]]], [[25.6, 28.4], [[27.4, 20], b, [22.4, 27.43]]]]) {
    const c = clearSpot(b, p, L, { home: [13, 13] }); assert.ok(lineGap(c.q, c.q, L) > 0.85, '길에서 떨어져 섬'); assert.ok(lineGap(p, c.q, L) > Math.min(0.9, lineGap(p, p, L)) - 0.15, '길을 건너지 않음');
  }
});

test('어느 상황에서도 순간 이동을 하지 않고, 달리다가 남의 몸을 뚫고 지나가지 않는다', () => {
  const fast = [], bump = [];
  for (const s of ALL) {
    const g = makeGame({ level: 1 }), st = {}, last = new Map(), near = {}; g.load(deal(byId(s.id), { seed: 11, level: 1 })); for (let i = 0; i < 6; i++) g.frame(1 / 60); g.act('start');
    for (let n = 0; n < 1500 && !['replay', 'result', 'verdict'].includes(g.mode); n++) {
      ace(g, st, 0.5); g.ts = 1; const P = g.play, t = P.t; g.frame(1 / 60); const dt = g.play.t - t; if (g.play !== P || dt < 0.008) continue; const L = [...Object.values(P.F).map((f) => [String(f.no), f]), ...P.R.filter((r) => !r.box).map((r) => [r.id, r.b])];
      for (const [k, b] of L) { const q = last.get(b); if (q && b.act && q[2] === b.n && Math.hypot(b.x - q[0], b.y - q[1]) / dt > 9.8) fast.push(`${s.id} ${k} ${b.act.name} @${P.t.toFixed(2)}`); last.set(b, [b.x, b.y, b.n]); }
      if (P.phase === 'live') for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [a, p] = L[i], [c, q] = L[j], k = a + c; if (p.act || q.act || Math.max(p.speed, q.speed) < 2 || Math.hypot(p.x - q.x, p.y - q.y) > 0.42) near[k] = 0; else if ((near[k] = (near[k] || 0) + dt) > 0.1) { bump.push(`${s.id} ${a}×${c} @${P.t.toFixed(2)}`); near[k] = -9; } }
    }
  }
  assert.deepEqual(fast, []); assert.deepEqual(bump, []);
});
