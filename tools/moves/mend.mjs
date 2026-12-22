// 무릎과 팔꿈치가 순간적으로 홱 도는 곳 고치기. 엉덩이와 발목(어깨와 손목)을 잇는 축 둘레로 무릎이 도는 각을 시각마다 재어, 너무 빨리 도는 구간을 앞뒤가 부드럽게 이어지는 곡선으로 바꿈.
// 발과 손의 자리와 방향은 그대로 두므로 땅을 딛는 자리, 던지는 손, 글러브의 자리는 바뀌지 않음
import * as THREE from 'three';
import { Pose, Solver } from '../../src/gfx/rig.js';
export const LIMB = { ll: ['thigh_l', 'shin_l', 'foot_l'], rl: ['thigh_r', 'shin_r', 'foot_r'], la: ['uparm_l', 'fore_l', 'hand_l'], ra: ['uparm_r', 'fore_r', 'hand_r'] };
const DEG = 180 / Math.PI;
// 열쇠마다 [각(라디안, 이어 펼침), 굽은 깊이(m)]
export function swivel(def, c, limb) {
  const S = new Solver(def), P = new Pose(def), I = def.ix, nb4 = def.n * 4, [up, lo, en] = LIMB[limb].map((b) => I[b]), v = (i) => S.pos(i, new THREE.Vector3()), out = []; let ref = null, a0 = null, phi = 0;
  for (let i = 0; i < c.T.length; i++) {
    for (let k = 0; k < nb4; k++) P.q[k] = c.Q[i * nb4 + k] / 32767; for (let k = 0; k < 3; k++) P.p[k] = c.P[i * 3 + k]; S.fk(P);
    const a = v(up), ax = v(en).sub(a).normalize(), w = v(lo).sub(a), b = w.addScaledVector(ax, -w.dot(ax)), d = b.length(); b.normalize();
    if (ref) { ref.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(a0, ax)); ref.addScaledVector(ax, -ref.dot(ax)).normalize(); phi += Math.atan2(new THREE.Vector3().crossVectors(ref, b).dot(ax), ref.dot(b)); }
    ref = b; a0 = ax; out.push([phi, d]);
  }
  return out;
}
// lim: 이보다 빨리(도/초) 돌면 고침, slow: 고친 뒤에는 이 빠르기를 넘지 않게 구간을 넓힘, bend: 이보다 덜 굽은 곳은 보지 않음
export function mendSwivel(def, c, limb, { lim = 1200, slow = 620, bend = 0.08, pad = 0.035, join = 0.11 } = {}) {
  const A = swivel(def, c, limb), T = c.T, n = T.length, bad = []; for (let i = 1; i < n; i++) { let j = i - 1; while (j > 0 && T[i] - T[j] < 0.012) j--; if (Math.min(A[i][1], A[j][1]) > bend && Math.abs(A[i][0] - A[j][0]) * DEG > lim * (T[i] - T[j])) bad.push([T[j], T[i]]); }
  if (!bad.length) return []; const G = []; for (const [a, b] of bad) { const g = G.at(-1); if (g && a - g[1] < join) g[1] = Math.max(g[1], b); else G.push([a, b]); }
  const at = (t) => { let i = 0; while (i < n - 2 && T[i + 1] <= t) i++; const f = Math.max(0, Math.min(1, (t - T[i]) / (T[i + 1] - T[i]))); return A[i][0] + (A[i + 1][0] - A[i][0]) * f; }, D = new Float64Array(n), log = [];
  for (const g of G) {
    let a = Math.max(T[0], g[0] - pad), b = Math.min(T[n - 1], g[1] + pad), d; for (;;) { d = at(b) - at(a); d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(d) * DEG <= slow * (b - a) || a <= T[0] && b >= T[n - 1]) break; a = Math.max(T[0], a - 0.02); b = Math.min(T[n - 1], b + 0.02); }
    const w = b - a, sl = (t, s) => { const v = (at(Math.min(T[n - 1], t + 0.02)) - at(Math.max(T[0], t - 0.02))) / 0.04, m = (2 * d) / w; return v * d <= 0 ? 0 : Math.abs(v) > Math.abs(m) ? m : v; }, va = a <= T[0] ? 0 : sl(a), vb = b >= T[n - 1] ? 0 : sl(b), turn = at(b) - at(a) - d;
    for (let i = 0; i < n; i++) { if (T[i] <= a) continue; if (T[i] >= b) { D[i] -= turn; continue; } const u = (T[i] - a) / w, u2 = u * u, u3 = u2 * u; D[i] += at(a) + d * (3 * u2 - 2 * u3) + va * w * (u3 - 2 * u2 + u) + vb * w * (u3 - u2) - A[i][0]; }
    log.push(`${a.toFixed(2)}~${b.toFixed(2)}초 ${Math.round(d * DEG)}°`);
  }
  const S = new Solver(def), P = new Pose(def), I = def.ix, nb4 = def.n * 4, [up, lo, en] = LIMB[limb].map((b) => I[b]), q = new THREE.Quaternion(), r = new THREE.Quaternion(), v = (i) => S.pos(i, new THREE.Vector3());
  for (let i = 0; i < n; i++) {
    const x = D[i] - Math.round(D[i] / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(x) < 1e-4) continue; for (let k = 0; k < nb4; k++) P.q[k] = c.Q[i * nb4 + k] / 32767; for (let k = 0; k < 3; k++) P.p[k] = c.P[i * 3 + k]; S.fk(P);
    const end = S.quat(en, new THREE.Quaternion()).clone(), lw = S.quat(lo, new THREE.Quaternion()).clone(); q.setFromAxisAngle(v(en).sub(v(up)).normalize(), x); S.setGlobal(P, up, r.copy(S.quat(up, new THREE.Quaternion())).premultiply(q)); S.fk(P); S.setGlobal(P, lo, lw.premultiply(q)); S.fk(P);
    if (limb[1] === 'a') S.setHandRot(P, lo, en, end); else S.setGlobal(P, en, end); for (let k = 0; k < nb4; k++) c.Q[i * nb4 + k] = Math.round(Math.max(-1, Math.min(1, P.q[k])) * 32767);
  }
  return log;
}
