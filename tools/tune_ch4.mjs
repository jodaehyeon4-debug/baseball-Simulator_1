// 기본 4장(페어·파울) 문항마다, 물리엔진으로 굴렸을 때 원하는 장면이 나오는 타구 값을 찾아 ch04.json에 적는다.
// node tools/tune_ch4.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { simulate, launch, fairFoulInput } from '../src/play/physics.js';
import { fairFoul, BASE_DIST as BASE } from '../src/rules.js';

const path = new URL('../data/courses/basic/ch04.json', import.meta.url);
const data = JSON.parse(readFileSync(path, 'utf8'));

function run(spec) {
  const L = launch(spec);
  const opts = { spin: L.spin };
  if (spec.touchX) opts.stopWhen = (s) => s.landed && s.p[0] >= spec.touchX;
  const tr = simulate(L.p0, L.v0, opts);
  const input = fairFoulInput(tr.events, { touched: !!spec.touchX });
  return { tr, input, call: fairFoul(input) };
}

const fairPt = (p) => p && p[0] >= 0 && p[1] >= 0;
const S = {
  0: { want: 'fair', grid: { speed: [30, 34, 38], angle: [26, 30, 34], spray: [40, 50, 60], rpm: [1800], sideSpin: [0] },
       ok: ({ input }) => fairPt(input.firstLand) && Math.hypot(...input.firstLand) > 60 && !input.overFence },
  1: { want: 'foul', grid: { speed: [32, 36, 40], angle: [24, 28, 32], spray: [-3, -5, -7], rpm: [1500], sideSpin: [0] },
       ok: ({ input }) => input.firstLand && input.firstLand[1] < 0 && input.firstLand[0] > BASE + 10 },
  2: { want: 'fair', grid: { speed: [44, 46, 48], angle: range(22, 42, 0.5), spray: [90.25], rpm: [1500], sideSpin: [0] },
       ok: ({ input }) => input.hitPole },
  3: { want: 'foul', grid: { speed: range(10, 20, 1), angle: [-12, -8], spray: [2, 3, 4, 5, 6], rpm: [0], sideSpin: range(-3000, -400, 200) },
       ok: ({ input, tr }) => fairPt(input.firstLand) && input.settled && input.settled[1] < -0.3 && input.settled[0] > 6 && input.settled[0] < BASE - 2 && !input.passedBase && !tr.events.hitBase },
  4: { want: 'fair', grid: { speed: range(8, 18, 1), angle: [-4, -2, 0, 2], spray: [-6, -8, -10, -12], rpm: [0], sideSpin: range(600, 3600, 200) },
       ok: ({ input, tr }) => input.firstLand && input.firstLand[1] < -0.3 && input.settled && input.settled[1] > 0.3 && input.settled[0] > 6 && input.settled[0] < BASE - 2 && !input.passedBase && !tr.events.hitBase },
  5: { want: 'fair', grid: { speed: range(18, 34, 2), angle: [-10, -6, -3], spray: range(0.4, 2.4, 0.2), rpm: [0], sideSpin: range(-3000, -200, 200) },
       ok: ({ input, tr }) => input.passedBase === 'fair' && !tr.events.hitBase && ((input.settled && input.settled[1] < 0) || tr.events.wall?.foul) },
  6: { want: 'fair', grid: { speed: range(16, 28, 2), angle: [-8, -4], spray: range(88.6, 90.4, 0.1), rpm: [0], sideSpin: [0] },
       ok: ({ tr }) => tr.events.hitBase?.base === '3B' },
  7: { want: 'foul', grid: { speed: range(12, 22, 1), angle: [-10], spray: [2, 2.5, 3, 3.5, 4], rpm: [0], sideSpin: range(-3000, -400, 200), touchX: [18] },
       ok: ({ input }) => fairPt(input.firstLand) && input.touchedAt && input.touchedAt[1] < -0.2 && input.touchedAt[1] > -2.0 },
  8: { want: 'fair', grid: { speed: range(9, 17, 0.5), angle: [-10], spray: range(0.2, 3.0, 0.1), rpm: [0], sideSpin: range(-2400, -100, 100) },
       ok: ({ input, tr }) => input.settled && input.settled[1] >= 0 && input.settled[1] < 0.03 && input.settled[0] > 6 && input.settled[0] < BASE - 3 && !tr.events.hitBase },
  9: { want: 'fair', grid: { speed: range(12, 20, 1), angle: [-10, -6], spray: range(84, 88, 0.5), rpm: [0], sideSpin: [0, 200, 400] },
       ok: ({ input, tr }) => input.settled && input.settled[1] > 18 && input.settled[1] < BASE - 1.5 && input.settled[0] > 0.6 && !input.passedBase && !tr.events.hitBase },
};
function range(a, b, s) { const o = []; for (let x = a; x <= b + 1e-9; x += s) o.push(+x.toFixed(3)); return o; }
function* combos(g) {
  const keys = Object.keys(g);
  const idx = keys.map(() => 0);
  while (true) {
    yield Object.fromEntries(keys.map((k, i) => [k, g[k][idx[i]]]));
    let i = 0;
    while (i < keys.length && ++idx[i] >= g[keys[i]].length) { idx[i] = 0; i++; }
    if (i === keys.length) return;
  }
}

data.questions.forEach((q, i) => {
  const sc = S[i];
  let found = null;
  for (const spec of combos(sc.grid)) {
    const r = run(spec);
    if (r.call === sc.want && sc.ok(r)) { found = { spec, r }; break; }
  }
  if (!found) { console.log(`문항 ${i + 1}: 못 찾음`); return; }
  const { spec, r } = found;
  q.sim = spec;
  q.ball = r.input;          // 화면·테스트용으로 사건 결과도 함께 보관
  console.log(`문항 ${i + 1}: ${r.call}`, JSON.stringify(spec), JSON.stringify(r.input));
});
writeFileSync(path, JSON.stringify(data, null, 1));
