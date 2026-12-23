// 심판: 자리 잡기, 플레이를 볼 곳으로 옮기기, 판정 동작. 사람이 심판이면 부를 때까지 기다린다.
import { MOVE, yawOf, dist } from './body.js';
import { Body } from './body.js';
import { B, uv, BAG, BASE_KO } from './base.js';

const VIEW = { 1: [23.4, 4.7], 2: [31.9, 31.3], 3: [4.7, 23.2], 4: [-2.7, -2.0] };                   // 베이스마다 플레이를 보기 좋은 자리(송구와 직각, 4~5m)
const SIDE = { ...VIEW, 1: [30.4, 4.4], 3: [4.4, 30.4] };                                                 // 사람이 심판이 아닐 때: 베이스로 들어가는 수비수 앞을 가로지르지 않는 자리
const UMP_OF = { 1: 1, 2: 2, 3: 3, 4: 0 };

// 2루심은 던지는 길과 사람 눈을 가리지 않게 베이스 바깥쪽에 섬
export const Umpires = {
  umps() {
    const on = this.state.bases.some(Boolean), U = { 0: uv(-2.35, -0.30), 1: [30.5, -1.6], 2: on ? [34.6, 31.4] : [31.5, 36.5], 3: [-1.6, 30.5] }; this.U = {}; this.todo = []; this.asks = [];
    for (const k in U) { if (this.o.umpAt?.[k]) U[k] = this.o.umpAt[k]; const b = new Body({ x: U[k][0], y: U[k][1], base: +k ? 'HandsKnees' : 'UmpSet', tag: 'U' + k, outfit: +k ? 'umpire' : 'plateump', vmax: 5 }); b.yaw = +k ? yawOf(-b.x, -b.y) : yawOf(...uv(1, 0)); b.k = +k; this.U[k] = b; }
  },
  later(dt, fn) { this.todo.push([this.t + dt, fn]); },
  runTodo() { if (!this.todo.length) return; const L = this.todo.filter((x) => x[0] <= this.t); if (!L.length) return; this.todo = this.todo.filter((x) => x[0] > this.t); for (const x of L) x[1](); },
  nearUmp(p) { let b = 1, d = 1e9; for (const k of [1, 2, 3]) { const e = dist(this.U[k].p, p); if (e < d) { d = e; b = k; } } return b; },
  // 판정 동작. 사람이 맡은 심판이면 물음(asks)만 남기고 기다림
  signal(k, clip, o = {}) {
    const u = this.U[k], F = this.o.askFor, W = this.o.askWho; if (this.user.U === k && !o.user && W && o.what === 'base' && o.who !== W) return null;                       // 물어볼 주자가 정해져 있으면 다른 주자의 일은 묻지 않음
    if (this.user.U === k && !o.user && (!F || F.includes(o.what) || F.includes(o.what + (o.base || '')))) { // 사람이 심판: 부를 때까지(hold) 플레이를 끝내지 않음. 조금 먼저 부른 것도 받아 줌
      const a = { t: this.t, k, clip, ...o, done: false }, p = this.preCall; this.asks.push(a); this.hold = this.t + (this.o.callWait ?? 3); if (p && this.t - p.t < 0.8) this.answer(a, p.what); this.onAsk?.(a); return a; }
    if (u.act && o.weak) return; u.halt(); const e = o.at; u.play(clip, { blend: 0.18, yaw: e ? yawOf(e[0] - u.x, e[1] - u.y) : undefined }); this.say('call', { u: k, clip, voice: o.voice, base: o.base, who: o.who }); return null;
  },
  // 플레이에서 일어난 일(e)을 보고 어느 심판이 무엇을 부를지 정함
  officiate(e) {
    const at = (k) => BAG[k], L = (d, f) => this.later(d, f);
    if (e.k === 'strike') L(e.hbp ? 0.1 : 0.12, () => this.signal(0, e.third ? 'UmpStrike3' : 'UmpStrike', { voice: e.third ? 'strike3' : 'strike', what: 'pitch', truth: 'strike', ev: e }));
    else if (e.k === 'ball') L(0.18, () => { if (this.user.U === 0) this.signal(0, null, { what: 'pitch', truth: 'ball', ev: e }); else this.say('call', { u: 0, clip: null, voice: e.walk ? 'ball4' : 'ball' }); });
    else if (e.k === 'out' && e.how === 'infield_fly') return;
    else if (e.k === 'out' && e.how === 'strikeout') return;
    else if (e.k === 'out') { const b = e.base || (e.at ? 0 : this.baseNear(e)), k = e.how === 'fly' ? (e.at && Math.hypot(...e.at) < 12 ? 0 : this.nearUmp(e.at || [20, 20])) : UMP_OF[b] ?? this.nearUmp(this.F[e.by]?.p || [20, 20]); L(e.how === 'fly' ? 0.12 : 0.26, () => this.signal(k, 'UmpOut', { voice: 'out', at: e.at || at(b), base: b, who: e.who, what: e.how === 'fly' ? 'fly' : 'base', truth: 'out', ev: e })); }
    else if (e.k === 'safe' && (e.close || this.user.U === UMP_OF[e.base])) { const k = UMP_OF[e.base]; L(0.26, () => { if (this.calledAt?.[e.base] > this.t - 1.2) return; this.signal(k, 'UmpSafe', { voice: 'safe', at: at(e.base), base: e.base, who: e.who, what: 'base', truth: 'safe', ev: e }); }); }
    else if (e.k === 'score' && (e.close || this.user.U === 0 && this.o.askFor?.includes('base4') && (this.o.askWho || e.who) === e.who)) L(0.26, () => this.signal(0, 'UmpSafe', { voice: 'safe', at: at(4), base: 4, who: e.who, what: 'base', truth: 'safe', ev: e }));
    else if (e.k === 'foul') { const k = this.lineUmp(); L(0.05, () => this.signal(k, 'UmpFoul', { voice: 'foul', what: 'line', truth: 'foul', ev: e })); }
    else if (e.k === 'fair' && this.nearLine()) { const k = this.lineUmp(); L(0.05, () => this.signal(k, 'UmpFair', { what: 'line', truth: 'fair', ev: e })); }
    else if (e.k === 'infieldfly') for (const k of [0, 1, 2, 3]) L(k ? 0.25 + k * 0.08 : 0.02, () => this.signal(k, 'UmpInfieldFly', { voice: k ? null : 'infieldfly', what: 'infieldfly', truth: 'infieldfly', ev: e, weak: true }));
    else if (e.k === 'dead' && e.why === 'home_run') L(0.3, () => this.signal(2, 'UmpHR', { what: 'homerun', truth: 'home_run', ev: e }));
    else if (e.k === 'dead' && (e.why === 'ground_rule_double' || e.why === 'overthrow')) L(0.3, () => this.signal(this.nearUmp(this.ballAt()), 'UmpFoul', { what: 'grd', voice: 'dead', truth: 'ground_rule_double', ev: e }));
    else if (e.k === 'hbp') L(0.15, () => this.signal(0, 'UmpFoul', { voice: 'dead', what: 'hbp', truth: 'hbp', ev: e }));
    else if (e.k === 'balk') L(0.05, () => this.signal(1, 'UmpPoint', { voice: 'balk', at: this.F[1].p, what: 'balk', truth: 'balk', ev: e }));
    else if (e.k === 'runnerhit') L(0.1, () => this.signal(this.nearUmp(e.at), 'UmpFoul', { voice: 'dead', what: 'runnerhit', truth: 'out', ev: e }));
  },
  baseNear(e) { const f = this.F[e.by], r = this.runner(e.who), p = r?.b.p || f?.p || [0, 0]; let b = 1, d = 1e9; for (const k of [1, 2, 3, 4]) { const w = dist(BAG[k], p); if (w < d) { d = w; b = k; } } return b; },
  lineUmp() { const p = this.ballAt(), side = p[0] > p[1] ? 1 : 3; return this.user.U === side || Math.hypot(p[0], p[1]) >= 26 ? side : 0; },
  nearLine() { const L = this.ball.tr?.events?.firstLand, p = L ? [L.x, L.y] : this.ballAt(); return Math.min(Math.abs(p[0]), Math.abs(p[1])) < 2.2; },
  // 사람이 부른 판정
  answer(a, what) { a.done = true; a.answer = what; a.dt = this.t - a.t; this.hold = 0; this.endAt = Math.max(this.endAt || 0, this.t + 1.3); },
  umpCall(what) { const k = this.user.U, clip = { out: 'UmpOut', safe: 'UmpSafe', strike: 'UmpStrike', ball: null, foul: 'UmpFoul', fair: 'UmpFair', infieldfly: 'UmpInfieldFly', dead: 'UmpFoul', balk: 'UmpPoint', homerun: 'UmpHR' }[what]; const a = this.asks.find((x) => !x.done), c = { t: this.t, what, ask: a || null, early: !a }; if (a) this.answer(a, what); else this.preCall = { t: this.t, what }; if (clip) { this.U[k].halt(); this.U[k].play(clip, { blend: 0.16 }); } this.say('usercall', { u: k, what, truth: a?.truth ?? null }); this.lastCall = c; return c; },
  umpStep(dt) {
    const live = this.phase === 'live' && !this.dead, b = this.ball; let hot = 0; if (live) { if (b.thrown && typeof b.k === 'number') hot = b.k; else if (this.holder?.throwing && typeof this.holder.throwing.k === 'number') hot = this.holder.throwing.k; else if (this.primary <= 6 && !this.noBat) hot = this.state.bases[0] && this.outs < 2 && !this.flyCaught ? 2 : 1; }
    for (const k in this.U) {
      const u = this.U[k], n = +k; u.eye = this.ballAt(); if (live && this.t > (this.hitT ?? 0) + 0.3 && !u.act) {
        u.base = 'Idle'; const mine = n === 0 ? 4 : n; let g = null;
        if (hot === mine || (this.R.some((r) => !r.out && !r.done && this.heading?.(r) === mine && r.touched < mine) && (n !== 0 || hot === 4))) g = (this.user.U === n ? VIEW : SIDE)[mine];
        else if (n === 0 && this.batted && this.primary > 2 && !this.R.some((r) => r.k === 3 || r.k === 2 && this.primary > 6)) g = [5.5, -1.6]; else if (n === 2 && this.primary > 6) g = [31.9, 31.3];
        const mine_ = this.user.U === n; if (this.t - (u.giveT ?? -9) < 0.45) u.halt(); else if (g && dist(u.p, g) > 0.35) u.go(g[0], g[1], mine_ ? { v: 3.9, shuffle: 99, face: yawOf(u.eye[0] - u.x, u.eye[1] - u.y) } : { v: 4.6, shuffle: 0.6 }); else if (g) { u.halt(); if (hot === mine) { u.base = 'HandsKnees'; u.eye = [...BAG[mine], 0.5]; } }
      } else if (!live && !u.act && this.phase !== 'over' && this.phase !== 'live') u.base = n ? 'HandsKnees' : 'UmpSet';
      u.step(dt, this.t);
    }
  },
};
export { MOVE, B, BASE_KO };
