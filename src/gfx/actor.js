// 움직이는 선수: 자리·방향·빠르기를 받아 걷기~질주를 섞고, 동작을 끊김 없이 갈아타고, 글러브·시선을 목표에 맞춘다.
// 경기장 좌표: x = 1루 쪽, y = 3루 쪽, h = 높이(m). three 좌표로는 (x, h, −y).
import * as THREE from 'three';
import { Athlete, Pose, data } from './athlete.js';
import { Rigger, GRIP, SPOT } from './control.js';
import { MOVE } from './moveinfo.js';
import { drawDecal } from './teams.js';
import { groundH } from '../sim/ground.js';
import { Feet } from './feet.js';
import { FEET, STEP } from './footinfo.js';

const HANDS_FP = [['l', [0.155, 0.40, -0.335], [-0.28, 0.72, 0.62], [-0.35, 0.35, 0.75]], ['r', [-0.17, 0.36, -0.40], [0.35, 0.80, 0.30], [0.55, -0.15, 0.6]]];   // 1인칭에서 두 손의 자리(눈에서 [왼쪽, 앞, 위]), 손가락 쪽, 손등 쪽
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QT = () => new THREE.Quaternion();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const yawOf = (dx, dy) => Math.atan2(dx, -dy); // 그쪽을 보는 각
const UP = V(0, 0, 1), XA = V(1, 0, 0);
const t1 = V(), t2 = V(), t3 = V(), c1 = V(), c2 = V(), q1 = QT(), q2 = QT(), q3 = QT();
const JOINT = [['thigh_l', 'shin_l', 'foot_l'], ['thigh_r', 'shin_r', 'foot_r'], ['uparm_l', 'fore_l', 'hand_l'], ['uparm_r', 'fore_r', 'hand_r']];

// 두 자세의 차이를 부드럽게 없애 가는 이음매(관성 이어 붙이기)
class Seam {
  constructor(n) { this.n = n; this.ax = new Float32Array(n * 3); this.x = new Float32Array(n * 6); this.T = new Float32Array(n + 1); this.pd = V(); this.px = new Float32Array(6); this.t = 1e9; this.dur = 0; this.on = false; }
  static fit(x0, v0, T, o, i) { // 5차식: 처음 어긋남·빠르기에서 0으로
    if (x0 < 1e-5) { o.fill(0, i, i + 6); return 0; }
    let t = T; if (v0 < 0) t = Math.min(T, (-5 * x0) / v0); else v0 = Math.min(v0, (2.0 * x0) / T);
    const a0 = Math.max(0, (-8 * v0 * t - 20 * x0) / (t * t)), t2 = t * t, t3 = t2 * t;
    o[i] = x0; o[i + 1] = v0; o[i + 2] = a0 / 2; o[i + 3] = -(3 * a0 * t2 + 12 * v0 * t + 20 * x0) / (2 * t3); o[i + 4] = (3 * a0 * t2 + 16 * v0 * t + 30 * x0) / (2 * t3 * t); o[i + 5] = -(a0 * t2 + 6 * v0 * t + 12 * x0) / (2 * t3 * t2);
    return t;
  }
  // last, prev: 마지막 두 프레임(지금 뿌리 기준), dt: 그 사이 시간
  // cap: 관절마다 넘지 않을 빠르기(rad/s). 크게 달라지는 관절은 이음매를 조금 더 길게 잡아서, 뛰던 몸이 한순간에 꺾이지 않게 함
  start(last, prev, dt, target, T, cap = null) {
    const { n, ax, x } = this; this.t = 0; this.dur = T; this.on = true;
    for (let i = 0; i < n; i++) {
      const o = i * 4; q1.fromArray(target.q, o); q2.fromArray(last.q, o); q3.copy(q1).invert().premultiply(q2); // last = d * target
      if (q3.w < 0) q3.set(-q3.x, -q3.y, -q3.z, -q3.w);
      const s = Math.hypot(q3.x, q3.y, q3.z), a = 2 * Math.atan2(s, q3.w); let v = 0;
      if (s > 1e-6) { ax[i * 3] = q3.x / s; ax[i * 3 + 1] = q3.y / s; ax[i * 3 + 2] = q3.z / s; if (dt > 1e-4) { q2.fromArray(prev.q, o); q3.copy(q1).invert().premultiply(q2); if (q3.w < 0) q3.set(-q3.x, -q3.y, -q3.z, -q3.w); const pa = 2 * Math.atan2(q3.x * ax[i * 3] + q3.y * ax[i * 3 + 1] + q3.z * ax[i * 3 + 2], q3.w); v = clamp((a - pa) / dt, -40, 14); } }
      const Ti = cap ? Math.max(T, Math.min(0.36, (1.9 * a) / cap[i])) : T; if (Ti > this.dur) this.dur = Ti; this.T[i] = Seam.fit(a, v, Ti, x, i * 6);
    }
    t1.fromArray(last.p).sub(t2.fromArray(target.p)); const L = t1.length(); this.pd.copy(t1).multiplyScalar(L > 1e-6 ? 1 / L : 0);
    let v = 0; if (dt > 1e-4) v = clamp((L - t3.fromArray(prev.p).sub(t2).dot(this.pd)) / dt, -9, 9);
    this.T[n] = Seam.fit(L, v, T, this.px, 0);
  }
  apply(P, dt) {
    if (!this.on) return; this.t += dt; if (this.t >= this.dur) { this.on = false; return; }
    const { n, ax, x, t } = this, ev = (c, i, T) => (t >= T ? 0 : c[i] + t * (c[i + 1] + t * (c[i + 2] + t * (c[i + 3] + t * (c[i + 4] + t * c[i + 5])))));
    for (let i = 0; i < n; i++) { const a = ev(x, i * 6, this.T[i]); if (Math.abs(a) < 1e-5) continue; const h = a / 2, s = Math.sin(h); q1.set(ax[i * 3] * s, ax[i * 3 + 1] * s, ax[i * 3 + 2] * s, Math.cos(h)); q2.fromArray(P.q, i * 4); q1.multiply(q2).toArray(P.q, i * 4); }
    const a = ev(this.px, 0, this.T[n]); P.p[0] += this.pd.x * a; P.p[1] += this.pd.y * a; P.p[2] += this.pd.z * a;
  }
}

const MIR = { ShufR: 'ShufL' };
// 동작의 한 순간을 가져와 쓰는 바탕 자세: [동작, 초, 흔들리는 폭]. 'Hold_동작'이라고 부르면 그 동작의 첫 자세(투수가 던지기 전 손을 모은 자세). Set 공을 쥐고 던질 준비, Target 베이스에서 공 기다리기
const HOLD = { Set: ['Field', 0.86, 0.018], Target: ['Receive', 0.10, 0.05] };
const anc = (name, t) => { const A = MOVE[name].anc, f = clamp(t / 0.1, 0, A.length - 1), i = Math.min(A.length - 2, Math.floor(f)), k = f - i; return [A[i][0] + (A[i + 1][0] - A[i][0]) * k, A[i][1] + (A[i + 1][1] - A[i][1]) * k]; };
let rigger = null, UPPER = null, CAPS = null;

export class Actor {
  // o: { clips, outfit, team, name, num, face, left, scale, tone, sleeve }
  constructor(o) {
    this.o = o; this.clips = o.clips; this.left = !!o.left; this.role = o.role || o.outfit;
    this.decal = o.team ? drawDecal(o.team, { name: o.name || '', num: o.num ?? '' }) : null;
    this.a = new Athlete({ ...o, decal: this.decal }); this.def = this.a.def; rigger ||= new Rigger(this.def);
    this.root = this.a.root; this.x = 0; this.y = 0; this.yaw = 0; this.vx = 0; this.vy = 0; this.h = 0;
    const n = this.def.n; this.T = new Pose(this.def); this.P = this.a.pose; this.last = new Pose(this.def); this.prev = new Pose(this.def); this.B = new Pose(this.def);
    this.feet = new Feet(); this.ct = 3; this.seam = new Seam(n); this.lastRoot = { x: 0, y: 0, yaw: 0 }; this.stride = { x: 0, y: 0, yaw: 0 }; this.hd = this.hu = 0; this.limb = Array.from({ length: 4 }, () => ({ on: false, p: V(), yaw: 0 })); this.ldt = 0; this.first = true; this.pend = 0;
    this.baseName = o.base || 'Idle'; this.bt = Math.random() * 3; this.act = null; this.phase = Math.random(); this.mode = 'base'; this.lean = V(); this.lv = V();
    this.lookP = null; this.lookW = 0; this.lookY = 0; this.lookX = 0; this.reach = null; this.blinkT = 1 + Math.random() * 4; this.face = { effort: 0, shout: 0, smile: 0 };
    this.rate = 1; this.visible = true; this.fingers = { l: null, r: null };
  }
  get I() { return this.def.ix; }
  // ── 자리 ──
  place(x, y, yaw = this.yaw) { this.x = x; this.y = y; this.yaw = yaw; this.vx = this.vy = 0; this.first = true; this.lean.set(0, 0, 0); return this; }
  facing(dx, dy) { return this.place(this.x, this.y, yawOf(dx, dy)); }
  // 매 프레임 바깥(시뮬레이터)에서 자리를 줌. face: 볼 방향(없으면 그대로)
  move(x, y, dt, face) {
    if (dt > 0) { const k = 1 - Math.exp(-dt * 16); this.vx += ((x - this.x) / dt - this.vx) * k; this.vy += ((y - this.y) / dt - this.vy) * k; }
    this.x = x; this.y = y; if (face !== undefined && face !== null) this.turn(face, dt); return this;
  }
  // 시뮬레이터의 몸(sim/body.js)을 그대로 따라감: 자리·방향·동작
  follow(b, dt) {
    if (b.left !== this.left) this.setLeft(b.left);
    if (this.seen !== b.n || this.body !== b) { const A = b.act, fresh = this.body !== b; this.body = b; this.seen = b.n; if (A) this.play(A.name, { from: A.t, rate: A.rate, blend: A.blend, mirror: A.mirror, hold: true, root: false }); else if (this.act) this.stop(b.outBlend); this.hu = 0; this.hd = fresh ? 0 : clamp(this.h - b.h, -0.3, 0.3); if (fresh) this.first = true; }
    if (this.act && b.act) { this.act.t = b.act.t; this.act.led = true; } // 동작의 초는 몸(시뮬레이터)이 정함: 멈추거나 느려진 것도 그대로 따라감
    if (this.baseName !== b.base) this.base(b.base); this.x = b.x; this.y = b.y; this.yaw = b.yaw; this.h = b.h + this.hd; if (this.hd) { const j = this.hu + 13 * this.hd, e = Math.exp(-13 * dt); this.hd = e * (this.hd + j * dt); this.hu = e * (this.hu - 13 * j * dt); if (Math.abs(this.hd) < 1e-4) this.hd = 0; } // 마운드에서 동작이 바뀌며 뿌리가 낮은 곳으로 옮겨 가도 몸은 천천히 내려섬
    this.vx = b.vx; this.vy = b.vy; return this;
  }
  turn(yaw, dt, rate = 9) { const d = wrap(yaw - this.yaw); this.yaw = wrap(this.yaw + clamp(d, -rate * dt, rate * dt) * (Math.abs(d) < rate * dt ? 1 : 1)); return this; }
  dir() { return [Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  // 몸 기준 [왼쪽, 앞, 위] → 경기장 좌표
  at(p) { const s = this.a.scale, [fx, fy] = this.dir(), l = p[0] * s * (this.left ? -1 : 1), f = p[1] * s; return [this.x + fx * f - fy * l, this.y + fy * f + fx * l, p[2] * s + this.h]; }
  // ── 동작 ──
  // o: { from: 시작 시각, rate, ev, evAt: 사건까지 남은 시간(초)에 맞춤, blend, mirror, hold: 끝에서 멈춤, then: 끝난 뒤 이어질 동작 이름, base: 끝난 뒤 바탕 동작, onEnd }
  play(name, o = {}) {
    let mirror = !!o.mirror; if (MIR[name]) { name = MIR[name]; mirror = !mirror; }
    const c = this.clips[name]; if (!c) throw new Error('없는 동작: ' + name);
    let t = o.from || 0, rate = o.rate || 1;
    if (o.ev && o.evAt !== undefined) { const e = c.ev[o.ev]; if (o.evAt <= 0) t = e; else if (o.fit) rate = clamp((e - t) / o.evAt, o.min || 0.55, o.max || 1.9), t = Math.max(t, e - o.evAt * rate); else t = e - o.evAt * rate; }
    this.act = { name, c, t, rate, mirror, o, wait: t < 0 ? -t / rate : 0, done: false }; if (t < 0) this.act.t = 0;
    this.pend = o.blend ?? 0.22; this.mode = 'act'; if (this.act.wait > 0) this.pend = Math.max(this.pend, 0.12); return this.act;
  }
  base(name, blend = 0.35) { if (this.baseName === name) return this; this.baseName = name; this.bt = 0; if (!this.act && !(this.mode.startsWith('loco') && Math.hypot(this.vx, this.vy) > 0.35)) this.pend = Math.max(this.pend, blend); return this; }
  stop(blend = 0.3) { if (this.act) { this.act = null; this.pend = blend; } return this; }
  playing(name) { return this.act && (!name || this.act.name === name) ? this.act : null; }
  look(p, w = 1) { this.lookP = p; this.lookTo = p ? w : 0; return this; } // p: [x,y,h] 또는 Vector3를 돌려주는 함수
  // 글러브(또는 손)를 자리로: p [x,y,h], t0~t1(초) 동안 다가가고 hold 뒤 풀림
  glove(p, { lead = 0.2, hold = 0.06, out = 0.25, hand = 'l', spot = 'pocket', max = 0.55, w = 1 } = {}) { this.reach = p ? { p, t: -lead, lead, hold, out, hand, spot, max, w } : null; return this; }
  // ── 섞기 ──
  loco(dt, out) {
    if (!this.mode.startsWith('loco')) { this.sx = this.vx; this.sy = this.vy; } else { const k = 1 - Math.exp(-dt * 15); this.sx += (this.vx - this.sx) * k; this.sy += (this.vy - this.sy) * k; }                 // 길을 갈아타며 빠르기가 한 장 만에 뛰어도 자세는 부드럽게 따라감
    const v = Math.max(0.05, Math.hypot(this.sx, this.sy)) / this.a.scale, [fx, fy] = this.dir(), f = (this.sx * fx + this.sy * fy) / this.a.scale, l = ((-fy * this.sx + fx * this.sy) * (this.left ? -1 : 1)) / this.a.scale;
    const C = this.clips; let list, rate, mirror = false;
    if (Math.abs(l) > 0.75 * v && v < 4.2) { list = [[C.ShufL, 1]]; rate = clamp(v / C.ShufL.speed, 0.45, 1.35) / C.ShufL.dur; mirror = l < 0; }
    else if (f < -0.25 * v) { const w = ss(v, 1.5, 2.4); list = [[C.Walk, 1 - w], [C.Jog, w]]; rate = -(v / (C.Walk.speed * C.Walk.dur * (1 - w) + C.Jog.speed * C.Jog.dur * w)); rate = Math.max(rate, -1.9); }
    else { const a = ss(v, 1.5, 2.5), b = ss(v, 4.4, 6.6); list = [[C.Walk, 1 - a], [C.Jog, a * (1 - b)], [C.Sprint, a * b]]; let L = 0; for (const [c, w] of list) L += w * c.speed * c.dur; rate = v / L; }
    // 두 발이 땅에 닿아 있는 구간(왼발은 0부터 dl까지, 오른발은 rs부터 dr만큼)
    let dl = 0, dr = 0, rs = 0; const m1 = (x) => ((x % 1) + 1) % 1; for (const [c, w] of list) { const F = STEP[c.name], W = w; dl += W * m1(F.l[1] - F.l[0]); dr += W * m1(F.r[1] - F.r[0]); rs += W * m1(F.r[0] - F.l[0]); }
    // 뛰기 시작할 때: 뒤에 있는 발로 땅을 밀며 나가도록 걸음의 처음을 맞춤
    if (!this.mode.startsWith('loco') && v > 0.05) { const s = this.a.solver, d = (c) => { const q = s.pos(this.I['ball_' + c], t1); return (q.x * l - q.y * f) / v; }, L0 = d('l') < d('r'); this.phase = (mirror ? !L0 : L0) ? dl * 0.4 : rs + dr * 0.4; }
    // 베이스를 밟을 때가 다가오면 보폭을 조금씩 늘이거나 줄여서 발 하나가 꼭 그 자리에 떨어지게 함
    const M = this.body?.mark, go = M && rate > 0 && M.d > 0.02 && M.d < 11 ? (M.d / this.a.scale) * (rate / v) : 0;
    if (go > 0) {
      const r = this.mc > 0 && this.mk === M.k ? this.mc / go : 0; if (r < 0.74 || r > 1.35) { this.mk = M.k; let best = 9; for (let i = 0; i < 6; i++) for (const p of [i - this.phase, i + rs - this.phase]) { if (p < 0.02) continue; const e = Math.abs(Math.log(p / go)); if (e < best) { best = e; this.mc = p; } } }
      rate *= clamp(this.mc / go, 0.76, 1.32); this.mc -= rate * dt;
    } else this.mc = 0;
    this.phase = (((this.phase + rate * dt) % 1) + 1) % 1; const cl = this.phase < dl, cr = m1(this.phase - rs) < dr; this.ct = mirror ? (cl ? 2 : 0) | (cr ? 1 : 0) : (cl ? 1 : 0) | (cr ? 2 : 0); let acc = 0, first = true;
    for (const [c, w] of list) { if (w < 0.01) continue; const s = m1(this.phase + STEP[c.name].l[0]) * c.dur; if (first) { c.sample(s, out); acc = w; first = false; } else { c.sample(s, this.B); acc += w; out.blend(this.B, w / acc); } }
    if (mirror) this.flip(out);
    return Math.abs(l) > 0.75 * v && v < 4.2 ? (mirror ? 'R' : 'L') : f < -0.25 * v ? 'B' : 'F';
  }
  flip(P) { // 좌우 뒤집기(장갑 낀 손가락은 그대로)
    P.mirror(); return P;
  }
  source(dt, out) {
    const A = this.act;
    if (A) {
      if (A.wait > 0) A.wait -= dt; else if (!A.led) A.t += dt * A.rate;
      const c = A.c, end = c.dur;
      if (!c.loop && A.t >= end) {
        if (!A.done) { A.done = true; A.o.onEnd?.(this);
          if (this.act !== A) return this.source(0, out);
          if (!A.o.hold) {
            const m = c.move; if (m && A.o.root !== false) { const s = this.a.scale * 1, [fx, fy] = this.dir(), l = m[0] * s * (this.left ? -1 : 1) * (A.mirror ? -1 : 1), f = m[1] * s; this.x += fx * f - fy * l; this.y += fy * f + fx * l; this.moved = [fx * f - fy * l, fy * f + fx * l]; }
            this.act = null; if (A.o.base) { this.baseName = A.o.base; this.bt = 0; } this.pend = A.o.out ?? 0.32; if (A.o.then) this.play(A.o.then, A.o.thenO || {}); return this.source(0, out);
          } }
        A.t = end;
      }
      c.sample(A.t, out); if (A.mirror) this.flip(out); this.mode = 'act:' + A.name; const f = FEET[A.name], k = f ? +f[Math.min(f.length - 1, Math.max(0, Math.round(A.t * 30)))] : /^Slide/.test(A.name) ? 0 : 3; this.ct = A.mirror ? (k & 1) << 1 | k >> 1 : k; return;
    }
    const v = Math.hypot(this.vx, this.vy); let m = 'base';
    if (v > 0.35) { m = 'loco:' + this.loco(dt, out); const U = this.baseName === 'TrackFly' ? ['TrackFly', 0.3] : this.body?.up; if (U) this.upC = U; this.upW = (this.upW || 0) + ((U ? 1 : 0) - (this.upW || 0)) * (1 - Math.exp(-dt * 7)); if (this.upW > 0.01) { this.clips[this.upC[0]].sample(this.upC[1], this.B); out.blend(this.B, this.upW, (UPPER ||= Float32Array.from(this.def.names, (n) => (/^(root|pelvis|hip|thigh|shin|foot|ball|toe)/.test(n) ? 0 : 1)))); } } // 뜬공 밑에서 자리를 고칠 때: 걸으면서도 글러브를 들고 위를 봄
    else if (this.ct = 3, HOLD[this.baseName] ||= this.baseName.startsWith('Hold_') ? [this.baseName.slice(5), 0.03, 0.02] : null) { this.bt += dt; const [n, t0, w] = HOLD[this.baseName], t = t0 + Math.sin(this.bt * 1.9) * w, a = anc(n, t0); this.clips[n].sample(t, out); out.p[0] -= a[0]; out.p[1] += a[1]; m = 'base:' + this.baseName; }
    else { this.bt += dt; const c = this.clips[this.baseName]; c.sample(c.loop ? this.bt : Math.min(this.bt, c.dur), out); m = 'base:' + this.baseName; }
    if (this.mode !== m && !this.pend) this.pend = m.startsWith('loco') && this.mode.startsWith('loco') ? 0.24 : 0.28; this.mode = m;
  }
  // 지난 자세를 새 뿌리 기준으로 옮김
  rebase(P, r) {
    const s = this.a.scale, sg = this.left ? -1 : 1, d = (r.yaw - this.yaw) * sg; q1.setFromAxisAngle(UP, d); q2.fromArray(P.q, 0).premultiply(q1).toArray(P.q, 0);
    const dx = (r.x - this.x) / s, dy = (r.y - this.y) / s, [fx, fy] = this.dir(), l = (-fy * dx + fx * dy) * sg, f = fx * dx + fy * dy;
    t1.fromArray(P.p).applyQuaternion(q1); P.p[0] = t1.x + l; P.p[1] = t1.y - f; P.p[2] = t1.z;
  }
  update(dt, cam) {
    const { T, P } = this;
    this.source(dt, T);
    const lr = this.lastRoot, st = this.stride, r = this.ldt > 0 ? dt / this.ldt : 1;
    if (this.pend && !this.first) { const v = { x: lr.x + st.x * r, y: lr.y + st.y * r, yaw: lr.yaw + st.yaw * r }; this.rebase(this.last, v); this.rebase(this.prev, v); this.seam.start(this.last, this.prev, this.ldt, T, this.pend, /^(Swing|Bunt|Take|Pitch)/.test(this.act?.name || '') ? null : (CAPS ||= Float32Array.from(this.def.names, (n) => (/^(root|pelvis|spine|chest|neck|head)/.test(n) ? 6 : 13)))); }                 // 달리던 몸이 한 장 멈칫하지 않도록, 뿌리가 하던 대로 나아간 만큼은 어긋남으로 세지 않음
    else if (dt > 0) { st.x = clamp(this.x - lr.x, -12 * dt, 12 * dt); st.y = clamp(this.y - lr.y, -12 * dt, 12 * dt); st.yaw = clamp(wrap(this.yaw - lr.yaw), -16 * dt, 16 * dt); }
    const first = this.first; if (first) { this.seam.on = false; this.first = false; this.feet.reset(); for (const L of this.limb) L.on = false; } this.pend = 0;
    P.copy(T); this.seam.apply(P, dt);
    if (dt > 0 && !first) { this.prev.copy(this.last); this.ldt = dt; } this.last.copy(P); lr.x = this.x; lr.y = this.y; lr.yaw = this.yaw; if (first) { this.prev.copy(P); st.x = st.y = st.yaw = 0; }
    // 뿌리 놓기 + 가속 쪽으로 기울기
    this.root.position.set(this.x, this.h, -this.y); this.root.rotation.y = this.yaw;
    if (dt > 0) { const k = 1 - Math.exp(-dt * 7), on = this.act ? 0 : 1; t1.set((this.vx - this.lv.x) / dt, (this.vy - this.lv.y) / dt, 0).clampLength(0, 8).multiplyScalar(0.031 * on); this.lv.set(this.vx, this.vy, 0); this.lean.lerp(t1, k); }
    const [fx, fy] = this.dir(), lf = this.lean.x * fx + this.lean.y * fy, ll = -this.lean.x * fy + this.lean.y * fx, rig = this.a.rig;
    rig.quaternion.setFromAxisAngle(XA, -Math.PI / 2 + lf).premultiply(q1.setFromAxisAngle(V(0, 0, 1), -ll));
    const near = this.a.lod < 2 || Feet.all; this.lowW = this.lowW === undefined || first ? +near : this.lowW + (+near - this.lowW) * (1 - Math.exp(-dt * 5)); if (this.lowW > 0.01) P.p[2] -= 0.085 * this.lowW * ss(this.lean.length(), 0.05, 0.22); // 힘껏 나가거나 설 때는 몸을 낮춤
    this.a.solve(); if (near || this.feet.live) this.feet.apply(this, dt, !near); this.overlay(dt); this.calm(dt, near); this.a.commit();                 // 멀어지면 붙들던 발을 놓아 주고, 남은 어긋남이 다 풀린 다음에 셈을 멈춤
    if (cam && this.visible) this.detail(cam);
  }
  toBody(p, o = V()) { o.set(p[0], p[2], -p[1]); this.root.updateMatrixWorld(true); return this.a.rig.worldToLocal(o); }
  // 마운드처럼 기운 땅: 발마다 땅 높이에 맞춰 무릎을 굽히거나 폄
  slope() {
    const s = this.a.solver, P = this.P, I = this.I, sc = this.a.scale, w = V();
    for (const c of ['l', 'r']) { const A = I['foot_' + c], B_ = I['ball_' + c]; s.pos(B_, w); const f = this.at([w.x, -w.y, 0]), up = Math.max(0, w.z - 0.03), d = (groundH(f[0], f[1]) - this.h) / sc * (1 - ss(up, 0.05, 0.40)); if (Math.abs(d) < 0.001) continue;
      const rot = s.quat(A, QT()), br = s.quat(B_, QT()), t = s.pos(A, V()); t.z += d; const pole = s.bend(I['thigh_' + c], I['shin_' + c], A, V()); s.ik(P, I['thigh_' + c], I['thigh_tw_' + c], I['shin_' + c], A, t, pole, 1, rot); s.setGlobal(P, B_, br); s.fk(P, [B_]); }
  }
  // 무릎과 팔꿈치가 한 장 만에 홱 뒤집히지 않게 함. 엉덩이와 발목(어깨와 손목)을 이은 축 둘레의 원 위에서, 지난 장의 자리와 가장 가까운 곳에서 한 장에 갈 수 있는 만큼만 지금 자리로 다가감. 발과 손의 자리는 그대로
  calm(dt, near) {
    const s = this.a.solver, P = this.P, I = this.I, fast = /^(Pitch|Throw|Swing)/.test(this.act?.name || '');
    for (let i = 0; i < 4; i++) {
      const L = this.limb[i]; if (!near) { L.on = false; continue; } const [u, m, e] = JOINT[i], up = I[u], lo = I[m], en = I[e], a = s.pos(up, t1), ax = s.pos(en, c1).sub(a).normalize(), b = s.pos(lo, c2).sub(a), k = b.dot(ax); b.addScaledVector(ax, -k); const d = b.length(); b.divideScalar(d || 1);
      if (L.on && dt > 0 && d > 0.004) {
        const n = t2.copy(L.p).applyQuaternion(q1.setFromAxisAngle(UP, (L.yaw - this.yaw) * (this.left ? -1 : 1))), kp = n.dot(ax); n.addScaledVector(ax, -kp); const r = n.length();
        if (r > 0.004) {
          n.divideScalar(r); const g = Math.atan2(t3.crossVectors(n, b).dot(ax), n.dot(b)), D = Math.hypot(k - kp, d - r), go = (i > 1 ? (fast ? 9 : 4.4) : 3) * dt, max = Math.acos(clamp(1 - (2 * D * go + go * go) / (2 * d * r), -1, 1)), over = Math.abs(g) - max;
          if (over > 0.002) { // 넘친 만큼 되돌림
            q3.setFromAxisAngle(ax, -Math.sign(g) * over); const end = s.quat(en, QT()), lw = s.quat(lo, QT()).premultiply(q3); s.setGlobal(P, up, s.quat(up, QT()).premultiply(q3)); s.fk(P, [up, ...this.def.kids[up]]); s.setGlobal(P, lo, lw); s.fk(P, [lo, ...this.def.kids[lo]]);
            if (i > 1) s.setHandRot(P, lo, en, end); else { s.setGlobal(P, en, end); s.fk(P, [en, ...this.def.kids[en]]); } b.applyQuaternion(q3);
          }
        }
      }
      L.on = true; L.p.copy(b).multiplyScalar(d).addScaledVector(ax, k); L.yaw = this.yaw;
    }
  }
  overlay(dt) {
    const s = this.a.solver, P = this.P, I = this.I; if (Math.hypot(this.x - 12.71, this.y - 12.71) < 4.2) this.slope();
    // 멈춰 있는 동작(번트를 대고 기다리기, 공을 끝까지 보기, 던질 곳을 고르기)에도 숨과 잔 흔들림을 얹음
    const at = this.act?.t ?? -1; if (dt > 0) { this.still = (this.still || 0) + ((at >= 0 && at === this.wasT ? 1 : 0) - (this.still || 0)) * (1 - Math.exp(-dt * 5)); this.wasT = at; this.breath = (this.breath || 0) + dt; }
    if (this.still > 0.02 && this.a.lod < 2) { const w = this.still, b = Math.sin(this.breath * 2.1), c = Math.sin(this.breath * 1.27 + 0.8); s.turn(P, I.spine1, q1.setFromAxisAngle(XA, (0.022 * b + 0.016 * c) * w)); s.turn(P, I.chest, q1.setFromAxisAngle(XA, -0.038 * b * w)); s.turn(P, I.spine2, q1.setFromAxisAngle(UP, 0.024 * c * w)); }
    // 시선
    const lp = typeof this.lookP === 'function' ? this.lookP() : this.lookP; this.lookW += ((lp ? this.lookTo : 0) - this.lookW) * (1 - Math.exp(-dt * 8));
    if (this.lookW > 0.01 || this.eyeY) {
      let yaw = 0, pit = 0;
      if (lp) {
        const b = this.toBody(lp, t1), e = s.pos(I.eye_l, t2).add(s.pos(I.eye_r, t3)).multiplyScalar(0.5); b.sub(e).normalize();
        // 가슴 기준 각
        q1.fromArray(this.def.rest, I.chest * 4).invert(); q2.copy(s.quat(I.chest, q3)).multiply(q1); const ch = q2.clone(); b.applyQuaternion(ch.invert());
        yaw = clamp(Math.atan2(b.x, -b.y), -1.3, 1.3); pit = clamp(Math.atan2(-b.z, Math.hypot(b.x, b.y)), -1.0, 0.95);
      }
      const k = 1 - Math.exp(-dt * 11); this.lookY += (yaw - this.lookY) * k; this.lookX += (pit - this.lookX) * k;
      const rc = q2.copy(s.quat(I.chest, q3)).multiply(q1.fromArray(this.def.rest, I.chest * 4).invert()).clone(), hd = QT().setFromAxisAngle(UP, this.lookY).multiply(QT().setFromAxisAngle(XA, this.lookX)), w = this.lookW;
      const nk = rc.clone().multiply(QT().slerp(hd, 0.42)).multiply(q1.fromArray(this.def.rest, I.neck * 4)), hq = rc.clone().multiply(hd).multiply(q1.fromArray(this.def.rest, I.head * 4));
      const cn = s.quat(I.neck, QT()).slerp(nk, w), chd = s.quat(I.head, QT()).slerp(hq, w);
      s.setGlobal(P, I.neck, cn); s.fk(P, [I.neck, ...this.def.kids[I.neck]]); s.setGlobal(P, I.head, chd); s.fk(P, [I.head, ...this.def.kids[I.head]]);
      // 눈동자: 고개가 덜 돌아간 만큼 눈이 먼저 감
      const ey = clamp((yaw - this.lookY) * 0.9, -0.5, 0.5) * w, ep = clamp((pit - this.lookX) * 0.9, -0.3, 0.3) * w; this.eyeY = Math.abs(ey) + Math.abs(ep) > 0.002;
      for (const e of ['eye_l', 'eye_r']) { q1.fromArray(this.def.rest, I.head * 4).invert(); const g = s.quat(I.head, QT()).multiply(q1).multiply(QT().setFromAxisAngle(UP, ey)).multiply(QT().setFromAxisAngle(XA, ep)).multiply(q2.fromArray(this.def.rest, I[e] * 4)); s.setGlobal(P, I[e], g); s.fk(P, [I[e]]); }
    }
    // 1인칭: 서 있을 때는 글러브와 손이 화면 아래에 살짝 보이게 들어 주고, 달릴 때는 실제로 팔을 흔드는 동작을 조금만 올려 화면에 스치게 함
    if (this.fp) {
      const F = this.fp, on = !this.act && !this.reach && F.on ? 1 : 0; F.w += (on - F.w) * (1 - Math.exp(-dt * 7)); const kr = 1 - Math.exp(-dt * 6); F.run = (F.run || 0) + (ss(Math.hypot(this.vx, this.vy), 1.6, 3.6) - (F.run || 0)) * kr;
      if (F.w > 0.01) {
        const run = F.run, eye = s.pos(I.eye_l, V()).add(s.pos(I.eye_r, V())).multiplyScalar(0.5), g0 = wrap(F.yaw - this.yaw), g1 = F.hy === undefined ? g0 : wrap(F.hy - this.yaw), to = clamp(Math.abs(g0) > 2.4 ? Math.sign(g1 || 1) * 0.9 : g0, -0.9, 0.9), g = g1 + clamp(to - g1, -8 * dt, 8 * dt); F.hy = this.yaw + g; q1.setFromAxisAngle(UP, g * (this.left ? -1 : 1)); this.bob = (this.bob || 0) + dt * 2; const b1 = Math.sin(this.bob) * 0.004, b2 = Math.cos(this.bob * 0.5) * 0.004;
        for (const [c, p, f, n] of F.hands || HANDS_FP) {
          const m = c === 'l' ? 1 : -1, H = I['hand_' + c], h0 = s.pos(H, V()), r0 = s.quat(H, QT()), up = ss(h0.z, eye.z - 0.86, eye.z - 0.50), pos = V(p[0], -p[1] - b1 * m, p[2] + b2).applyQuaternion(q1).add(eye).lerp(V(h0.x * (1 + 0.25 * up), h0.y - 0.17 * up, h0.z + 0.15 * up), run);
          const rot = Rigger.hand(V(f[0], -f[1], f[2]).applyQuaternion(q1), V(n[0], -n[1], n[2]).applyQuaternion(q1)).slerp(r0, run), pole = V(m * 0.8, 0.35, -0.75).applyQuaternion(q1).normalize().lerp(s.pos(I['fore_' + c], V()).sub(s.pos(I['uparm_' + c], V())).normalize(), run);
          s.ik(P, I['uparm_' + c], I['uparm_tw_' + c], I['fore_' + c], H, h0.clone().lerp(pos, F.w), pole, F.w, r0.clone().slerp(rot, F.w));
        }
      }
    }
    // 글러브·손 뻗기
    const R = this.reach;
    if (R) {
      R.t += dt; const w = R.w * (R.t < 0 ? ss(R.t, -R.lead, -0.02) : R.t < R.hold ? 1 : 1 - ss(R.t, R.hold, R.hold + R.out));
      if (R.t > R.hold + R.out) this.reach = null;
      else if (w > 0.004) {
        const c = R.hand, H = I['hand_' + c], p = this.toBody(typeof R.p === 'function' ? R.p() : R.p, V()), sp = SPOT[R.spot], off = V(sp[0] * (c === 'r' ? -1 : 1), sp[1], sp[2]).applyQuaternion(s.quat(H, QT())), cur = s.pos(H, V()).add(off), d = p.sub(cur);
        if (d.length() > R.max) d.setLength(R.max); const tgt = s.pos(H, V()).addScaledVector(d, w), pole = s.pos(I['fore_' + c], V()).sub(s.pos(I['uparm_' + c], V())), rot = s.quat(H, QT());
        // 멀면 몸통도 조금 따라감
        const far = d.length() * w; if (far > 0.06) { const sh = s.pos(I['uparm_' + c], V()), a = V().subVectors(s.pos(H, V()), sh), b = V().subVectors(tgt, sh), ax = V().crossVectors(a, b); if (ax.lengthSq() > 1e-6) { const g = QT().setFromAxisAngle(ax.normalize(), Math.min(0.30, (far - 0.06) * 0.6)); s.turn(P, I.spine2, g); } }
        s.ik(P, I['uparm_' + c], I['uparm_tw_' + c], I['fore_' + c], H, tgt, pole, 1, rot);
      }
    }
    // 눈 깜빡임·표정
    this.blinkT -= dt; const b = this.blinkT < 0 ? Math.sin(clamp(-this.blinkT / 0.14, 0, 1) * Math.PI) : 0; if (this.blinkT < -0.14) this.blinkT = 1.6 + Math.random() * 3.6; this.a.morph('blink', b); for (const k in this.face) this.a.morph(k, this.face[k]);
  }
  // 화면에 보이는 키(점 수)로 몸의 세밀함을 고름. 경계에서 오락가락하지 않게 여유를 둠
  detail(cam) { if (this.lodBias) return this.a.setLOD(0); const V_ = Actor.view, d = Math.hypot(cam.position.x - this.x, cam.position.y - 1.2, cam.position.z + this.y), h = (V_.h * 1.85) / (2 * Math.max(0.3, d) * Math.tan((cam.fov * Math.PI) / 360)) / V_.k, l = this.a.lod, e = (x, up) => (l < up ? x * 0.88 : x * 1.1); this.a.setLOD(h > e(560, 1) ? 0 : h > e(92, 2) ? 1 : 2); }
  static view = { h: 720, k: 1 };
  // 손·글러브의 경기장 좌표
  spot(bone, name = 'wrist') { const o = SPOT[name] || name, r = this.a.bonePoint(bone, bone.endsWith('_r') ? -o[0] : o[0], o[1], o[2], V()); return [r.x, -r.z, r.y]; }
  pocket() { return this.spot('hand_l', 'pocket'); }
  handBall() { return this.spot('hand_r', [0, 0.112, 0.042]); }
  setLeft(l) { if (l === this.left) return; this.left = l; this.a.setLeft(l); this.first = true; }
  show(v) { this.visible = v; this.root.visible = v; return this; }
  // 옷 갈아입기: 같은 몸에 다른 팀·이름·번호·피부·키를 입힘(선수 모델을 새로 만들지 않아 메모리를 아낌)
  dress(o) { Object.assign(this.o, o); this.decal = drawDecal(this.o.team, { name: this.o.name || '', num: this.o.num ?? '' }, this.decal); this.a.dress({ ...this.o, decal: this.decal }); return this; }
  dispose() { this.a.dispose(); this.decal?.dispose(); }
}
export { MOVE, GRIP, wrap };
