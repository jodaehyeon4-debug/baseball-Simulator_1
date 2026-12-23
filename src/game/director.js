// 중계 감독: 다시 보기에서 어느 카메라로, 얼마나 느리게 보여 줄지 정한다. 접전은 공과 발이 닿는 순간에 멈춘다.
import * as THREE from 'three';
import { BAG, uv, B } from '../sim/base.js';
import { clamp } from '../sim/body.js';
import { perimeterRadius } from '../play/field.js';

const V = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
// 베이스마다 플레이가 잘 보이는 카메라 자리(경기장 안쪽 낮은 곳)
const BASE_CAM = { 1: [[23.4, -8.6, 1.75], 27], 2: [[20.0, 17.6, 1.7], 24], 3: [[-8.6, 23.4, 1.75], 27], 4: [[7.2, -3.4, 1.4], 27] };

export class Director {
  constructor(stage) { this.S = stage; this.p = new THREE.Vector3(); this.l = new THREE.Vector3(); this.q = new THREE.Vector3(); this.f = 40; this.cut = true; this.orbs = new Map(); this.orb = null; this.ow = 0; this.now = { y: 0, p: 0, z: 1 }; this.v = new THREE.Vector3(); this.c = new THREE.Vector3(); this.b = null; }
  // 이야기가 되는 순간들로 컷을 짬
  plan(tape, play, sit, res, short) {
    const L = play.log, at = (k, f) => L.find((e) => e.k === k && (!f || f(e)))?.t, end = tape.t1, C = [], hit = at('hit'), rel = at('release'), t0 = Math.max(tape.t0, hit !== undefined ? hit - 0.7 : rel !== undefined ? rel - 0.4 : (at('pickoff') ?? tape.t0) - 0.3), out = hit !== undefined && play.primary > 6, wide = out ? 'high' : 'home';
    if (sit?.shots) return sit.shots(play, { hit, rel, end, t0 }); const L2 = this.races(play, res); let t = t0; const add = (o) => { if (o.hold || o.t1 - o.t0 > 0.03) C.push(o); };
    L2.forEach((r, i) => { // 접전마다: 멀리서 → 베이스 앞에서 느리게 → 닿는 순간 멈춤 → 마저 느리게
      const key = Math.min(r.ballT, r.footT), late = Math.min(end, Math.max(r.ballT, r.footT)), S = { cam: 'base', base: r.base, race: r }, lead = Math.max(t, key - (i ? 0.75 : short ? 0.8 : 1.15)); if (!short) add({ t0: t, t1: lead, v: 1, cam: i ? 'base' : wide, base: i ? L2[i - 1].base : 0 }); add({ ...S, t0: lead, t1: key - 0.22, v: 0.55 }); add({ ...S, t0: Math.max(lead, key - 0.22), t1: key, v: 0.16 }); add({ ...S, t0: key, t1: key, hold: i < L2.length - 1 ? 1.15 : 1.7, freeze: true });
      const next = L2[i + 1], b = Math.min(late + 0.2, key + 0.9); if (next) t = key; else { add({ ...S, t0: key, t1: Math.min(end, b), v: 0.25 }); if (!short) add({ ...S, t0: Math.min(end, b), t1: Math.min(end, b + 1.3), v: 0.85 }); } });
    if (C.length) return C; const c = at('catch', (e) => e.air) ?? null, ct = play.contactT || rel;
    if (c && hit !== undefined) { const k = Math.max(t0 + 0.3, c - 0.9), m = Math.min(end, c + 0.5); add({ t0, t1: k, v: 1.15, cam: wide }); add({ t0: k, t1: m, v: 0.45, cam: 'track', tag: String(L.find((e) => e.k === 'catch' && e.air).by) }); add({ t0: m, t1: Math.min(end, m + 2.1), v: 1, cam: 'home' }); }
    else if (hit === undefined && rel !== undefined) { const m = Math.min(end, ct + 0.7); add({ t0, t1: m, v: 0.42, cam: 'plate' }); add({ t0: m, t1: end, v: 1, cam: play.noBat ? 'home' : 'plate' }); } else add({ t0, t1: end, v: 1, cam: wide }); return C;
  }
  // 보여 줄 접전: 아웃이 여럿이면 차례대로 둘까지, 아니면 가장 아슬아슬한 것 하나
  races(play, res) { const R_ = play.races.filter((x) => x.ballT && x.footT && Math.abs(x.ballT - x.footT) < 2.2), O = R_.filter((x) => x.out).sort((a, b) => a.ballT - b.ballT); if (O.length > 1) return O.slice(-2); if (O.length === 1 && !res?.race) return O; const r = this.pickRace(play, res); return r ? [r] : []; }
  pickRace(play, res) { const R_ = play.races.filter((x) => x.ballT && x.footT && Math.abs(x.ballT - x.footT) < 2.2); if (!R_.length) return null; if (res?.race) { const r = R_.find((x) => x.who === res.race.who && x.base === res.race.base); if (r) return r; } return R_.sort((a, b) => (Math.abs(a.ballT - a.footT) - (a.out ? 0.25 : 0)) - (Math.abs(b.ballT - b.footT) - (b.out ? 0.25 : 0)))[0]; }
  start(tape, play, sit, res, short) { this.tape = tape; this.play = play; this.C = this.plan(tape, play, sit, res, short); this.loop = false; this.orbs.clear(); this.orb = null; this.ow = 0; this.restart(); }
  restart() { this.i = 0; this.t = this.C[0]?.t0 ?? this.tape.t0; this.u = 0; this.done = !this.C.length; this.jump = true; this.cut = true; this.dt = 0; }
  // 한 걸음. 화면이 건너뛰면 true
  step(dt) {
    if (this.done) { if (this.loop) this.restart(); else return false; } const j = this.jump; this.jump = false; const c = this.C[this.i]; this.dt = 0;
    if (c.hold) { this.u += dt; if (this.u >= c.hold) this.next(); return j; } const d = dt * c.v; this.dt = d; this.t += d; if (this.t >= c.t1) { this.t = c.t1; this.next(); } return j;
  }
  next() { const a = this.C[this.i]; this.i++; this.u = 0; const n = this.C[this.i]; if (!n) { this.done = true; this.i = this.C.length - 1; return; } if (n.cam !== a.cam || n.base !== a.base) this.cut = true; if (Math.abs(n.t0 - this.t) > 0.05) this.jump = true; this.t = n.t0; }
  get shot() { return this.C?.[this.i]; }
  get race() { return this.shot?.race || null; }
  set(cam, p, l, f, dt, k = 6) { // p, l: 경기장 좌표
    const P = V(p), L = V(l); if (this.cut) { this.p.copy(P); this.l.copy(L); this.f = f; this.cut = false; this.hop = true; } else { const e = 1 - Math.exp(-dt * k); this.p.lerp(P, e); this.l.lerp(L, e); this.f += (f - this.f) * e; } cam.position.copy(this.p); cam.lookAt(this.l); if (Math.abs(cam.fov - this.f) > 0.01) { cam.fov = this.f; } if (this.orb || this.ow > 0.001) this.around(cam, dt); cam.updateProjectionMatrix();
  }
  // 다시 보기를 손으로 돌려 봄: dx·dy는 끈 각도, dz는 가까이(−)·멀리(+). 카메라 자리마다 따로 기억해서, 되풀이될 때도 고른 각도로 보임
  turn(dx, dy, dz) {
    const c = this.shot; if (!c || !(dx || dy || dz)) return; const k = c.cam + (c.base || '') + (c.tag || ''); let o = this.orbs.get(k); if (!o) { o = { y: 0, p: 0, z: 1 }; this.orbs.set(k, o); } o.y += dx * 1.5; o.p = clamp(o.p - dy * 1.3, -1.4, 1.4); o.z = clamp(o.z * Math.exp(dz), 0.16, 2.4); this.orb = o;
  }
  around(cam, dt) {
    const c = this.shot, o = c && this.orbs.get(c.cam + (c.base || '') + (c.tag || '')) || null, n = this.now, e = 1 - Math.exp(-dt * 13); this.orb = o; if (o && this.ow < 0.001) { Object.assign(n, { y: 0, p: 0, z: 1 }); this.c.copy(this.l); } { const b = this.b, T = b && (c?.cam === 'home' || c?.cam === 'high') ? V([b[0], b[1], Math.min(b[2], 1.0)]) : this.l; if (this.hop) { this.c.copy(T); this.hop = false; } else this.c.lerp(T, 1 - Math.exp(-dt * 5)); }          // 넓게 보던 화면은 공이 있는 곳을 가운데에 두고 돎
    this.ow += ((o ? 1 : 0) - this.ow) * (1 - Math.exp(-dt * 9)); if (o) for (const k of ['y', 'p', 'z']) n[k] += (o[k] - n[k]) * e;
    const v = this.v.copy(this.p).sub(this.l), D = v.length() || 1, d0 = Math.min(D, 20), d = clamp(d0 * n.z, 1.7, 46), yaw = Math.atan2(v.x, v.z) + n.y, low = Math.asin(clamp((0.32 - this.c.y) / d, -1, 1)), pit = clamp(Math.asin(clamp(v.y / D, -1, 1)) + n.p, low, 1.38), f = (Math.atan(Math.tan(this.f / 114.6) * (D / d0)) * 114.6);          // 멀리서 당겨 찍던 화면은 20m 앞까지 다가와 같은 크기로 보이게 한 다음 돌림
    if (o) o.p = clamp(o.p, low - Math.asin(clamp(v.y / D, -1, 1)), 1.38 - Math.asin(clamp(v.y / D, -1, 1))); v.set(Math.cos(pit) * Math.sin(yaw), Math.sin(pit), Math.cos(pit) * Math.cos(yaw)).multiplyScalar(d).add(this.c); const r = Math.hypot(v.x, v.z), m = perimeterRadius(v.x, -v.z) - 0.7; if (r > m && m > 4) { v.x *= m / r; v.z *= m / r; }
    cam.position.lerp(v, this.ow); cam.lookAt(this.v.lerpVectors(this.l, this.c, this.ow)); cam.fov += (clamp(f, 14, 62) - cam.fov) * this.ow;
  }
  camera(dt, ball) {
    const c = this.shot, cam = this.S.cam; if (!c) return; const b = (this.b = ball || [B / 2, B / 2, 1]);
    if (c.cam === 'base') { const [p, f] = BASE_CAM[c.base] || BASE_CAM[1], g = BAG[c.base]; this.set(cam, p, [g[0], g[1], 0.85], f, dt, 3); }
    else if (c.cam === 'run') { // 도루: 뛰는 주자를 안쪽에서 나란히 따라가다가 베이스에 멈춤. 좁은 화면에서는 주자가 가운데에 더 가깝게 옴
      const g = BAG[c.base], h = BAG[c.base - 1], r = c.run, d = [(g[0] - h[0]) / B, (g[1] - h[1]) / B], k = clamp((g[0] - r.x) * d[0] + (g[1] - r.y) * d[1], 0, Math.min(2.2, cam.aspect * 1.5)); this.set(cam, [g[0] - d[1] * 10.5 - d[0] * 3.6, g[1] + d[0] * 10.5 - d[1] * 3.6, 1.9], [r.x + d[0] * k, r.y + d[1] * k, 0.9], 27, dt, 12);
    } else if (c.cam === 'high') { const d = clamp(Math.hypot(b[0], b[1]) / 90, 0, 1); this.set(cam, [...uv(-19, 0), 13], [b[0] * 0.92 + 1, b[1] * 0.92 + 1, Math.max(0.5, b[2] * 0.55)], 46 - d * 24, dt, 5); }
    else if (c.cam === 'cf') this.set(cam, [...uv(112, -10.5), 9.0], [...uv(9.2, -0.1), 0.72], 4.3, dt, 5);                    // 중계 화면: 외야 가운데에서 투수의 등과 타자를 함께 봄
    else if (c.cam === 'plate') this.set(cam, [...uv(5.4, 2.6), 1.25], [...uv(0, 0), 0.95], 36, dt, 4);
    else if (c.cam === 'track') { const a = this.S.cast.of(c.tag); const x = a ? a.x : b[0], y = a ? a.y : b[1], d = Math.hypot(x, y) || 1, s = [y / d, -x / d]; this.set(cam, [x - (x / d) * 9 + s[0] * 5, y - (y / d) * 9 + s[1] * 5, 2.0], [x, y, 1.35], 32, dt, 5); }
    else if (c.cam === 'free' && c.p) this.set(cam, c.p, c.l === 'ball' ? b : c.l, c.f || 36, dt, 5);
    else this.set(cam, [...uv(-15.5, 1.5), 7.4], [clamp(b[0], 0, 34) * 0.62 + 6.5, clamp(b[1], 0, 34) * 0.62 + 6.5, 0.6], 47, dt, 3);
  }
  // 경기 중 보기만 할 때. shot: 보여 줄 곳을 정해 둔 카메라
  live(dt, play, ball, shot = null) { this.C = [shot || { cam: play.batted && play.primary > 6 ? 'high' : 'home' }]; this.i = 0; this.camera(dt, ball); }
}
