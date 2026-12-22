// 상황 뽑기: 바라는 타구(누구에게 어떤 공)를 골라내고, 같은 상황을 컴퓨터가 두면 어떻게 되는지 미리 돌려 본다.
import { Play } from '../sim/play.js';
import { rng, uv } from '../sim/base.js';

const RANGE = {
  ground: { speed: [23, 32], angle: [-9, 0], rpm: -900 }, slow: { speed: [14, 22], angle: [-16, -5], rpm: -700 }, liner: { speed: [33, 40], angle: [8, 14], rpm: 1500 },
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

// 접전 만들기: 그 베이스에서 공과 발이 닿는 때의 차이(공 − 발, 초. +면 발이 먼저)가 바라는 값이 되도록 주자의 빠르기를 맞춤
export function dealRace(s, { base = 1, who = 'B', gap = 0.08, tries = 24, ...q }, r = rng(s.seed || 1)) {
  for (let i = 0; i < tries; i++) {
    const hit = q.pitch ? null : dealHit(s, { slack: [-0.1, 1.5], ...q, to: q.to || [6, 5, 4, 6][Math.floor(r() * 4)], kind: q.kind || 'slow', tries: 12 }, r), t = { ...s, hit: hit || undefined, pitch: q.pitch || s.pitch, o: { ...s.o, speed: { ...s.o?.speed } } }; let v = who === 'B' ? 7.7 : 7.9, best = null; if (hit) t.o.delay = 0.05 + r() * 0.1;
    for (let k = 0; k < 9; k++) {
      t.o.speed[who] = v; const p = ghost(t), x = p.races.find((e) => e.who === who && e.base === base && e.ballT); if (!x) break; const d = x.ballT - x.footT; if (!best || Math.abs(d - gap) < Math.abs(best.d - gap)) best = { v, d, out: x.out }; if (Math.abs(d - gap) < 0.012) break; if (k < 3 && hit && Math.abs(d - gap) > 0.28) { const e = t.o.delay + (gap - d); if (e < 0.02 || e > 1.15) { if (k > 1) break; } t.o.delay = Math.max(0.02, Math.min(0.75, e)); if (k === 0) v = gap - d > 0.7 ? 8.6 : v; if (k < 2) continue; } if (Math.abs(d - gap) > 0.6) break; const T = Math.max(1.5, x.footT - (p.batted ? p.hitT : 0.7)); v = Math.max(6.7, Math.min(8.9, (v * T) / Math.max(1, T + (d - gap)))); // 발이 닿는 때를 (d − gap)만큼 옮김
    }
    if (best && Math.abs(best.d - gap) < (q.tol || 0.03) && best.out === gap < 0) { t.o.speed[who] = best.v; return { hit: t.hit, pitch: t.pitch, o: t.o, gap: best.d }; }
  }
  return null;
}
