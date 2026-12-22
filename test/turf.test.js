// 땅을 칸으로 나눈 것이 빈틈없이 이어지는지, 칸마다 고른 셰이더가 그 칸에 필요한 것을 빠뜨리지 않는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { patches, dirtDist } from '../src/gfx/turf.js';
import { perimeterRadius, surfaceAt } from '../src/play/field.js';

// 담장까지의 거리: 게임에서는 구워 둔 그림(edge.png)에서 읽지만 여기서는 담장의 점들로 셈함
const W = Array.from({ length: 1440 }, (_, i) => { const a = (i / 1440) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), r = perimeterRadius(c, s); return [r * c, r * s]; }), edge = (x, y) => (Math.hypot(x, y) > perimeterRadius(x, y) ? 0 : Math.min(16, W.reduce((m, q) => Math.min(m, Math.hypot(x - q[0], y - q[1])), 99))), { P, I } = patches(edge), at = (v) => [P[v * 2], P[v * 2 + 1]];

test('땅의 칸이 겹치거나 벌어지지 않는다', () => {
  let area = 0; const E = new Map(), X = P.filter((_, i) => i % 2 === 0), Y = P.filter((_, i) => i % 2), x1 = Math.max(...X), y1 = Math.max(...Y);
  for (const L of I) for (let i = 0; i < L.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => at(L[i + k])), s = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; assert.ok(s > 1e-6, '뒤집힌 세모'); area += s; for (let k = 0; k < 3; k++) { const u = L[i + k], v = L[i + ((k + 1) % 3)], q = u < v ? `${u} ${v}` : `${v} ${u}`; E.set(q, (E.get(q) || 0) + 1); } }
  let open = 0; for (const [q, n] of E) { assert.ok(n <= 2); if (n === 2) continue; const [u, v] = q.split(' ').map(at), rim = (k, m) => (Math.abs(u[k] + 60) < 1e-6 && Math.abs(v[k] + 60) < 1e-6) || (Math.abs(u[k] - v[k]) < 1e-6 && u[k] >= 200 - 1e-6); if (!rim(0) && !rim(1)) open++; }
  assert.equal(open, 0, '가장자리가 아닌데 짝이 없는 변'); assert.ok(area >= 260 * 260 && area < (x1 + 60) * (y1 + 60) + 1);
});

test('풀만 그리는 칸에는 흙이 없고, 흙만 그리는 칸에는 풀이 없다', () => {
  const see = I.map(() => 0); for (const [k, L] of I.entries()) for (let i = 0; i < L.length; i += 3) for (let n = 0; n < 6; n++) {
    let u = ((n * 37 + i * 13) % 97) / 97, v = ((n * 61 + i * 7) % 89) / 89; if (u + v > 1) { u = 1 - u; v = 1 - v; } const [a, b, c] = [0, 1, 2].map((q) => at(L[i + q])), x = a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, y = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, s = surfaceAt(x, y); see[k]++;
    if (k === 0) { assert.equal(s, 'grass', `풀 칸 (${x.toFixed(1)}, ${y.toFixed(1)})`); assert.ok(dirtDist(x, y) > 1.2); } if (k === 1) { assert.equal(s, 'dirt'); assert.ok(dirtDist(x, y) < -0.3); } if (k <= 2) assert.ok(edge(x, y) > 5.5, '워닝트랙은 따로 그림');
  }
  assert.ok(see.every((n) => n > 100));
});
