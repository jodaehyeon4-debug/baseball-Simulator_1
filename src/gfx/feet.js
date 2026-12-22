// 발 붙이기: 땅을 딛는 발은 디딘 자리에 붙들고 다리를 맞춰 굽힌다. 몸이 너무 멀어지면 발을 살짝 들어 새 자리로 옮긴다.
// 어느 발이 딛고 있는지(ct: 1 왼발, 2 오른발, 3 둘 다)는 동작마다 미리 뽑은 표(footinfo.js)와 걸음 순환에서 온다.
import * as THREE from 'three';
import { BAG } from '../sim/base.js';

const V = () => new THREE.Vector3(), A = V(), T = V(), L = V(), K = V(), E = V(), R = new THREE.Quaternion(), RB = new THREE.Quaternion();
const BALL = 0.012;                                                              // 발볼 관절의 가장 낮은 높이(이보다 내려가면 땅속)
// 베이스 위에 놓이는 발: 앞꿈치·뒤꿈치가 베이스 안으로 들어오면 그 윗면까지 올려 줌(가장자리에서는 부드럽게)
const TOP = 0.078, HALF = 0.2286, C = V(), D = V(), N = V(), W = V(), H = V(), QH = new THREE.Quaternion(), QT = new THREE.Quaternion();
const nearBag = (x, y) => { for (const k of [1, 2, 3]) if (Math.abs(x - BAG[k][0]) < 0.62 && Math.abs(y - BAG[k][1]) < 0.62) return BAG[k]; return null; };
const over = (b, x, y, m) => { const e = HALF - Math.max(Math.abs(x - b[0]), Math.abs(y - b[1])), t = Math.max(0, Math.min(1, (e + m) / 0.05)); return TOP * t * t * (3 - 2 * t); };
const fresh = () => ({ on: false, x: 0, z: 0, ox: 0, oz: 0, ux: 0, uz: 0, ax: NaN, az: 0, step: 0, dur: 1, amp: 0, low: 0, tug: false, free: 0, fold: -1, lx: NaN, lz: 0, vx: 0, vz: 0, lift: 0, up: [0, 0, 0] }), cap = (v) => Math.max(-9, Math.min(9, v));

export class Feet {
  static all = false;                                                                // 멀리 있는 선수까지 모두(검사할 때만)
  constructor() { this.l = fresh(); this.r = fresh(); }
  reset() { this.l = fresh(); this.r = fresh(); }
  // T(발목이 갈 자리)와 R·RB(발과 앞꿈치의 방향)를 베이스 높이에 맞게 고침. E: 지금 발목, L: 지금 발볼
  onBag(a, S, b, x, y, z, dt) {
    const rig = a.a.rig, sc = a.a.scale, w = y - a.h; C.copy(L).sub(E); D.set(C.x, C.y, 0); const l = D.length() || 1e-4; D.divideScalar(l);                            // D: 발이 향하는 쪽(몸 기준)
    // 발끝, 발볼, 뒤꿈치 밑의 높이. 발이 가는 쪽을 0.1초 앞까지 미리 보고 서서히 들어서, 베이스에 닿기 전에 이미 올라와 있음
    W.copy(D).transformDirection(rig.matrixWorld); const u = Math.hypot(W.x, W.z) || 1, ux = W.x / u, uz = W.z / u, q = [0, 0, 0], bk = l * sc + 0.05;
    if (b) for (let i = 0; i < 4; i++) { const X = x + S.vx * i * 0.033, Z = z + S.vz * i * 0.033; q[0] = Math.max(q[0], over(b, X + ux * 0.075, -(Z + uz * 0.075), 0.02)); q[1] = Math.max(q[1], over(b, X, -Z, 0.03)); q[2] = Math.max(q[2], over(b, X - ux * bk, -(Z - uz * bk), 0.02)); }
    const g = 1 - Math.exp(-dt * 26); for (let i = 0; i < 3; i++) S.up[i] += (q[i] - S.up[i]) * g; const [toe, ball, heel] = S.up;
    const f = Math.min(1, a.lowW * 1.05), up = f * Math.max(0, ball - Math.max(0, w - 0.012 * sc)), ah = w - C.z * sc - 0.078 * sc, hu = Math.max(up, f * (heel - Math.max(0, ah))), tu = f * Math.max(0, toe - Math.max(0, w - 0.012 * sc)) - up;   // 발볼, 발목, 발끝이 올라가야 하는 높이
    if (hu + tu + up < 0.001) return; N.set(-D.y, D.x, 0);                                                                                                         // 발의 왼쪽을 향하는 축
    T.z += hu / sc; const al = Math.atan2(hu - up, l * sc), at = Math.atan2(Math.max(0, tu), 0.075);
    if (Math.abs(al) > 0.002) { QH.setFromAxisAngle(N, al); R.premultiply(QH); RB.premultiply(QH); N.set(C.x, C.y, C.z).applyQuaternion(QH); T.x -= N.x - C.x; T.y -= N.y - C.y; T.z = T.z - hu / sc + up / sc - (N.z - C.z); N.set(-D.y, D.x, 0); }
    if (at > 0.01) { QT.setFromAxisAngle(N, -Math.min(at, 0.75)); RB.premultiply(QT); }
  }
  // 붙들고 있거나 아직 풀리지 않은 어긋남이 있나
  get live() { return [this.l, this.r].some((S) => S.on || Math.abs(S.ox) + Math.abs(S.oz) > 0.004); }
  // 다리가 다 펴질 만큼 몸이 멀어지면 발을 다리 길이만큼만 당겨 옴(뒤꿈치부터 들림). 딛고 있던 발이 3.5cm 넘게 들리면 놓아 줌(tug).
  // 막 놓은 발(free)은 무릎이 굽는 빠르기를 묶어서, 다 펴져 있던 다리가 한 장 만에 접히지 않게 함
  within(s, I, c, S, a, sc, dt) {
    s.pos(I['thigh_' + c], H); const full = H.distanceTo(s.pos(I['shin_' + c], N)) + N.distanceTo(E), dx = T.x - H.x, dy = T.y - H.y, r = Math.hypot(dx, dy), v = H.z - T.z, l = Math.hypot(r, v), m = full * 0.985; let k = 0, up = 0;
    if (l > m) { k = m / l - 1; up = (l - m) * v / l; if (S.on && l - m > 0.035) S.tug = true; }
    else if (S.free > 0 && S.fold >= 0) { const lo = full * Math.cos(Math.min(3, S.fold + 17 * dt) / 2); if (l < lo && lo > v && r > 0.05) k = Math.min(Math.sqrt(lo * lo - v * v) / r, 1 + 0.12 / r) - 1; }
    if (k) { const lx = dx * k * sc * (a.left ? -1 : 1), ly = dy * k * sc, cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), wx = lx * cy - ly * sy, wz = -(lx * sy + ly * cy); T.z += up; T.x += dx * k; T.y += dy * k; S.ox += wx; S.oz += wz; S.x += wx; S.z += wz; }
    S.fold = 2 * Math.acos(Math.min(1, H.distanceTo(T) / full));
  }
  apply(a, dt, loose = false) {
    const s = a.a.solver, P = a.P, I = a.I, rig = a.a.rig, sc = a.a.scale, still = a.mode.startsWith('base'), far = still ? 0.16 : 0.36, act = !!a.act, sweep = !act || a.seam.on; rig.updateWorldMatrix(true, false);
    for (const [c, bit] of [['l', 1], ['r', 2]]) {
      const S = this[c], F = I['foot_' + c], B = I['ball_' + c]; s.pos(B, L); A.copy(L); rig.localToWorld(A); let h = Math.max(L.z, BALL) * sc; const av = dt > 0 && S.ax === S.ax ? Math.hypot(A.x - S.ax, A.z - S.az) / dt : 0, down = !loose && (a.ct & bit) && h < (a.seam.on ? 0.17 : 0.08) && (S.on || !act || !a.seam.on || av < 3); if (S.step > 0) S.step -= dt; if (S.free > 0) S.free -= dt;
      if (S.on) { const e = Math.hypot(S.x - A.x, S.z - A.z); if (!down || e > far || S.tug) { S.on = S.tug = false; S.free = 0.22; const was = dt > 0 && S.ax === S.ax; S.ox = S.x - (was ? S.ax : A.x); S.oz = S.z - (was ? S.az : A.z); S.ux = was ? cap((S.ax - A.x) / dt) : 0; S.uz = was ? cap((S.az - A.z) / dt) : 0; if (down) { S.step = S.dur = 0.2; S.amp = Math.min(0.10, 0.025 + e * 0.2); } } }
      else if (down && !(S.step > 0)) { S.on = true; S.x = A.x + S.ox; S.z = A.z + S.oz; }
      let x = S.x, z = S.z, up = 0; if (S.on) { S.ox = x - A.x; S.oz = z - A.z; } else { const w = S.step > 0 ? 17 : 14, e = Math.exp(-w * dt), jx = S.ux + w * S.ox, jz = S.uz + w * S.oz; S.ox = e * (S.ox + jx * dt); S.oz = e * (S.oz + jz * dt); S.ux = e * (S.ux - w * jx * dt); S.uz = e * (S.uz - w * jz * dt); x = A.x + S.ox; z = A.z + S.oz; if (S.step > 0) up = Math.sin((Math.PI * S.step) / S.dur) * S.amp; }
      S.ax = A.x; S.az = A.z; if (dt > 0) { S.vx = S.lx === S.lx ? cap((x - S.lx) / dt) : 0; S.vz = S.lx === S.lx ? cap((z - S.lz) / dt) : 0; } S.lx = x; S.lz = z;
      const go = Math.max(0, Math.min(1, (Math.hypot(S.vx, S.vz) - 1.3) / 4)), hi = S.on || !sweep || loose ? 0 : 0.085 * go * go * (3 - 2 * go); S.lift += (hi - S.lift) * (1 - Math.exp(-dt * (hi > S.lift ? 30 : 18))); h += S.lift * sc * Math.max(0, 1 - Math.max(0, h - BALL) / 0.12);                 // 땅을 스치며 옮겨 가는 발은 빠를수록 들어서, 끌지 않고 내딛게 함
      S.low += ((S.on && h > 0.03 * sc ? 1 : 0) - S.low) * (1 - Math.exp(-dt * 16)); h += (0.024 * sc - h) * S.low * (h > 0.024 * sc ? 1 : 0); const y = A.y + (a.h + h + up - A.y) * Math.min(1, a.lowW * 1.02), bag = nearBag(x, -z) || (S.up[0] + S.up[1] + S.up[2] > 0.002 ? undefined : null); if (bag === null && !(S.free > 0) && Math.abs(x - A.x) + Math.abs(z - A.z) + Math.abs(y - A.y) < 0.003) { S.fold = -1; continue; }
      T.set(x, y, z); rig.worldToLocal(T); T.sub(L).add(s.pos(F, E)); this.within(s, I, c, S, a, sc, dt); s.quat(F, R); s.quat(B, RB); if (bag !== null) this.onBag(a, S, bag, x, y, z, dt); s.bend(I['thigh_' + c], I['shin_' + c], F, K);
      s.ik(P, I['thigh_' + c], I['thigh_tw_' + c], I['shin_' + c], F, T.clone(), K.clone(), 1, R.clone()); s.setGlobal(P, B, RB); s.fk(P, [B]);
    }
  }
}
