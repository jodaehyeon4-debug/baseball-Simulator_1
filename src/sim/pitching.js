// 투구와 그다음 일: 포구·블로킹·빠진 공, 볼과 스트라이크, 스윙, 낫아웃, 몸에 맞는 공, 도루, 견제, 보크.
import * as R from '../rules.js';
import { simulate, sampleAt, aimWithSpin, launch } from '../play/physics.js';
import { PITCHES, spinVector } from '../play/pitches.js';
import { MOVE, clamp, ss, yawOf, dist } from './body.js';
import { B, S2, uv, BAG, ZONE, OVER, backspin } from './base.js';
import { groundH } from './ground.js';

const UC = -0.50;                                                                 // 포수 미트가 공을 받는 면(홈플레이트 꼭짓점에서 뒤로 0.5m)
// 투구 폼: 부르는 이름, 구속 차이(km/h), 팔 각도만큼 기울어지는 회전축(시 단위)
export const FORM = { Pitch_C: { name: '스리쿼터', kmh: 0, tilt: 0, say: '팔을 비스듬히 올려 던져요. 가장 많은 투수가 쓰는 폼이에요.' }, Pitch_B: { name: '와인드업', kmh: 1, tilt: 0, say: '다리를 크게 들어 힘을 모아 던져요. 주자가 없을 때 써요.' }, Pitch_Over: { name: '오버핸드', kmh: 1, tilt: -0.4, say: '팔을 머리 위로 높이 올려 던져요. 공이 위에서 아래로 꽂혀요.' }, Pitch_Side: { name: '사이드암', kmh: -3, tilt: 0.9, say: '팔을 옆으로 휘둘러 던져요. 공이 옆으로 많이 휘어요.' }, Pitch_Sub: { name: '언더핸드', kmh: -8, tilt: 1.6, say: '허리를 숙여 땅 가까이에서 던져요. 공이 아래에서 떠오르는 것처럼 보여요.' }, Pitch_A: { name: '세트 포지션', kmh: 0, tilt: 0, say: '' } };
const spinFor = (type, left, form) => { const k = FORM[form]?.tilt || 0; return left ? (v) => { const s = spinVector(type, [v[1], v[0], v[2]], k); return [-s[1], -s[0], -s[2]]; } : (v) => spinVector(type, v, k); };
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());

// 휘두른 결과. e: 때의 어긋남(초, 빠르면 −), W: 봐주는 폭, aim: 방망이를 댄 곳 [가로, 높이] 또는 null(자동), at: 공이 온 곳
export function batContact({ e, W = 0.06, R: rad = 0.23, aim = null, at, left = false, r, power = 0, lift = 0, bunt = false }) {
  const dx = aim ? aim[0] - at[0] : 0, dz = aim ? aim[1] - at[1] : (r() - 0.5) * 0.06, miss = Math.hypot(dx * 0.8, dz), t = e / W, pull = left ? -1 : 1;
  if (bunt) { if (miss > Math.max(0.2, rad * 0.9)) return { kind: 'miss', why: 'aim' }; const f = miss > Math.max(0.12, rad * 0.55); return { kind: f ? 'foul' : 'fair', hit: { speed: 9 + r() * 4, angle: f ? 48 : -18 + r() * 8, spray: f ? -40 : 18 + r() * 54, rpm: 600 } }; }
  if (Math.abs(t) > 1) return { kind: 'miss', why: t < 0 ? 'early' : 'late' }; if (miss > rad) return { kind: 'miss', why: dz < -0.1 ? 'under' : dz > 0.1 ? 'over' : 'aim' };
  const q = clamp(1 - t * t * 0.55 - (miss / rad) ** 2 * 0.75, 0, 1), spray = 45 - t * 52 * pull + gauss(r) * 7, angle = clamp(11 + lift - dz * 210 * Math.min(1, 0.23 / rad) + (at[1] - 0.78) * 20 + gauss(r) * 5, -40, 78), speed = clamp(21 + q * 22 + power + gauss(r) * 2, 13, 50);
  if (q < 0.22) return { kind: 'foul', why: Math.abs(t) > 0.7 ? (t < 0 ? 'early' : 'late') : 'aim', hit: foulHit(r) };
  return { kind: spray < -1 || spray > 91 ? 'foul' : 'fair', why: t < -0.7 ? 'early' : t > 0.7 ? 'late' : null, q, hit: { speed, angle, spray, rpm: backspin(angle) } };
}

// 뒤나 옆으로 튀는 파울 타구
// 공이 오는 동안 타자가 스윙 쪽으로 미리 나아간 만큼(초). s: 공이 맞을 때를 0으로 본 시각. 0.3초 전부터 서서히 빨라졌다가, 맞을 때를 넘기면 방망이를 멈춤
const gather = (s) => { const up = clamp(s + 0.30, 0, 0.10), go = clamp(s + 0.20, 0, 0.16), end = clamp(s + 0.04, 0, 0.08); return 0.55 * (up * up / 0.20 + go + end - end * end / 0.16); };
export const foulHit = (r) => (r() < 0.55 ? { speed: 27 + r() * 9, angle: 38 + r() * 34, spray: r() < 0.5 ? 122 + r() * 50 : -32 - r() * 50, rpm: 2600 } : { speed: 24 + r() * 12, angle: -14 + r() * 40, spray: r() < 0.5 ? 98 + r() * 22 : -8 - r() * 22, rpm: 400 });

export const Pitching = {
  // p: { type, to: [가로(1루 쪽 +), 높이], form, kmh, left, swing: { clip, hit } | { clip, miss: true }, hbp, pass: { dx, sp, lost(포수가 공을 찾는 시간) }, steal: [1, 2], jump }
  pitch(p = {}) {
    p = { left: !!this.o.lefty?.[1], ...p }; if (p.left === undefined) p.left = !!this.o.lefty?.[1];
    const P = PITCHES[p.type || 'four'], b = this.F[1], form = p.form || this.o.form || 'Pitch_A', m = MOVE[form]; this.p = { type: 'four', to: [0, 0.8], form, ...p }; this.phase = 'windup'; if (p.hbp && this.batter) this.p.to = [this.bodySide() * Math.max(0.6, Math.abs(this.p.to[0])), clamp(this.p.to[1], 0.55, 1.35)]; b.left = !!p.left;
    b.play(form, { hold: true, keep: false, blend: 0.3 }); b.vx = b.vy = 0; this.windT = this.t; this.relT = this.t + m.release;
    const from = b.at(m.hand), to = [...uv(p.u ?? 0.30, this.p.to[0]), this.p.to[1]], kmh = p.kmh || P.kmh + (FORM[form]?.kmh || 0), a = aimWithSpin(from, to, (kmh / 3.6) * 1.045, spinFor(this.p.type, p.left, form)); this.pt = { from, to, ...a, kmh }; this.contactT = this.relT + a.T; this.wobble();
    const w = MOVE[p.swing?.clip || this.swingClip]; this.swingT = this.batter && w && !p.hbp && !this.sq ? this.contactT - w.contact + (p.swing?.off || 0) : undefined; this.loaded = !!this.sq; this.swung = this.took = false; this.crossed = false;
    if (p.swing?.clip === 'Bunt' && !this.sq) { this.swingT = undefined; this.later(Math.max(0, m.release - 0.42), () => this.square(true)); }                    // 컴퓨터 타자의 번트: 공이 손을 떠나기 조금 전에 방망이를 댐
    this.cov = { 1: 3, 2: p.cover2 || (this.batter?.b.left ? 6 : 4), 3: 5, 4: 1 }; this.primary = 2;
    for (const k of p.steal || []) { const r = this.runner('R' + k); if (r) { r.goAt = this.t + (p.jump ?? 0.22); r.steal = true; } }
    this.say('pitch', { type: this.p.type }); return this;
  },
  // 사람이 방망이를 휘두름. aim: [가로, 높이] 또는 null
  // lead: 누른 뒤 맞기까지 걸리는 시간(초). R: 봐주는 거리(m), lift: 공을 띄우는 정도(도)
  swing({ aim = null, W = 0.06, R = 0.23, bunt = false, power = 0, lift = 0, lead: ld, luck = 1 } = {}) {
    if (this.swung || this.sq || !this.batter?.box || !['windup', 'flight'].includes(this.phase) || this.crossed) return null; const clip = bunt ? 'Bunt' : this.swingClip, w = MOVE[clip], b = this.batter.b, lead = ld ?? (bunt ? 0.2 : w.contact - w.launch);
    this.swung = true; const e = this.t + lead - this.contactT, ok = Math.abs(e) <= W || bunt; const meet = () => batContact({ e: bunt ? 0 : e, W, R, aim, at: this.p.to, left: b.left, r: this.r, power, lift, bunt }); let c = this.phase === 'flight' ? meet() : { kind: 'miss', why: 'early' }; if (!bunt && c.kind === 'fair' && c.q > 0.5 && !this.o.derby) c = this.luckiest(c, meet, luck);
    if (!ok && c.kind !== 'miss') c = { kind: 'miss', why: e < 0 ? 'early' : 'late' }; const T = c.kind === 'miss' ? lead : Math.max(0.045, this.contactT - this.t);
    const on = !bunt && b.act?.name === clip && b.act.t > w.contact - 0.3, from = bunt ? w.contact - 0.2 : on ? Math.min(b.act.t, w.contact - 0.06) : w.launch;
    b.play(clip, { from, rate: clamp((w.contact - from) / T, 0.5, 2.4), blend: bunt ? 0.18 : on ? 0 : 0.09, keep: true, hold: true, settle: w.contact }); this.loaded = true; this.swingT = undefined; this.swingE = e; this.contact = c; this.bunt = bunt; this.say('swing', { e, kind: c.kind, why: c.why, bunt, user: true }); return c;
  },
  // 잘 맞힌 공은 몇 갈래 가운데 수비수 사이로 빠지는 쪽을 고름(n: 갈래 수). 그래야 제대로 맞힌 보람이 있음
  luckiest(c, again, n) { let best = c, top = n > 1 ? this.gap(c.hit) : 9; for (let i = 1; i < n && top < 1; i++) { const d = again(), g = d.kind === 'fair' ? this.gap(d.hit) : -9; if (g > top) { best = d; top = g; } } return best; },
  // 그 타구를 수비수가 얼마나 잡기 어려운가: 1 넘으면 안타, 0 아래면 잡힘
  gap(h) {
    const L = launch({ ...h, from: [...uv(this.p.u ?? 0.30, this.p.to[0]), this.p.to[1]] }), tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 11 }), keep = this.ball; if (tr.events.overFence && !tr.events.firstLand) return 3; this.ball = { mode: 'live', tr, t0: this.t, ev: {} }; let g = 2;
    for (let k = 1; k <= 9; k++) { const c = k === 2 ? null : this.intercept(this.F[k], { late: 0.42 }); if (!c || c.dive) continue; if (c.air) g = Math.min(g, -c.slack); else if (k < 7) { const T = c.t - this.t + 0.95 + dist(c.root, BAG[1]) / 33; g = Math.min(g, (T - 4.35) * 2.2 + 0.4); } } this.ball = keep; return g;
  },
  // 던지기 전에 노리는 곳을 바꿈(사람이 투수일 때 손을 놓는 순간의 어긋남까지 넣어서)
  aimPitch(to) { this.p.to = to; const from = this.pt.from, a = aimWithSpin(from, [...uv(this.p.u ?? 0.30, to[0]), to[1]], (this.pt.kmh / 3.6) * 1.045, spinFor(this.p.type, this.p.left, this.p.form)); Object.assign(this.pt, { to: [...uv(this.p.u ?? 0.30, to[0]), to[1]], ...a }); this.contactT = this.relT + a.T; this.wobble(); const w = MOVE[this.p.swing?.clip || this.swingClip]; if (this.batter && w && this.swingT !== undefined) this.swingT = this.contactT - w.contact; },
  // 너클볼은 던질 때마다 다르게 흔들려서 겨눈 곳으로 가지 않음. 흔들림까지 넣어 홈을 지날 자리와 때를 미리 구해 둠(타자의 눈, 방망이, 판정이 모두 이 자리를 씀)
  wobble() {
    const amp = PITCHES[this.p.type].flutter, p = this.pt; if (!amp) return; p.fl = { amp, seed: 1 + Math.floor(this.r() * 1e9) }; const u = this.p.u ?? 0.30, e = simulate(p.from, p.v0, { spin: p.spin, airOnly: true, untilU: u, maxT: 3, flutter: p.fl }).end, v = (e.x - e.y) * S2;
    this.p.to = [v, e.h]; p.to = [...uv(u, v), e.h]; this.contactT = this.relT + e.t;
  },
  // 번트를 막으려고 1루수와 3루수가 달려 나올 자리: 홈 쪽으로 다섯 걸음 남짓
  chargeAt(f) { const p = this.POS[f.no], l = Math.hypot(p[0], p[1]) || 1, k = (l - 8.5) / l; return [p[0] * k, p[1] * k]; },
  // 번트 자세: 미리 대고 기다리면 공이 올 때 방망이에 맞음. 한 번 더 부르면 방망이를 뺌
  square(on = true) {
    const b = this.batter?.b; if (!b || !this.batter.box || this.swung || this.crossed || !['set', 'windup', 'flight'].includes(this.phase)) return false; if (on === !!this.sq) return false;
    if (on) { this.sq = { t: this.t }; this.swingT = undefined; this.loaded = true; b.play('Bunt', { from: 0, blend: 0.16, keep: true, hold: true }); this.say('square', {}); if (this.user.R !== 'B') for (const n of [3, 5]) if (this.user.F !== n) { const f = this.F[n], w = this.chargeAt(f); f.base = 'Ready'; f.go(w[0], w[1], { v: 5.2, face: yawOf(-w[0], -w[1]), shuffle: 1.2 }); } } else { this.sq = null; b.stop(0.3); } return true;
  },
  buntStep(aim) { // 번트 자세로 공을 맞는 순간
    if (this.p.swing?.hit) { this.swung = this.bunt = true; this.contact = { kind: 'fair', hit: this.p.swing.hit }; this.say('swing', { kind: 'fair', bunt: true }); return this.contact; }
    const c = batContact({ e: 0, R: this.sqR || 0.23, aim, at: this.p.to, left: this.batter.b.left, r: this.r, bunt: true }); this.swung = true; this.bunt = true; this.contact = c; this.swingE = 0; this.say('swing', { e: 0, kind: c.kind, why: c.why, bunt: true, user: true }); return c;
  },
  release_() {
    this.onRelease?.(this); this.phase = 'flight'; const p = this.pt, F1 = this.F[1]; this.live((this.pitchTr = simulate(p.from, p.v0, { spin: p.spin, maxT: 3.2, flutter: p.fl }))); this.ball.pitched = true; this.pitchT0 = this.t; this.ball.spin = p.spin; F1.h = groundH(F1.x, F1.y); for (const r of this.R) if (r.k && !r.steal && !r.out) r.aim = r.k * B + r.lead + [0, 1.5, 1.9, 2.2][r.k];      // 공이 떠나면 주자는 두어 걸음 더 나옴(세컨드 리드)
    if (this.hold1) { const f = this.F[3]; f.base = 'Ready'; f.go(25.5, 2.9, { v: 4.4, face: yawOf(-25.5, -2.9), shuffle: 9 }); }                    // 투수가 던지면 1루수는 두어 걸음 나와 수비 자세를 잡음
    this.say('release', { kmh: p.kmh, type: this.p.type }); this.planReceive();
  },
  // 포수가 공을 받을 곳과 때
  planReceive() {
    const tr = this.ball.tr, t0 = this.ball.t0, c = this.F[2], land = tr.events.firstLand?.t ?? 1e9; let s = 0.25, q = sampleAt(tr, s);
    for (; s < tr.end.t; s += 1 / 240) { q = sampleAt(tr, s); if ((q.x + q.y) * S2 <= UC) break; }
    const v = (q.x - q.y) * S2, dirt = s > land; this.recv = { t: t0 + s, q: [q.x, q.y, q.h], v, dirt }; c.shiftTo = uv(-1.02, clamp(Math.abs(v) > 0.28 ? v - Math.sign(v) * 0.22 : 0, -0.5, 0.5));
    if (this.p.pass) return; if (!dirt && (this.user.F !== 2 || this.auto || this.input.easy)) c.grab = { t: t0 + s, q: this.recv.q, clip: 'CatchSet', sure: true, go: true, pitch: true };
  },
  // 사람이 포수일 때: 미트를 댄 곳 [가로, 높이]. 공이 오는 때 가까우면 잡음
  mitt(v, h) { this.mittAt = [v, h]; },
  pitchStep(dt) {
    if (this.phase === 'windup' && this.t >= this.relT) this.release_();
    this.batStep(); const c = this.F[2];
    for (const r of this.R) if (r.goAt && this.t >= r.goAt && r.aim < (r.k + 1) * B) { r.goAt = 0; r.aim = (r.k + 1) * B; this.say('steal', { who: r.id }); const f = this.F[this.cov?.[r.k + 1]]; if (f) f.coverAt = this.t + 0.38; }
    if (this.phase === 'windup' || this.phase === 'flight') for (const n in this.F) { const f = this.F[n]; if (f.coverAt && this.t >= f.coverAt && this.user.F !== f.no) { const k = [1, 2, 3].find((q) => this.cov[q] === f.no); if (k) { const s = this.spotFor(k, f); f.go(s[0], s[1], { shuffle: 1.2 }); } } }
    if (this.sq && this.batter.b.act) { const a = this.batter.b.act, w = MOVE.Bunt.contact; a.rate = a.t >= w - 0.2 && (this.phase !== 'flight' || this.t < this.contactT - 0.2) ? 0 : 1; }                    // 번트 자세로 방망이를 댄 채 공을 기다림
    if (this.phase !== 'flight') return;
    if (c.shiftTo) { const k = 1 - Math.exp(-dt * 9); c.x += (c.shiftTo[0] - c.x) * k; c.y += (c.shiftTo[1] - c.y) * k; }
    if (this.p.hbp && !this.hbpGo && this.t >= this.contactT - 0.16) { this.hbpGo = true; this.batter.b.play('HitBy', { blend: 0.12 }); }
    if (this.sq && this.t >= this.contactT && !this.crossed && !this.swung) this.buntStep(this.sqAim ?? null);
    if (this.t >= this.contactT && !this.crossed) {
      this.crossed = true; const H = this.contact?.hit || (!this.contact && this.p.swing?.hit); if (H) { this.batted = true; return this.hit(H, this.pt.to); }
      if (this.p.hbp) return this.hitBatter(); this.truth = this.judgePitch(); this.onPlate?.(this);
    }
    const Q = this.recv; if (!Q || c.grab || this.ball.mode !== 'live' || !this.ball.pitched) return;
    if (this.user.F === 2 && !this.auto && !this.p.pass && this.mittAt && this.t >= Q.t - 0.16 && !Q.dirt) { const m = this.mittAt, q = [(Q.q[0] - Q.q[1]) * S2, Q.q[2]]; if (Math.hypot(m[0] - q[0], (m[1] - q[1]) * 0.9) < (this.input.mittR || 0.17)) { c.grab = { t: Q.t, q: Q.q, clip: 'CatchSet', sure: true, go: true, pitch: true }; return; } }
    if (Q.dirt && !this.p.pass && !this.blockGo && this.t >= Q.t - 0.24 && (this.user.F !== 2 || this.auto || this.input.block || this.input.easy)) { this.blockGo = true; c.play('Block', { hold: true, blend: 0.1 }); }
    if (this.t >= Q.t) { const v = this.vel(this.t - 0.02), sp = Math.hypot(v[0], v[1]) || 1;                                    // 막아 세운 공은 앞에 떨어지고, 놓친 공은 뒤로 빠짐
      const g = this.blockGo ? { v: [-v[0] * 0.045 + (this.r() - 0.5) * 0.7, -v[1] * 0.045 + (this.r() - 0.5) * 0.7, 0.9], h: Math.min(0.55, Math.max(0.16, Q.q[2])) } : (() => { const k = this.p.pass?.sp ?? 0.34, a = (this.p.pass?.dx ?? (this.r() - 0.5)) * 0.9, c1 = Math.cos(a), s1 = Math.sin(a); return { v: [(v[0] * c1 - v[1] * s1) * k, (v[0] * s1 + v[1] * c1) * k, 1.2 + this.r()], h: Q.q[2] }; })();
      this.live(simulate([Q.q[0], Q.q[1], Math.max(0.06, g.h)], g.v, { maxT: 9 })); this.ball.loose = true; this.landed = true; this.say(this.blockGo ? 'block' : 'passed', { at: Q.q, sp }); this.pitchDone(false); }
  },
  batStep() {
    const r = this.batter, b = r?.b; if (!r?.box || this.swingT === undefined || this.phase === 'live') return; const sw = this.p.swing, clip = sw?.clip || this.swingClip, w = MOVE[clip];
    if (!this.loaded) { if (this.t >= this.swingT) { this.loaded = true; b.play(clip, { from: Math.max(0, this.t - this.swingT), blend: 0.25, keep: true, hold: true }); } return; }
    if (this.swung || this.took || !b.act) return;
    if (sw && !sw.user) { if (b.act.t >= w.launch) { this.swung = true; this.say('swing', { kind: sw.hit ? 'fair' : 'miss' }); } }
    else if (b.act.t >= w.contact - 0.22) { b.act.rate = 0; b.act.t = Math.max(b.act.t, w.contact - 0.22 + gather(this.t - this.contactT)); // 공이 다가오면 엉덩이부터 열며 칠 준비를 이어 가고, 누르는 순간 그 자세에서 그대로 방망이가 나감(멈춰 선 채로 기다리지 않음)
      if (this.t > this.contactT + (this.user.R === 'B' ? 0.03 : -0.05) && !this.R.some((q) => q.steal)) this.take(); }           // 참음: 다리를 디딘 채 멈췄다가 앞발을 거두고 방망이를 내림
  },
  take() { this.took = true; const r = this.batter; r.b.play('Take_' + (this.p.swing?.clip || this.swingClip).slice(6), { blend: 0.4 }); r.b.base = 'Rest'; },
  // 치지 않은 공에서 플레이가 벌어졌을 때(도루, 빠진 공): 타자는 포수의 송구가 떠날 때까지 가만히 서 있다가 방망이를 내리고, 홈에서 물러나 길을 내어 줌
  boxStep() {
    const r = this.batter, b = r?.b; if (!r?.box || !this.noBat || this.pick || this.phase !== 'live' || this.swung || this.sq || this.swingT === undefined) return;
    if (!this.took) { if (this.loaded && b.act && (this.ball.thrown && this.t > this.ball.t0 + 0.08 || this.t > this.hitT + 1.0)) this.take(); return; }
    if (r.back || this.user.R === 'B' || b.act && b.act.t < 0.75) return; r.back = true; if (b.act) b.stop(0.4); const home = this.R.some((q) => q.k === 3 && !q.out && q.aim > 3 * B + 5), u = (b.x + b.y) * S2, v = (b.x - b.y) * S2; b.go(...uv(u - (home ? 0.9 : 0.1), v + Math.sign(v) * (home ? 2.4 : 0.8)), { v: home ? 2.6 : 1.5, shuffle: 1.0 });
  },
  bodySide() { return this.batter?.b.left ? 1 : -1; },                                                                                              // 타자의 몸이 있는 쪽(1루 쪽이 +)
  judgePitch() { // 공이 스트라이크 존을 지났나
    const tr = this.ball.tr, z = this.o.zone || ZONE, land = tr.events.firstLand?.t ?? 1e9; let inz = false, bounced = false; const tb = this.t - this.ball.t0;
    for (let s = Math.max(0.1, tb - 0.03); s < tb + 0.03; s += 1 / 800) { const q = sampleAt(tr, s), u = (q.x + q.y) * S2, v = (q.x - q.y) * S2; if (u > 0.432 || u < 0) continue; if (s > land) { bounced = true; break; } if (Math.abs(v) <= 0.2159 - Math.max(0, 0.216 - u) + 0.0366 && R.inStrikeZone({ x: v, z: q.h }, z)) inz = true; }
    return { x: this.p.to[0], z: this.p.to[1], zone: inz && !bounced, bounced, swung: this.swung };
  },
  hitBatter() {
    this.hbp = true; if (this.batter) this.batter.b.base = 'Rest'; const v = this.vel(this.t - 0.02), q = this.ballAt(); this.live(simulate(q, [-v[0] * 0.10, -v[1] * 0.10, 1.4], { maxT: 6 })); this.ball.loose = true; this.landed = true; this.truth = { ...this.judgePitch(), zone: false, swung: this.swung };
    this.kind = this.swung ? 'strike' : 'hbp'; this.say(this.kind, { hbp: true, swung: this.swung }); this.dead = this.kind === 'hbp' ? 'hbp' : 'dead_strike'; if (this.dead === 'hbp') this.award({ B: 1 }, 1.9); this.endAt = this.t + (this.dead === 'hbp' ? (this.o.brisk ? 3.6 : 5.0) : 2.2);
  },
  // 볼데드 뒤 안전하게 걸어가는 베이스. 밀리는 주자는 저절로 함께 감. to: { B: 1, R1: 2 … }
  award(to, wait = 0.5, jog = 0.42) {
    const A = { ...to }; if (A.B === 1) { let k = 1; while (k <= 3 && this.R.some((r) => r.k === k && !r.out)) { A['R' + k] ??= k + 1; k++; } } this.awarded = A;
    for (const r of this.R) { if (r.out || r.done) continue; const k = A[r.id]; r.jog = jog; r.through = false; r.sl = null; r.steal = false; if (k) { r.walkAt = this.t + wait; r.walkTo = k; } else if (r.id !== 'B') r.aim = r.k * B; }
  },
  // 치지 않은(또는 헛친) 공이 끝남
  pitchDone(caught) {
    if (this.kind) return; const st = this.state, T = this.truth || (this.truth = this.judgePitch()), kind = T.swung || T.zone ? 'strike' : 'ball', third = kind === 'strike' && st.strikes === 2, walk = kind === 'ball' && st.balls === 3, d3 = third && !caught && (!st.bases[0] || st.outs === 2); this.kind = kind; this.d3 = d3; this.uncaught = !caught;
    this.say(kind, { ...T, third, walk, d3, caught }); const B_ = this.batter;
    if (third && !d3 && B_) this.out('B', 'strikeout', 2);
    // 볼넷에서 뛰던 주자: 밀려서 가는 주자는 태그와 상관없이 다음 베이스를 얻음. 1루가 빈 채 2루에서 뛴 주자만 태그로 잡을 수 있음
    const free = this.R.some((r) => r.steal && !r.out && [...Array(r.k - 1)].some((_, i) => !st.bases[i])); if (walk && free) { this.awarded = { B: 1 }; Object.assign(B_, { jog: 0.42, walkAt: this.t + 0.7, walkTo: 1 }); this.later(3.4, () => { this.endAt ??= this.t; }); }
    if (walk && !free) { this.award({ B: 1 }, 0.7); this.endAt = this.t + (this.o.brisk ? 2.2 : 3.4); return; }
    const moving = d3 || !caught || this.R.some((r) => r.k && !r.out && !r.done && r.aim > r.k * B + 6);
    if (!moving || this.outs >= 3) { this.endAt = this.t + (this.o.brisk ? (third ? 1.45 : 0.8) : third ? 2.0 : 1.35); for (const r of this.R) if (r.k) r.aim = Math.min(r.aim, r.k * B); return; }
    this.phase = 'live'; this.noBat = true; this.hitT = this.t; this.fair = 'live'; for (const n in this.F) { const f = this.F[n]; f.readyAt = Math.max(f.readyAt || 0, this.t + (n === '2' ? 0.12 + (this.p.pass?.lost || 0) : 0.2)); if (n !== '2') f.grab = null; } this.F[2].base = 'Ready'; this.F[2].shiftTo = null;
    if (d3 && B_) { this.batRun = true; B_.box = false; B_.goT = this.t + 0.45; B_.aim = B + OVER; B_.through = true; if (this.user.R === 'B') B_.aim = 0; }
    if (!caught) this.assign(); else { this.F[2].job = null; for (const k of [1, 2, 3]) { const f = this.F[this.cov[k]]; if (f) f.job = { k: 'base', base: k }; } } this.runnersThink(true);
  },
  // 견제: 투수판에 발을 댄 채 베이스로 던짐. fake: 던지는 시늉만
  pickoff(k, { fake = false } = {}) {
    if (this.phase === 'windup') return this.balk('start'); const r = this.runner('R' + k), f = this.F[1]; if (this.phase !== 'set' || !r) return false; this.cov = { 1: 3, 2: this.o.cover2 || 6, 3: 5, 4: 2 };
    if (fake) { const b = BAG[k]; f.play('ThrowSide', { from: 0.04, rate: 0.7, blend: 0.18, hold: true, yaw: yawOf(b[0] - f.x, b[1] - f.y), center: true }); this.later(0.38, () => { f.act && (f.act.rate = 0); f.stop(0.4); }); if (k !== 2) this.later(0.3, () => this.balk('fake')); else { this.say('fake', { base: k }); this.endAt = this.t + 1.4; this.kind = 'fake'; } return true; }
    this.phase = 'live'; this.noBat = true; this.pick = k; this.hitT = this.t; this.fair = 'live'; this.primary = 1; for (const n in this.F) { this.F[n].readyAt = this.t + 0.12; this.F[n].job = null; } this.F[this.cov[k]].job = { k: 'base', base: k }; f.yaw = yawOf(BAG[k][0] - f.x, BAG[k][1] - f.y); this.say('pickoff', { base: k }); r.reactAt = this.t + (this.o.wake ?? 0.24); this.throwTo(f, k, true); return true;
  },
  // 사람이 주자일 때 도루: 투수가 움직이기 전에 뛰면 투수가 1루로 던짐
  userSteal() {
    const r = this.meR; if (!r || r.steal || !['set', 'windup', 'flight'].includes(this.phase)) return; r.steal = true; r.stealT = this.t; this.say('steal', { who: r.id, user: true }); if (this.phase === 'set') { this.later(0.42, () => { if (this.phase === 'set') this.pickoff(r.k); }); return; }
    const f = this.F[this.cov?.[r.k + 1]]; if (f) f.coverAt = this.t + 0.38;
  },
  balk(why) {
    if (this.dead) return; this.dead = 'balk'; this.balkWhy = why; this.say('balk', { why }); const f = this.F[1]; if (f.act) f.act.rate = 0.25; this.later(0.35, () => f.stop(0.5)); this.holder = f; this.ball = { mode: 'held', by: 1, t: this.t }; const A = {}; for (const r of this.R) if (r.k) A[r.id] = r.k + 1; this.award(A, 1.1); this.endAt = this.t + 4.6; return true;
  },
  // 볼·스트라이크만 바뀌는 공, 도루·폭투·낫아웃이 섞인 공의 결과
  pitchResult() {
    const st = this.state, k = this.kind; if (this.pick || k === 'fake') { const s = R.resolvePlay(st, this.ev), over = s.state.half !== st.half; if (!over) { s.state.balls = st.balls; s.state.strikes = st.strikes; } return { ...s, call: k === 'fake' ? 'fake' : 'pickoff' }; }
    if (this.dead === 'hbp') { const a = R.applyPitch(st, 'hbp'); return { ...a, runs: this.runsOf(st, a.state), call: 'hbp' }; }
    if (this.noBat && this.awarded?.B) return { ...R.resolvePlay(st, [...this.ev, { t: this.t, type: 'reach', who: 'B', base: 1 }]), call: 'walk' };
    if (!this.noBat || k === 'ball' && st.balls === 3) { const a = R.applyPitch(st, k, { thirdStrikeCaught: !this.uncaught || !this.d3 }); return { ...a, runs: this.runsOf(st, a.state), call: a.result }; }
    const s = R.resolvePlay(st, this.ev), over = s.state.half !== st.half || s.state.outs >= 3, third = k === 'strike' && st.strikes === 2; if (!over && !third) { s.state.balls = st.balls + (k === 'ball' ? 1 : 0); s.state.strikes = st.strikes + (k === 'strike' ? 1 : 0); } return { ...s, call: this.d3 ? 'dropped_third_strike' : third ? 'strikeout' : k };
  },
  runsOf(a, b) { const t = R.battingTeam(a); return b.score[t] - a.score[t]; },
};
