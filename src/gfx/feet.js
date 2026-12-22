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
const fresh = () => ({ on: false, x: 0, z: 0, ox: 0, oz: 0, ux: 0, uz: 0, ax: NaN, az: 0, step: 0, dur: 1, amp: 0, low: 0 }), cap = (v) => Math.max(-9, Math.min(9, v));

export class Feet {
  static all = false;                                                                // 멀리 있는 선수까지 모두(검사할 때만)
  constructor() { this.l = fresh(); this.r = fresh(); }
  reset() { this.l = fresh(); this.r = fresh(); }
  // T(발목이 갈 자리)와 R·RB(발과 앞꿈치의 방향)를 베이스 높이에 맞게 고침. E: 지금 발목, L: 지금 발볼
  onBag(a, S, b, x, y, z) {
    const rig = a.a.rig, sc = a.a.scale, w = y - a.h; C.copy(L).sub(E); D.set(C.x, C.y, 0); const l = D.length() || 1e-4; D.divideScalar(l);                            // D: 발이 향하는 쪽(몸 기준)
    W.copy(D).transformDirection(rig.matrixWorld); const u = Math.hypot(W.x, W.z) || 1, ux = W.x / u, uz = W.z / u, toe = over(b, x + ux * 0.075, -(z + uz * 0.075), 0.02), ball = over(b, x, -z, 0.03), hx = x - ux * (l * sc + 0.05), hz = z - uz * (l * sc + 0.05), heel = over(b, hx, -hz, 0.02);
    const up = Math.max(0, ball - Math.max(0, w - 0.012 * sc)), ah = w - C.z * sc - 0.078 * sc, hu = Math.max(up, heel - Math.max(0, ah)), tu = Math.max(0, toe - Math.max(0, w - 0.012 * sc)) - up;   // 발볼, 발목, 발끝이 올라가야 하는 높이
    if (hu + tu + up < 0.001) return; N.set(-D.y, D.x, 0);                                                                                                         // 발의 왼쪽을 향하는 축
    T.z += hu / sc; const al = Math.atan2(hu - up, l * sc), at = Math.atan2(Math.max(0, tu), 0.075);
    if (Math.abs(al) > 0.002) { QH.setFromAxisAngle(N, al); R.premultiply(QH); RB.premultiply(QH); N.set(C.x, C.y, C.z).applyQuaternion(QH); T.x -= N.x - C.x; T.y -= N.y - C.y; T.z = T.z - hu / sc + up / sc - (N.z - C.z); N.set(-D.y, D.x, 0); }
    if (at > 0.01) { QT.setFromAxisAngle(N, -Math.min(at, 0.75)); RB.premultiply(QT); }
  }
  // 붙들고 있거나 아직 풀리지 않은 어긋남이 있나
  get live() { return [this.l, this.r].some((S) => S.on || Math.abs(S.ox) + Math.abs(S.oz) > 0.004); }
  // 다리가 다 펴질 만큼 몸이 멀어지면 뒤꿈치를 들고, 그래도 모자라면 발을 땅에 끌면서 몸 쪽으로 데려옴(끝까지 버티다가 한 장 만에 튕겨 나오지 않게)
  within(s, I, c, S, a, sc) {
    s.pos(I['thigh_' + c], H); const m = (H.distanceTo(s.pos(I['shin_' + c], N)) + N.distanceTo(E)) * 0.988, dx = T.x - H.x, dy = T.y - H.y, r = Math.hypot(dx, dy); let v = H.z - T.z; const l = Math.hypot(r, v); if (l <= m) return;
    const up = Math.min((l - m) * v / l, 0.06); T.z += up; v -= up; const k = v >= m || r < 1e-3 ? 0 : Math.min(1, Math.sqrt(m * m - v * v) / r) - 1, lx = dx * k * sc * (a.left ? -1 : 1), ly = dy * k * sc, cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), wx = lx * cy - ly * sy, wz = -(lx * sy + ly * cy); T.x += dx * k; T.y += dy * k; S.ox += wx; S.oz += wz; S.x += wx; S.z += wz;
  }
  apply(a, dt, loose = false) {
    const s = a.a.solver, P = a.P, I = a.I, rig = a.a.rig, sc = a.a.scale, still = a.mode.startsWith('base'), far = still ? 0.16 : 0.36; rig.updateWorldMatrix(true, false);
    for (const [c, bit] of [['l', 1], ['r', 2]]) {
      const S = this[c], F = I['foot_' + c], B = I['ball_' + c]; s.pos(B, L); A.copy(L); rig.localToWorld(A); let h = Math.max(L.z, BALL) * sc; const down = !loose && (a.ct & bit) && h < (a.seam.on ? 0.17 : 0.08); if (S.step > 0) S.step -= dt;
      if (S.on) { const e = Math.hypot(S.x - A.x, S.z - A.z); if (!down || e > far) { S.on = false; S.ox = S.x - A.x; S.oz = S.z - A.z; if (dt > 0 && S.ax === S.ax) { S.ux = cap((S.ax - A.x) / dt); S.uz = cap((S.az - A.z) / dt); } if (down) { S.step = S.dur = 0.2; S.amp = Math.min(0.10, 0.025 + e * 0.2); } } }
      else if (down && !(S.step > 0)) { S.on = true; S.x = A.x + S.ox; S.z = A.z + S.oz; }
      let x = S.x, z = S.z, up = 0; if (S.on) { S.ox = x - A.x; S.oz = z - A.z; } else { const w = S.step > 0 ? 17 : 14, e = Math.exp(-w * dt), jx = S.ux + w * S.ox, jz = S.uz + w * S.oz; S.ox = e * (S.ox + jx * dt); S.oz = e * (S.oz + jz * dt); S.ux = e * (S.ux - w * jx * dt); S.uz = e * (S.uz - w * jz * dt); x = A.x + S.ox; z = A.z + S.oz; if (S.step > 0) up = Math.sin((Math.PI * S.step) / S.dur) * S.amp; }
      S.ax = A.x; S.az = A.z; S.low += ((S.on && h > 0.03 * sc ? 1 : 0) - S.low) * (1 - Math.exp(-dt * 16)); h += (0.024 * sc - h) * S.low * (h > 0.024 * sc ? 1 : 0); const y = a.h + h + up, bag = nearBag(x, -z); if (!bag && Math.abs(x - A.x) + Math.abs(z - A.z) + Math.abs(y - A.y) < 0.003) continue;
      T.set(x, y, z); rig.worldToLocal(T); T.sub(L).add(s.pos(F, E)); this.within(s, I, c, S, a, sc); s.quat(F, R); s.quat(B, RB); if (bag) this.onBag(a, S, bag, x, y, z, dt); s.bend(I['thigh_' + c], I['shin_' + c], F, K);
      s.ik(P, I['thigh_' + c], I['thigh_tw_' + c], I['shin_' + c], F, T.clone(), K.clone(), 1, R.clone()); s.setGlobal(P, B, RB); s.fk(P, [B]);
    }
  }
}
