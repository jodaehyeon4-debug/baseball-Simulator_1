// 화면 없이 게임을 끝까지 돌려 보는 도구: 무대와 화면 글씨를 빈 껍데기로 바꾸고, 사람 대신 손짓을 넣는다.
import * as THREE from 'three';
import { Game } from '../src/game/game.js';
import { atWindow } from '../src/game/roles/batter.js';
import { deal, byId, ALL } from '../src/game/sits/index.js';
import { Match } from '../src/game/match.js';
import assert from 'node:assert/strict';

const none = () => {}, hush = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'pad' ? { show: none, big: none, select: none, dots: none, time: none, e: { hidden: true } } : none), set: (t, k, v) => ((t[k] = v), true) });
export function makeGame({ level = 1 } = {}) {
  const cast = { on: [], me: null, bind(P) { this.P = P; }, setMe: none, sync: none, of: () => null, clearBats: none, get ballP() { return this.P?.ballAt?.() || [0, 0, 0]; } }, cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.06, 1200);
  const stage = { cam, scene: new THREE.Scene(), cast, fx: { clear: none, update: none }, park: { net: {}, board: null, follow: none, update: none }, render: none, size: none }, input = { mode: 'move', p: new Map(), keys: new Set(), vec: () => null, takeLook: () => [0, 0], stick: null, touch: false };
  const g = new Game({ stage, hud: Object.assign(hush), input }); g.level = level; return g;
}
const wait = (g, s) => g.think > s;
// 베이스에서 공을 받았을 때 옳은 답: 밀려서 오는 주자(또는 돌아가야 하는 주자)면 밟기, 아니면 태그
export function rightChoice(P) { const C = P.choice, r = P.R.find((x) => !x.out && !x.done && !x.box && (P.heading(x) === C.base || P.mustRetouch(x) && x.k === C.base)); return r && (P.forced(r) || P.mustRetouch(r)) ? 'step' : 'tag'; }
// 사람 대신 움직이는 손. plan: 물을 때마다 차례로 고를 것
export function bot(g, plan) {
  const P = g.play, s = g.sit, u = s.user || {}, me = g.body; g.in.vec = () => null; if (!['set', 'live'].includes(g.mode)) return; const pre = ['set', 'windup', 'flight'].includes(P.phase) && !P.batted;
  if (u.pitch && pre) { if (s.pick) { const r = P.runner('R1'), far = !P.o.dance || r.far && Math.abs(r.v) < 0.4; if (P.phase === 'set' && g.wait <= -0.6 && far && !g.didPick) { g.didPick = 1; g.act(plan[0] || 'pick', 1); } return; } if (P.phase === 'set' && g.wait <= 0 && s.eye && s.steal && g.watch !== false) { const r = P.runner('R1'); if (!g.peek) g.act('peek'); else if (r.far && Math.abs(r.v) < 0.4 && r.s > 32) g.act('pick', 1); return; } if (P.phase === 'set' && g.wait <= -(g.lag || 0) * (((P.o.seed || 1) * 7919) % 97) / 97) { const t = g.sign?.to || [0.1, 0.6]; g.role.pointer(g, 'move', t); if (g.mode === 'set') g.act('down'); } else if (P.phase === 'windup' && P.t > P.relT - 0.11) g.act('up'); return; }
  if (u.mask && pre) { if (P.phase === 'flight' && P.t > P.pitchT0 + 0.1) { if (P.recv?.dirt) g.act('block'); else g.role.pointer(g, 'move', [P.p.to[0], P.p.to[1] - 0.03]); } return; }
  if (s.third) { if (g.asking && wait(g, 0.4)) g.act(plan.length ? plan.shift() : s.c.run ? 'go' : 'stay'); return; }
  if (u.bat && !P.batted && !P.d3 && !P.awarded) {
    if (P.phase === 'set' && (plan[0] === 'bunt' || s.bunt && !plan.length) && !P.sq) g.act('bunt'); if (P.phase === 'flight' && !P.swung && plan[0] !== 'take') { const w = atWindow(P); if (w) { g.role.pointer(g, 'move', [w.v, w.h - (s.lift ? 0.03 : 0)]); const bad = P.p.type && !P.o.derby && (Math.abs(P.p.to[0]) > 0.28 || P.p.to[1] > 1.12 || P.p.to[1] < 0.42); if (!P.sq && !bad && P.t > w.t - 0.012) g.act('swing'); } } return;
  }
  if (s.steal && u.R) { if (g.asking && wait(g, 0.5)) g.act(plan.length ? plan.shift() : s.move === 'home' ? 'go' : 'back'); return; }
  if (u.F && me) {
    const G = P.guide; if (G && P.holder !== me) { const d = [G.at[0] - me.x, G.at[1] - me.y], l = Math.hypot(...d), e = g.facing(), r = [-e[1], e[0]], w = [d[0] / Math.max(1, l), d[1] / Math.max(1, l)]; if (l > 0.12) g.in.vec = () => [-(w[0] * r[0] + w[1] * r[1]), w[0] * e[0] + w[1] * e[1]]; }
    if (P.choice && wait(g, 0.3)) g.act('choose', plan.includes('s') ? 'step' : plan.includes('t') ? 'tag' : rightChoice(P)); else if (P.holder === me && !P.choice && g.asked && wait(g, 0.3)) { const n = plan.find((x) => /^\d$/.test(x)), o = P.options(me).filter((x) => x.m > -0.3).sort((a, b) => b.m - a.m)[0]; if (n) { plan.splice(plan.indexOf(n), 1); g.act('base', +n); } else if (o) g.act('base', o.k); }
  }
  if ((u.R || u.bat) && g.asking && wait(g, 0.3)) g.act(plan.length ? plan.shift() : 'go'); else if (u.bat && P.d3 && !g.did3) { g.did3 = 1; g.act('go'); }
  if (u.U !== undefined && !g.call) { const a = P.asks.find((x) => !x.done); if (a && P.t - a.t > 0.2) g.act('call', a.truth); else if (s.free && P.t > (P.hitT ?? P.windT ?? 0) + 2.5) g.act('call', s.truth || (s.calls || ['out'])[0]); }
}
// 상황 하나를 결과 화면까지. 돌려줌: { res, got, plays, time }
export function playOut(g, id, { seed = 11, plan = [], opt, max = 240, sit } = {}) {
  let res = null; g.onResult = (r) => { res = r; }; g.load(sit || deal(byId(id), { seed, level: g.level, opt })); g.didPick = g.did3 = 0; g.act('start'); const P = [g.play], pl = [...plan]; let t = 0;
  while (t < max && g.mode !== 'result') { if (g.play !== P[P.length - 1]) { P.push(g.play); g.didPick = g.did3 = 0; if (plan.keep) pl.splice(0, pl.length, ...plan); } if (g.mode === 'replay' || g.mode === 'verdict') g.act('skip'); bot(g, pl); g.frame(1 / 60); t += 1 / 60; }
  return { res, got: [...g.got], plays: P, time: t, done: g.mode === 'result' };
}
export { ALL, byId, deal };

// 상황마다 옳은 선택. 숫자는 던질 베이스(차례로), 없으면 가장 여유 있는 곳
const RIGHT = { 'ss-1b': [1], 'ss-dp': [2], '2b-pivot': [1], '3b-step': [3], 'cf-tagup': [4], 'lf-home': [4], 'rf-back': [1], 'p-bunt': [3], 'p-come': [2], 'c-steal': [2], 'c-force': [4] };
const RUN = { 'r1-ground': 'go', 'r1-fly': 'back', 'r1-liner': 'back', 'r1-two': 'go', 'r1-iff': 'back', 'r2-struck': 'back', 'r3-tagup': 'back' };
// 늘 옳게 고르는 손. think: 물음이 뜬 뒤 몇 초 만에 고를지
// 경기 속 주자의 옳은 선택: 엔진의 주자라면 어떻게 할지 물어봄
function runBrain(P, r, k) { const K = ['aim', 'through', 'round', 'tagup'], old = K.map((x) => r[x]); P.think(r, P.aheadOf(r)?.k ?? 9); const a = r.aim; K.forEach((x, i) => (r[x] = old[i])); const n = k[0] === 'x' ? +k[1] + 1 : r.k + 1; return a >= n * 27.43 - 1 ? 'go' : k === 'hit' || k === 'caught' ? (a <= r.k * 27.43 + 0.1 ? 'back' : null) : null; }
export function ace(g, st, think = 0.3) {
  const P = g.play, s = g.sit, u = s.user || {}, me = g.body; if (st.P !== P) { st.P = P; st.n = 0; g.didPick = g.did3 = 0; } if (!['set', 'live'].includes(g.mode)) return;
  if (u.F && me && P.choice) { if (g.think >= think) g.act('choose', rightChoice(P)); return; }
  if (u.F && me && P.holder === me && (P.phase === 'live' || P.batted)) { g.in.vec = () => null; if (g.asked && g.think >= think && !me.throwing) { const L = P.options(me), n = (RIGHT[s.id] || [])[st.n], o = L.find((x) => x.k === n) || L.filter((x) => x.m > -0.5).sort((a, b) => b.m - a.m)[0]; if (o) { st.n++; g.act('base', o.k); } } return; }
  if (u.R && g.asking && !s.steal && !s.third) { if (g.think < think * (g.asking.half ? 0.6 : 1)) return; const k = g.asking.k, a = g.sit.goal && !s.id ? runBrain(P, P.runner(u.R), k) : k === 'caught' ? (s.id === 'r3-tagup' ? 'go' : 'back') : k === 'hit' ? (s.c ? (s.c.stay ? 'back' : 'go') : RUN[s.id]) : s.id === 'b-first' ? (s.two ? 'go' : null) : null; if (a) g.act(a); return; }
  if (u.U !== undefined && s.free && !g.call) { const y = P.ifly ? 'infieldfly' : P.dead === 'balk' ? 'balk' : null; if (y) g.act('call', y); else if (P.t > (P.hitT ?? P.windT ?? s.wait ?? 0) + 3.4) g.act('call', 'none'); return; }
  if ((u.steal || s.steal && u.R || s.third) && g.asking && g.think < think) return; bot(g, []);
}
export function playAce(g, d, { think, max = 240 } = {}) { let res = null; g.onResult = (r) => { res = r; }; g.load(d); g.act('start'); const st = {}; let t = 0; while (t < max && g.mode !== 'result') { if (g.mode === 'replay' || g.mode === 'verdict') g.act('skip'); ace(g, st, think); g.frame(1 / 60); t += 1 / 60; } return { res, done: g.mode === 'result', t }; }

// 상황마다 검사 하나: 옳게 고르면 별 셋이고, 결과 화면에 제목과 까닭이 있어야 한다
export function checkSits(test, roles, { seed = 5, level = 1 } = {}) {
  for (const s of ALL.filter((x) => roles.includes(x.role))) test(`${s.id} ${s.title}`, () => {
    const g = makeGame({ level }), r = playAce(g, deal(s, { seed, level }), { think: 0.6 }); assert.ok(r.done, '결과 화면까지 가지 못함'); assert.equal(r.res.stars, 3, r.res.title + ' / ' + r.res.why);
    assert.ok(r.res.title?.length > 1, '제목이 없음'); assert.doesNotMatch(JSON.stringify(r.res), /undefined|NaN|\[object/, JSON.stringify(r.res).slice(0, 300));
  });
}
// 내 경기 한 판을 옳게 고르는 손으로 끝까지. each(M, 이번 차례 또는 중계)마다 불림
export function playMatch(M, { level = 1, think = 0.5, hand = ace, max = 300, turn = 150, each } = {}) {
  const g = makeGame({ level }); let steps = 0, turns = 0; g.lag = 3;
  while (!M.done && steps++ < max) {
    const W = M.stepG(); let x; do x = W.next(); while (!x.done); x = x.value; each?.(M, x); if (x.over) break; if (!x.sit) continue;
    turns++; g.M = null; const s = x.sit, A = {}; let over = false, t = 0; g.load(s); g.M = M; g.act('start'); g.mineDone = () => { g.mode = 'x'; over = true; };
    while (t < turn && !over) { if (g.mode === 'verdict' || g.mode === 'replay') g.act('skip'); hand(g, A, think); g.frame(1 / 60); t += 1 / 60; } if (!over) throw new Error(`내 차례가 끝나지 않음: ${s.tag} ${s.goal} ${g.mode} ${g.play.phase}`); each?.(M, { after: M.after(g.play, g), sit: s });
  }
  return { turns, steps, result: M.done ? M.result() : null };
}
// 수비수로 한 판: 반 이닝마다 아웃 셋, 점수판의 합과 점수, 기록이 서로 맞는지
export function checkMatch({ pos, seed, level }) {
  const M = new Match({ pos, seed, level }); let half = '', outs = 0, mine = 0; const r = playMatch(M, { level, each: (M, x) => {
    const S = M.st, k = S.inning + S.half; if (x.half || k !== half) { half = k; outs = 0; } assert.ok(S.outs >= outs && S.outs < 3, `아웃 ${outs} → ${S.outs}`); outs = S.outs; assert.equal(new Set(M.on.filter((v) => v !== null)).size, M.on.filter((v) => v !== null).length, '한 선수가 두 베이스에 있음 ' + M.on);
    S.bases.forEach((b, i) => assert.equal(!!b, M.on[i] !== null, `주자 표시가 다름 ${S.bases} ${M.on}`)); for (const t of ['away', 'home']) assert.equal(M.runs[t].reduce((a, v) => a + (v || 0), 0), S.score[t], '점수판의 합이 다름'); if (x.after) { mine++; assert.ok(x.after.title, '플레이 뒤의 한마디가 없음'); assert.doesNotMatch(JSON.stringify([x.after.title, x.after.sub, x.after.why]), /undefined|NaN/); }
  } });
  assert.ok(r.result, '경기가 끝나지 않음'); assert.ok(mine >= 4, '내 차례가 너무 적음 ' + mine); assert.ok(['win', 'walkoff', 'lose', 'tie'].includes(r.result.res)); const m = r.result.my; assert.ok(m.h <= m.ab && m.ab <= m.pa, JSON.stringify(m)); assert.doesNotMatch(JSON.stringify(r.result), /undefined|NaN/);
}
