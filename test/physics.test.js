// 야구공 물리엔진 확인
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, launch, aimPitch, fairFoulInput, SURFACE, R } from '../src/play/physics.js';
import { surfaceAt, wallRadius, perimeterRadius } from '../src/play/field.js';
import { beyond, below } from '../src/play/stands.js';
import { fairFoul } from '../src/rules.js';

test('땅 종류: 마운드·홈 주변은 흙, 외야는 잔디, 담장 앞은 트랙', () => {
  assert.equal(surfaceAt(12.7, 12.7), 'dirt');
  assert.equal(surfaceAt(0.5, 0.5), 'dirt');
  assert.equal(surfaceAt(50, 50), 'grass');
  assert.equal(surfaceAt(84, 84), 'track');   // 가운데 담장(122m) 앞 2m
  assert.equal(surfaceAt(16, 10), 'grass');   // 내야 잔디
});

test('흙 위에 2m에서 떨어뜨리면 첫 튐 높이는 약 e²×2m', () => {
  const tr = simulate([26, 26, 2], [0, 0, 0]);   // 2루 근처 흙
  const after = tr.samples.filter((s) => s.t > tr.events.bounces[0].t && s.t < (tr.events.bounces[1]?.t ?? 99));
  const peak = Math.max(...after.map((s) => s.h)) - R;
  const e = SURFACE.dirt.e;
  assert.ok(Math.abs(peak - 2 * e * e) < 0.08, `튐 높이 ${peak.toFixed(2)}m`);
});

test('잘 맞은 뜬공(160km/h, 28°, 백스핀)은 110~135m 날아감', () => {
  const L = launch({ speed: 44.7, angle: 28, spray: 45, rpm: 1800 });
  const tr = simulate(L.p0, L.v0, { spin: L.spin });
  const end = tr.events.firstLand || tr.events.overFence || tr.events.wall;
  const d = Math.hypot(end.x, end.y);
  assert.ok(d > 110 && d < 135, `비거리 ${d.toFixed(1)}m`);
});

test('공기저항이 있으면 진공보다 덜 날아감', () => {
  const L = launch({ speed: 40, angle: 30, spray: 45, rpm: 0 });
  const tr = simulate(L.p0, L.v0, {});
  const d = Math.hypot(tr.events.firstLand?.x ?? tr.end.x, tr.events.firstLand?.y ?? tr.end.y);
  const vac = (40 * 40 * Math.sin(Math.PI / 3)) / 9.81;
  assert.ok(d < vac * 0.85, `${d.toFixed(1)} vs 진공 ${vac.toFixed(1)}`);
});

test('땅볼은 굴러가다 멈춤(잔디가 흙보다 빨리 멈춤)', () => {
  const g = simulate([30, 60, R], [0, 12, 0]);   // 외야 잔디
  const d = simulate([22, 25, R], [3, 0, 0]);    // 내야 흙
  assert.ok(g.events.settled, '잔디에서 멈춤');
  assert.ok(d.events.settled, '흙에서 멈춤');
  const dg = g.events.settled.y - 60;
  assert.ok(dg > 25 && dg < 60, `잔디 12m/s → ${dg.toFixed(1)}m`);
});

test('1루 라인 바로 안쪽으로 굴러가면 베이스를 페어로 지나 페어 판정', () => {
  const tr = simulate([10, 0.25, R], [16, 0.05, 0]);
  assert.equal(tr.events.passedBase?.side, 'fair');
  assert.equal(fairFoul(fairFoulInput(tr.events)), 'fair');
});

test('내야에서 파울 쪽으로 휘어 멈추면 파울', () => {
  const tr = simulate([8, 1.0, R], [6, -1.4, 0]);
  assert.ok(tr.events.settled && tr.events.settled.y < 0 && tr.events.settled.x < 27);
  assert.equal(fairFoul(fairFoulInput(tr.events)), 'foul');
});

test('파울 폴에 맞으면 사건이 기록되고 페어', () => {
  // 왼쪽 폴(0, 98.3)을 향해 높이 뜬 공
  let hit = null;
  for (let a = 25; a <= 40 && !hit; a += 0.5) {
    const L = launch({ speed: 46, angle: a, spray: 90.25, rpm: 1500 });
    const tr = simulate(L.p0, L.v0, { spin: L.spin });
    if (tr.events.hitPole) hit = tr;
  }
  assert.ok(hit, '어떤 발사각에서는 폴에 맞아야 함');
  assert.equal(fairFoul(fairFoulInput(hit.events)), 'fair');
});

test('투구 조준: 목표 지점에 2cm 안으로 도착', () => {
  const from = [12.2, 12.9, 1.9];
  const to = [0.16, 0.16, 0.8];
  const { v0, spin } = aimPitch(from, to, 40);
  const tr = simulate(from, v0, { spin, airOnly: true, untilU: (to[0] + to[1]) / Math.SQRT2, maxT: 3 });
  const e = tr.end;
  assert.ok(Math.hypot(e.x - to[0], e.y - to[1], e.h - to[2]) < 0.02);
});

test('담장 넘어가면 홈런 사건(페어)', () => {
  const L = launch({ speed: 50, angle: 30, spray: 45, rpm: 2000 });
  const tr = simulate(L.p0, L.v0, { spin: L.spin });
  assert.ok(tr.events.overFence && tr.events.overFence.bounced === false);
});

// ── 2026-11-29 추가 구종 ──
import { BEND, KIND, PITCHES, PITCH_ORDER, PITCH_GROUPS, SHORT, spinVector } from '../src/play/pitches.js';
import { aimWithSpin } from '../src/play/physics.js';
import { uv } from '../src/play/plan.js';
import { GRIPS } from '../src/app/grips.js';
function breakOf(k, flutterSeed = 3) {
  const K = PITCHES[k];
  const from = [...uv(17.0, -0.5), 1.8];
  const [tx, ty] = uv(0.22, 0);
  const aim = aimWithSpin(from, [tx, ty, 0.75], K.kmh / 3.6, (d) => spinVector(k, d));
  const pl = (tr) => tr.samples.find((s) => (s.x + s.y) * Math.SQRT1_2 <= 0.22) || tr.samples.at(-1);
  const real = pl(simulate(from, aim.v0, { spin: aim.spin, airOnly: true, untilU: -0.85, maxT: 3, flutter: K.flutter ? { amp: K.flutter, seed: flutterSeed } : null }));
  const ghost = pl(simulate(from, aim.v0, { airOnly: true, untilU: -0.85, maxT: 3 }));
  return { v: (real.h - ghost.h) * 100, h: ((real.x - real.y) - (ghost.x - ghost.y)) * Math.SQRT1_2 * 100, real };
}
test('구종 16개: 표·갈래·줄임말·그립이 모두 있음', () => {
  assert.equal(PITCH_ORDER.length, 16);
  assert.deepEqual(new Set(PITCH_ORDER), new Set(Object.keys(PITCHES)));
  assert.deepEqual(new Set(PITCH_GROUPS.flatMap((g) => g[1])), new Set(PITCH_ORDER));
  for (const k of PITCH_ORDER) { assert.ok(SHORT[k], k); assert.ok(GRIPS[PITCHES[k].grip]?.ball, `그립 ${k}`); }
});
test('스위퍼는 슬라이더보다 옆으로 더, 포크볼은 스플리터보다 더 떨어짐(덜 떠오름)', () => {
  assert.ok(breakOf('sweeper').h > breakOf('slider').h + 8);
  assert.ok(breakOf('fork').v < breakOf('split').v - 4);
  assert.ok(breakOf('kcurve').v < breakOf('curve').v);           // 너클 커브: 더 위→아래
  assert.ok(breakOf('screw').h < -20 && breakOf('screw').v < -15); // 스크루볼: 팔 쪽 + 아래
});
test('킥 체인지업은 체인지업보다 훨씬 더 떨어지면서 팔 쪽으로 휘고, 포크볼은 회전 덕을 거의 못 봄', () => {
  const k = breakOf('kick'), c = breakOf('change'), f = breakOf('fork');
  assert.ok(k.v < c.v - 12, `킥 ${k.v.toFixed(0)} 체인지업 ${c.v.toFixed(0)}`); assert.ok(k.h < -30, `팔 쪽으로 ${k.h.toFixed(0)}`);
  assert.ok(Math.abs(f.v) < 12 && Math.abs(f.h) < 12, `포크볼 ${f.h.toFixed(0)} ${f.v.toFixed(0)}`);
});
test('구종 단추의 화살표는 직구와 견준 진짜 휘는 쪽과 같음', () => {
  const o = breakOf('four'); for (const k of PITCH_ORDER) {
    assert.ok(['fast', 'side', 'drop', 'slow'].includes(KIND[k]), k); const B = BEND[k]; if (!B) { assert.ok(['knuckle', 'eephus'].includes(k), k); continue; } if (k === 'four') continue; const b = breakOf(k), x = -(b.h - o.h), y = b.v - o.v;
    if (Math.abs(B[0]) >= 0.4) assert.ok(x * B[0] > 0, `${k} 옆 ${x.toFixed(0)}`); assert.ok(B[1] < 0 && y < 0, `${k} 아래 ${y.toFixed(0)}`);
  }
});
test('너클볼은 씨앗마다 다른 곳으로 흔들림(같은 씨앗이면 같은 곳)', () => {
  const a = breakOf('knuckle', 1), b = breakOf('knuckle', 2), a2 = breakOf('knuckle', 1);
  assert.equal(a.real.h, a2.real.h);
  assert.ok(Math.hypot(a.v - b.v, a.h - b.h) > 3, '흔들림 차이');
});
test('뒤로 빠져 그물 밑에 닿은 너클볼도 계산이 끝남(예전에는 끝나지 않아 화면이 멈췄음)', () => {
  const tr = simulate([11.783964340719495, 11.833402150911194, 1.834939042262239], [-20.72155003275981, -19.9346428908129, 2.1120370547902585], { spin: [4.908267158506563, -1.0359917297195607, -4.356785292903327], maxT: 3.2, flutter: { amp: 9, seed: 968093856 } });
  assert.ok(tr.events.wall && tr.end.h < 0.05 && tr.end.t < 3.21);
});
test('이퓨스는 아주 느려서 홈까지 0.7초 넘게 걸림', () => {
  assert.ok(breakOf('eephus').real.t > 0.7);
});

test('담장과 그물을 넘은 공은 공중에 멈추지 않고 관중석이나 땅에 떨어져 멈춤', () => {
  let n = 0, seat = 0, sign = 0;
  for (let i = 0; i < 90; i++) {
    const foul = i % 3 === 2, L = launch({ speed: 36 + (i % 7) * 2.4, angle: foul ? 40 + (i % 5) * 7 : 20 + (i % 9) * 2, spray: foul ? (i % 2 ? -14 - i : 104 + i) : 4 + ((i * 17) % 83), rpm: 2100 });
    const tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 11 }), E = tr.events; if (!E.overFence && !E.outOfPlay && !E.hitPole) continue;
    const from = { ...tr.end }, P = beyond(tr); n++; seat += P.hits.some((h) => h.k === 'seat'); sign += P.sign;
    assert.equal(beyond(tr), P, '두 번 불러도 한 번만 이어짐'); assert.ok(P.rest > from.t && P.rest - from.t < 14.9, '멈춤'); assert.ok(P.hits.length < 25, `너무 많이 부딪힘 ${i}: ${P.hits.length}`); assert.ok(P.carry >= Math.hypot(from.x, from.y) - 0.5, '비거리');
    for (let k = 1; k < tr.samples.length; k++) { const a = tr.samples[k - 1], b = tr.samples[k]; assert.ok(b.t >= a.t); assert.ok(Math.hypot(b.x - a.x, b.y - a.y, b.h - a.h) < 0.75, `순간 이동 ${i}`); }
    const e = tr.end; assert.ok(e.h - below(e.x, e.y, e.h).z < 0.12, `공중에 멈춤 ${i}: ${e.h.toFixed(1)}m`);
  }
  assert.ok(n > 40 && seat > 15, `${n} ${seat} ${sign}`);
});
test('관중석 높이: 앞줄은 담장 높이, 뒤로 갈수록 높아지고, 그 너머는 땅', () => {
  const at = (th, d) => { const r = wallRadius(th) + d, a = (th * Math.PI) / 180; return below(r * Math.cos(a), r * Math.sin(a)); };
  assert.equal(at(20, 0.3).z, 3); assert.ok(at(20, 11).z > at(20, 4).z + 2); assert.equal(at(20, 20).k, 'ground'); assert.equal(at(45, 3.6).z, 9.5); assert.equal(at(45, -3).z, 0);
  const r = perimeterRadius(-10, -10); assert.ok(r > 10); assert.equal(below(-24, -24).k, 'roof'); assert.equal(below(-24, -24, 6).k, 'seat');
});
