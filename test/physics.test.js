// 야구공 물리엔진 확인
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, launch, aimPitch, fairFoulInput, SURFACE, R } from '../src/play/physics.js';
import { surfaceAt } from '../src/play/field.js';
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
import { PITCHES, PITCH_ORDER, PITCH_GROUPS, SHORT, spinVector } from '../src/play/pitches.js';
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
test('구종 15개: 표·갈래·줄임말·그립이 모두 있음', () => {
  assert.equal(PITCH_ORDER.length, 15);
  assert.deepEqual(new Set(PITCH_GROUPS.flatMap((g) => g[1])), new Set(PITCH_ORDER));
  for (const k of PITCH_ORDER) { assert.ok(SHORT[k], k); assert.ok(GRIPS[PITCHES[k].grip]?.ball, `그립 ${k}`); }
});
test('스위퍼는 슬라이더보다 옆으로 더, 포크볼은 스플리터보다 더 떨어짐(덜 떠오름)', () => {
  assert.ok(breakOf('sweeper').h > breakOf('slider').h + 8);
  assert.ok(breakOf('fork').v < breakOf('split').v - 4);
  assert.ok(breakOf('kcurve').v < breakOf('curve').v);           // 너클 커브: 더 위→아래
  assert.ok(breakOf('screw').h < -20 && breakOf('screw').v < -15); // 스크루볼: 팔 쪽 + 아래
});
test('너클볼은 씨앗마다 다른 곳으로 흔들림(같은 씨앗이면 같은 곳)', () => {
  const a = breakOf('knuckle', 1), b = breakOf('knuckle', 2), a2 = breakOf('knuckle', 1);
  assert.equal(a.real.h, a2.real.h);
  assert.ok(Math.hypot(a.v - b.v, a.h - b.h) > 3, '흔들림 차이');
});
test('이퓨스는 아주 느려서 홈까지 0.7초 넘게 걸림', () => {
  assert.ok(breakOf('eephus').real.t > 0.7);
});
