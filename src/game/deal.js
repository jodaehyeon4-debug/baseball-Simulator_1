// 상황 뽑기: 바라는 타구(누구에게 어떤 공)를 골라내고, 같은 상황을 컴퓨터가 두면 어떻게 되는지 미리 돌려 본다.
import { Play } from '../sim/play.js';
import { rng, uv } from '../sim/base.js';

const RANGE = {
  ground: { speed: [27, 36], angle: [-9, 1], rpm: -900 }, slow: { speed: [18, 24], angle: [-14, -4], rpm: -900 }, liner: { speed: [33, 40], angle: [8, 14], rpm: 1500 },
  pop: { speed: [27, 32], angle: [56, 68], rpm: 2600 }, fly: { speed: [33, 39], angle: [32, 44], rpm: 2300 }, deep: { speed: [38, 42.5], angle: [25, 34], rpm: 2200 }, shallow: { speed: [27, 31], angle: [30, 42], rpm: 2100 }, single: { speed: [32, 38], angle: [3, 13], rpm: 900 }, bunt: { speed: [8, 11.5], angle: [-22, -8], rpm: 300 },
};
const SPRAY = { 1: [38, 52], 2: [40, 50], 3: [6, 20], 4: [20, 42], 5: [70, 84], 6: [50, 70], 7: [58, 76], 8: [38, 52], 9: [14, 32] };

export function setupOf(s) { const { state, seed = 1, lefty = false, clip = 'Swing_A', o = {}, user } = s; return { opt: { state, seed, user, ...o }, lefty, clip }; }
export function newPlay(s, extra = {}) { const { opt, lefty, clip } = setupOf(s), p = new Play({ ...opt, ...extra }); if (s.batter !== false) p.setBatter(lefty, clip); return p; }

// 타구 고르기. to: 잡을 선수, kind: 타구 종류, slack: [최소, 최대] 여유(초), test(play): 더 볼 조건
export function dealHit(s, { to, kind = 'ground', slack = [0.15, 1.3], spray, speed, angle, test, tries = 60 }, r = rng(s.seed || 1)) {
  const K = RANGE[kind], S = spray || SPRAY[to] || [10, 80], pick = (a) => a[0] + (a[1] - a[0]) * r(); let best = null;
  for (let i = 0; i < tries; i++) {
    const hit = { speed: pick(speed || K.speed), angle: pick(angle || K.angle), spray: pick(S), rpm: K.rpm }, p = newPlay({ ...s, user: undefined }, { tape: false }); p.hit(hit, [...uv(0.3, 0), 0.8]); if (p.primary !== to) continue; const c = p.catchPlan; if (!c || c.dive || c.slack < slack[0] - 0.4) continue;
    const need = c.t - p.t, run = Math.hypot(c.root[0] - p.F[to].x, c.root[1] - p.F[to].y), q = Math.abs(run - (kind === 'fly' || kind === 'deep' ? 9 : 3.2)) + (kind === 'ground' && c.q[2] > 0.5 ? 3 : 0); if (need < 0.6) continue;
    if (test) { p.run(); if (!test(p)) continue; } if (!best || q < best.q) best = { hit, q }; if (q < 1.6) break;
  }
  return best ? best.hit : { speed: K.speed[0], angle: (K.angle[0] + K.angle[1]) / 2, spray: (S[0] + S[1]) / 2, rpm: K.rpm };
}

// 같은 상황을 컴퓨터가 처리하면(모범), 또는 정해진 베이스로 던지면(force) 어떻게 되나
export function ghost(s, { force = null, tape = false } = {}) {
  const p = newPlay({ ...s, user: undefined }, { tape: tape ? undefined : false }); if (s.pitch) p.pitch({ ...s.pitch, ...(s.hit ? { swing: { clip: s.clip, hit: s.hit } } : {}) }); else if (s.hit) p.hit(s.hit, [...uv(0.3, 0), 0.8]);
  if (force) { const d0 = p.decide.bind(p); let used = false; p.decide = (f) => { if (used || f.no !== force.by) return d0(f); const L = p.options(f), o = L.find((x) => x.k === force.k); used = true; return o || { k: force.k, tag: false, how: 'throw', w: 30, r: null }; }; }
  p.run(); return p;
}
export const outsOf = (p) => p.outs - p.state.outs;
