// 상황 뽑기: 바라는 타구(누구에게 어떤 공)를 골라내고, 같은 상황을 컴퓨터가 두면 어떻게 되는지 미리 돌려 본다.
import { Play } from '../sim/play.js';
import { rng, uv, B } from '../sim/base.js';
import { launch, simulate, sampleAt } from '../play/physics.js';

export const HIT_AT = [...uv(0.30, 0.02), 0.7];                                       // 배트에 맞는 자리(기본 투구 pitch.to = [0.02, 0.7]와 같음)
const RANGE = {
  ground: { speed: [23, 32], angle: [-9, 0], rpm: -900 }, slow: { speed: [14, 22], angle: [-16, -5], rpm: -700 }, liner: { speed: [33, 40], angle: [8, 14], rpm: 1500 },
  pop: { speed: [27, 32], angle: [56, 68], rpm: 2600 }, fly: { speed: [33, 39], angle: [32, 44], rpm: 2300 }, deep: { speed: [38, 42.5], angle: [25, 34], rpm: 2200 }, shallow: { speed: [27, 31], angle: [30, 42], rpm: 2100 }, single: { speed: [32, 38], angle: [3, 13], rpm: 900 }, gap: { speed: [40, 46], angle: [10, 19], rpm: 1500 }, bunt: { speed: [8, 11.5], angle: [-22, -8], rpm: 300 },
};
const SPRAY = { 1: [38, 52], 2: [40, 50], 3: [6, 20], 4: [20, 42], 5: [70, 84], 6: [50, 70], 7: [58, 76], 8: [38, 52], 9: [14, 32] };

export function setupOf(s) { const { state, seed = 1, lefty = false, clip = 'Swing_A', o = {}, user } = s; return { opt: { state, seed, user, ...o }, lefty, clip }; }
export function newPlay(s, extra = {}) { const { opt, lefty, clip } = setupOf(s), p = new Play({ ...opt, ...extra }); if (s.batter !== false) p.setBatter(lefty, clip); return p; }

// 고르는 일은 여러 번 굴려 보는 것이라 오래 걸릴 수 있음. 경기 중에는 조금씩 나누어 하도록 제너레이터(…G)로 짜고, 한 번에 끝낼 때는 all()로 감쌈
export const all = (g) => { let x; do x = g.next(); while (!x.done); return x.value; };
// 한 플레이를 끝까지 굴림. 플레이 하나가 10초를 넘기도 해서 45걸음(0.75초)마다 쉬어 감
export function* runG(p, max = 25) { const end = p.t + max; let i = 0; while (p.phase !== 'over' && p.t < end) { p.step(1 / 60); if (++i % 45 === 0) yield; } return p; }
// 타구 고르기. to: 잡을 선수, kind: 타구 종류, slack: [최소, 최대] 여유(초), test(play): 더 볼 조건
export const dealHit = (...a) => all(dealHitG(...a));
export function* dealHitG(s, { to, kind = 'ground', slack = [0.15, 1.3], spray, speed, angle, far, test, tries = 60, strict = false }, r = rng(s.seed || 1)) { // far: 야수가 달려갈 거리(m)
  const K = RANGE[kind], S = spray || SPRAY[to] || [10, 80], pick = (a) => a[0] + (a[1] - a[0]) * r(); let best = null;
  for (let i = 0; i < tries; i++) {
    yield; const hit = { speed: pick(speed || K.speed), angle: pick(angle || K.angle), spray: pick(S), rpm: K.rpm }, p = newPlay({ ...s, user: undefined }, { tape: false }); p.hit(hit, HIT_AT); if (p.primary !== to) continue; const c = p.catchPlan; if (!c || c.dive || c.slack < slack[0] - 0.4) continue;
    const need = c.t - p.t, run = Math.hypot(c.root[0] - p.F[to].x, c.root[1] - p.F[to].y), q = Math.abs(run - (far ?? (kind === 'fly' || kind === 'deep' ? 9 : 3.2))) + (kind === 'ground' && c.q[2] > 0.5 ? 3 : 0); if (need < 0.6) continue;
    if (test) { let g = p; if (s.pitch) g = yield* ghostG({ ...s, hit }); else yield* runG(p); if (!test(g)) continue; } if (!best || q < best.q) best = { hit, q }; if (q < 1.6) break;
  }
  return best ? best.hit : strict ? null : { speed: K.speed[0], angle: (K.angle[0] + K.angle[1]) / 2, spray: (S[0] + S[1]) / 2, rpm: K.rpm };
}

// 같은 상황을 컴퓨터가 처리하면(모범), 또는 정해진 베이스로 던지면(force) 어떻게 되나
export const ghost = (...a) => all(ghostG(...a));
export function* ghostG(s, { force = null, tape = false } = {}) {
  const p = newPlay({ ...s, user: undefined }, { tape: tape ? undefined : false }); if (s.pitch) p.pitch({ ...s.pitch, ...(s.hit ? { swing: { clip: s.clip, hit: s.hit } } : {}) }); else if (s.hit) p.hit(s.hit, HIT_AT);
  if (force) { const d0 = p.decide.bind(p); let used = false; p.decide = (f) => { if (used || f.no !== force.by) return d0(f); const L = p.options(f), o = L.find((x) => x.k === force.k); used = true; return o || { k: force.k, tag: false, how: 'throw', w: 30, r: null }; }; }
  yield* runG(p); return p;
}
export const outsOf = (p) => p.outs - p.state.outs;

// 사람이 이렇게 누르면 어떻게 되나: 진짜 판과 똑같이 투구부터 굴려 봄. plan = [[때, 누르는 것]], 때 = 맞은 뒤 몇 초(숫자) 또는 'caught'(뜬공이 잡힌 직후)
export const trial = (...a) => all(trialG(...a));
export function* trialG(s, plan = [], assist = 1, wait = 0) {
  const p = newPlay(s, { tape: false, input: { assist } }), L = [...plan]; let c = null; p.onEvent = (e) => { if (e.k === 'catch' && e.air) c = p.t; };
  for (let i = 0; i < wait; i++) p.step(1 / 60); p.pitch({ ...s.pitch, ...(s.hit ? { swing: { clip: s.clip, hit: s.hit } } : {}) });
  for (let i = 0; i < 2000 && p.phase !== 'over'; i++) { p.step(1 / 60); if (i % 45 === 44) yield; if (!L.length) continue; const [w, a] = L[0], T = w === 'caught' ? (c === null ? null : c + 0.3) : p.hitT === null ? null : p.hitT + w; if (T !== null && p.t >= T) { L.shift(); p.input.run = a; } } return p;
}
export const isOut = (p, who) => p.retired.includes(who);
// 그 베이스에서 공을 받은 때부터 주자의 발이 닿을 때까지 남는 시간(초). 공이 오지 않았으면 null
export function margin(p, who, base) { const r = p.races.find((e) => e.who === who && e.base === base), c = p.log.filter((e) => e.k === 'catch' && e.base === base && e.thrown).pop(); return r && c ? r.footT - c.t : null; }
// 바라는 결과가 나오는 타구를 여러 선수에게서 차례로 찾음. ok(sit) → 참이면 고름(제너레이터여도 됨)
export const dealWith = (...a) => all(dealWithG(...a));
export function* dealWithG(s, { to, tries = 40, ok, q = s, ...x }, r) {
  for (const n of to) for (let i = 0; i < tries; i++) { const hit = yield* dealHitG(q, { to: n, tries: 3, strict: true, ...x }, r); if (!hit) continue; const t = { ...s, hit }; yield; let y = ok(t); if (y?.next) y = yield* y; if (y) return hit; } return null;
}

// 접전 만들기: 그 베이스에서 공과 발이 닿는 때의 차이(공 − 발, 초. +면 발이 먼저)가 바라는 값이 되도록 주자의 빠르기를 맞춤
const DEEP = { 4: [16, 40], 5: [62, 82], 6: [56, 76] };
export const dealRace = (...a) => all(dealRaceG(...a));
export function* dealRaceG(s, { base = 1, who = 'B', gap = 0.08, tries = 24, ...q }, r = rng(s.seed || 1)) {
  for (let i = 0; i < tries; i++) { // 1루의 접전은 야수가 멀리 달려가 잡는 땅볼에서 나옴
    const to = Array.isArray(q.to || (q.to = [6, 5, 4, 6])) ? q.to[Math.floor(r() * q.to.length)] : q.to, deep = base === 1 && !q.kind ? { far: 7.5, spray: DEEP[to], kind: r() < 0.6 ? 'slow' : 'ground' } : { kind: q.kind || 'slow' };
    const hit = q.pitch ? null : yield* dealHitG(s, { slack: [-0.1, 1.5], ...q, to, ...deep, strict: true, tries: 12 }, r); if (!q.pitch && !hit) continue; const t = { ...s, hit: hit || undefined, pitch: q.pitch || s.pitch, o: { ...s.o, speed: { ...s.o?.speed } } }; let v = who === 'B' ? 7.7 : 7.9, best = null; if (hit) t.o.delay = 0.05 + r() * 0.1;
    for (let k = 0; k < 9; k++) { // 태그는 주자를 기다렸다가 하므로, 태그한 때가 아니라 공이 온 때를 보고 고침
      yield; t.o.speed[who] = v; const p = yield* ghostG(t), x = p.races.find((e) => e.who === who && e.base === base && e.ballT); if (!x) break; let d = x.ballT - x.footT; if (!best || Math.abs(d - gap) < Math.abs(best.d - gap)) best = { v, d, delay: t.o.delay, out: x.out }; if (Math.abs(d - gap) < 0.012) break; if (k === 0 && deep.far && gap > d) { const u = Math.min(1, (gap - d) / 1.1); v += (8.6 - v) * u; t.o.arm = 1 - 0.16 * u; t.o.delay += 0.6 * u; continue; } if (x.tag && d < 0 && gap > d) { const c = p.log.filter((e) => e.k === 'catch' && e.base === base && e.thrown).pop(); if (c) d = Math.min(d, c.t + 0.14 - x.footT); } if (k < 3 && hit && Math.abs(d - gap) > 0.28) { const e = t.o.delay + (gap - d); if (e < 0.02 || e > 1.15) { if (k > 1) break; } t.o.delay = Math.max(0.02, Math.min(0.75, e)); if (k === 0) v = gap - d > 0.7 ? 8.6 : v; if (k < 2) continue; } if (Math.abs(d - gap) > 0.6) break; const T = Math.max(1.5, x.footT - (p.batted ? p.hitT : 0.7)); v = Math.max(6.7, Math.min(8.9, (v * T) / Math.max(1, T + (d - gap)))); // 발이 닿는 때를 (d − gap)만큼 옮김
    }
    if (best && Math.abs(best.d - gap) < (q.tol || 0.03) && best.out === gap < 0) { t.o.speed[who] = best.v; if (hit) t.o.delay = best.delay; return { hit: t.hit, pitch: t.pitch, o: t.o, gap: best.d }; }
  }
  return null;
}

// 파울 라인 가까이 가는 타구. side: 3(3루 쪽)·1(1루 쪽), kind: 'ground'(베이스 옆이나 위를 지나감)·'bag'(베이스에 맞음)·'fly'(베이스 뒤에 떨어짐), fair: 바라는 판정, d: [최소, 최대] 라인에서 떨어진 거리(m)
// 공을 한 번 굴려 보고, 바라는 자리와 어긋난 만큼 방향을 고쳐 다시 굴림
export const dealLine = (...a) => all(dealLineG(...a));
export function* dealLineG(s, { side = 3, kind = 'ground', fair = true, d = [0.1, 0.3], tries = 24 }, r = rng(s.seed || 1)) {
  const pick = (a, b) => a + (b - a) * r(), dir = side === 3 ? -1 : 1, off = (p) => (side === 3 ? p.x : p.y);
  for (let i = 0; i < tries; i++) {
    const want = kind === 'bag' ? pick(0.08, 0.34) : (fair ? 1 : -1) * pick(...d), hit = kind === 'fly' ? { speed: pick(25, 32), angle: pick(13, 24), spray: side === 3 ? 90 : 0, rpm: 1700, sideSpin: pick(-300, 300) } : { speed: pick(26, 35), angle: fair && kind !== 'bag' ? pick(-30, -13) : pick(-7, -2), spray: side === 3 ? 90 : 0, rpm: -500, sideSpin: 0 }; let ok = null;
    for (let k = 0; k < 6; k++) {
      yield; const L = launch({ ...hit, from: HIT_AT }), tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: kind === 'fly' ? 6 : 2.2 }), E = tr.events, f = E.firstLand; let at, how; if (kind === 'fly') { if (!f || Math.max(f.x, f.y) < B + 3 || Math.hypot(f.x, f.y) > 74) break; at = f; how = 'land'; } else if (kind === 'bag') { if (E.hitBase) { ok = { at: [E.hitBase.x, E.hitBase.y], v: 0.2, how: 'bag', side }; break; } if (!E.passedBase) break; at = sampleAt(tr, E.passedBase.t); } else { if (!E.passedBase || E.hitBase && k > 2) break; at = sampleAt(tr, E.passedBase.t); how = 'pass'; if (at.h > 1.1) break; }
      const v = off(at); if (!E.hitBase && Math.abs(v - want) < 0.006) { ok = { at: [at.x, at.y], v, how, side }; break; } hit.spray += dir * ((want - v) / Math.max(5, Math.hypot(at.x, at.y))) * (180 / Math.PI);
    }
    if (!ok) continue; const p = newPlay({ ...s, hit, user: undefined }, { tape: false }); p.hit(hit, HIT_AT); while (p.phase !== 'over' && !p.fair) p.step(1 / 60); if (p.fair !== (fair ? 'fair' : 'foul') || p.fairWhy?.touchedAt || p.fairWhy?.touchedInAir) continue; return { hit, line: ok };
  } return null;
}
export const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
