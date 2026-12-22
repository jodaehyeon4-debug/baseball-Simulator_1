// 조종 손잡이(골반·허리·발·손·시선) → 뼈대 자세. 손으로 짠 동작을 굽는 도구와 게임 속 즉석 자세가 함께 씀.
// 몸 기준 자리는 [왼쪽, 앞, 위](m), 각도는 도. 각도 순서 [앞으로 숙임, 왼쪽으로 돌기, 왼쪽으로 기울기].
import * as THREE from 'three';
import { Pose, Solver } from './rig.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QT = () => new THREE.Quaternion();
const RAD = Math.PI / 180, X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
export const lfu = (a, o = V()) => o.set(a[0], -a[1], a[2]);
const euler = (a, o = QT()) => o.setFromAxisAngle(Z, a[1] * RAD).multiply(QT().setFromAxisAngle(X, a[0] * RAD)).multiply(QT().setFromAxisAngle(Y, a[2] * RAD));
const part = (q, k) => QT().slerp(q, k);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// 손가락 굽힘(도): 엄지 [벌림(손바닥 쪽), 굽힘1, 굽힘2], 나머지 [첫·둘·셋째 마디], s: 벌리기
export const GRIP = {
  relax: { t: [8, 8, 10], i: [16, 20, 12], m: [20, 24, 14], r: [24, 27, 15], p: [26, 28, 15], s: 0 },
  open: { t: [-6, -4, -6], i: [-10, -8, -6], m: [-10, -10, -6], r: [-10, -10, -6], p: [-10, -8, -6], s: 4 },
  flat: { t: [4, 0, 0], i: [-8, -12, -8], m: [-8, -14, -8], r: [-8, -14, -8], p: [-8, -12, -8], s: -3 },
  run: { t: [22, 22, 24], i: [44, 58, 34], m: [48, 62, 36], r: [52, 64, 36], p: [54, 64, 36], s: -2 },
  fist: { t: [38, 34, 40], i: [66, 82, 48], m: [68, 84, 50], r: [70, 84, 50], p: [70, 82, 48], s: -4 },
  point: { t: [36, 34, 36], i: [-8, -12, -8], m: [66, 84, 50], r: [70, 84, 50], p: [70, 82, 48], s: 0 },
  ball: { t: [30, 6, 12], i: [14, 26, 18], m: [16, 26, 18], r: [38, 50, 30], p: [46, 54, 32], s: 3 },
  bat: { t: [46, 26, 34], i: [58, 66, 40], m: [60, 70, 42], r: [62, 72, 42], p: [62, 70, 40], s: -3 },
  glove: { t: [6, 6, 6], i: [14, 14, 10], m: [14, 14, 10], r: [14, 14, 10], p: [14, 14, 10], s: 2 },
  shut: { t: [26, 14, 10], i: [34, 26, 16], m: [34, 26, 16], r: [34, 26, 16], p: [34, 26, 16], s: 0 },
  bunt: { t: [34, 20, 26], i: [40, 64, 40], m: [60, 70, 42], r: [64, 72, 42], p: [64, 70, 40], s: 0 },
};
const FN = ['thumb', 'index', 'middle', 'ring', 'pinky'], FK = ['t', 'i', 'm', 'r', 'p'];
// 손 좌표(Y 손가락, Z 손바닥 쪽)에서 본 자리
export const SPOT = { wrist: [0, 0, 0], palm: [0, 0.085, 0.030], pocket: [-0.028, 0.128, 0.034], ball: [0, 0.098, 0.040], bat: [0, 0.082, 0.030] };

export class Rigger {
  constructor(def) {
    this.def = def; this.s = new Solver(def); const I = (this.I = def.ix);
    const h = (n) => V().fromArray(def.head, I[n] * 3), r = (n) => QT().fromArray(def.rest, I[n] * 4);
    this.rh = Object.fromEntries(def.names.map((n) => [n, h(n)])); this.rr = Object.fromEntries(def.names.map((n) => [n, r(n)]));
    this.shoulder = this.rh.uparm_l.clone().add(this.rh.uparm_r).multiplyScalar(0.5);
    this.space = { b: [V(), QT()], c: [V(), QT()], p: [V(), QT()], h: [V(), QT()] };
    this.Q = Object.fromEntries(['pelvis', 'spine1', 'spine2', 'chest', 'neck', 'head'].map((n) => [n, QT()]));
  }
  // 골반·몸통·머리
  trunk(C, out) {
    const { I, rr, s, Q } = this;
    out.rest();
    const pel = euler(C.tilt), tor = euler(C.torso);
    lfu(C.hip, V()).toArray(out.p, 0);
    Q.pelvis.copy(pel); Q.spine1.copy(pel).multiply(part(tor, 0.32)); Q.spine2.copy(pel).multiply(part(tor, 0.66)); Q.chest.copy(pel).multiply(tor);
    const set = (n, q) => { s.setGlobal(out, I[n], QT().copy(q).multiply(rr[n])); s.fk(out, [I[n], ...this.def.kids[I[n]]]); };
    s.fk(out); for (const n of ['pelvis', 'spine1', 'spine2', 'chest']) set(n, Q[n]);
    let hd = euler(C.head);
    if (C.look && C.lookW > 0) {
      const eye = V().addVectors(this.rh.eye_l, this.rh.eye_r).multiplyScalar(0.5).sub(this.rh.neck).applyQuaternion(Q.chest).add(s.pos(I.neck, V()));
      const d = lfu(C.look, V()).sub(eye).normalize().applyQuaternion(Q.chest.clone().invert());
      const yaw = clamp(Math.atan2(d.x, -d.y) / RAD, -78, 78), pit = clamp(Math.atan2(-d.z, Math.hypot(d.x, d.y)) / RAD, -62, 55);
      hd.slerp(euler([pit, yaw, 0]), C.lookW);
    }
    Q.neck.copy(Q.chest).multiply(part(hd, 0.42)); Q.head.copy(Q.chest).multiply(hd); set('neck', Q.neck); set('head', Q.head);
    // 자리 기준들
    const S = this.space, at = (o, p, n, q) => { o[0].copy(p).sub(this.rh[n]).applyQuaternion(q).add(s.pos(I[n], V())); o[1].copy(q); };
    at(S.c, this.shoulder, 'chest', Q.chest); at(S.p, this.rh.pelvis, 'pelvis', Q.pelvis); at(S.h, this.rh.head, 'head', Q.head);
  }
  to(space, a, o = V()) { const S = this.space[space]; return lfu(a, o).applyQuaternion(S[1]).add(S[0]); }
  dir(space, a, o = V()) { return lfu(a, o).applyQuaternion(this.space[space][1]); }
  // 발: [왼쪽, 앞, 돌림, 들림(m), 뒤꿈치 들기(도)] 자리는 앞꿈치 관절
  foot(c, f, knee, out, kp) {
    const { I, rr, rh, s } = this, sg = c === 'l' ? 1 : -1;
    const yaw = QT().setFromAxisAngle(Z, f[2] * RAD), R = yaw.clone().multiply(QT().setFromAxisAngle(X, f[4] * RAD));
    const b0 = rh['ball_' + c], a0 = rh['foot_' + c], ball = V(f[0], -f[1], b0.z + f[3]);
    if (f[4] < 0) { // 앞꿈치를 들 때는 뒤꿈치가 축
      const heel = V(a0.x, a0.y + 0.055, 0), hb = V().copy(b0).sub(heel); ball.sub(V().copy(hb).applyQuaternion(yaw)).add(hb.applyQuaternion(R)); ball.z = heel.z + f[3] + hb.z;
    }
    const ank = V().copy(a0).sub(b0).applyQuaternion(R).add(ball);
    const pole = V(0, -1, 0).applyQuaternion(QT().setFromAxisAngle(Z, (f[2] * 0.75 + (Math.atan2(this.Q.pelvis.x * this.Q.pelvis.y + this.Q.pelvis.w * this.Q.pelvis.z, 0.5 - this.Q.pelvis.y ** 2 - this.Q.pelvis.z ** 2) / RAD) * 0.25 + sg * knee) * RAD));
    pole.z += 0.35;
    if (kp && kp[3] > 0.001) pole.lerp(lfu(kp, V()).divideScalar(kp[3]).normalize(), Math.min(1, kp[3]));
    s.ik(out, I['thigh_' + c], I['thigh_tw_' + c], I['shin_' + c], I['foot_' + c], ank, pole);
    s.setGlobal(out, I['foot_' + c], R.clone().multiply(rr['foot_' + c])); s.fk(out, [I['foot_' + c], I['ball_' + c]]);
    const toe = f[4] > 0 ? (f[3] > 0.02 ? R.clone().multiply(QT().setFromAxisAngle(X, -f[4] * 0.35 * RAD)) : yaw) : R;
    s.setGlobal(out, I['ball_' + c], toe.clone().multiply(rr['ball_' + c])); s.fk(out, [I['ball_' + c]]);
  }
  // 손 자세(몸 좌표 회전) : fing 손가락 방향, palm 손바닥이 보는 쪽
  static hand(fing, palm) {
    const y = fing.clone().normalize(), z = palm.clone().addScaledVector(y, -palm.dot(y)); if (z.lengthSq() < 1e-6) z.set(0, 0, 1).addScaledVector(y, -y.z); z.normalize();
    return QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z));
  }
  arm(c, pos, rot, pole, grip, clav, out) {
    const { I, s, rr } = this, sg = c === 'l' ? 1 : -1, up = I['uparm_' + c], cl = I['clav_' + c];
    // 어깨: 팔을 들거나 멀리 뻗으면 쇄골이 따라감
    const sh = s.pos(up, V()), d = V().copy(pos).sub(sh).applyQuaternion(this.Q.chest.clone().invert()), L = d.length(), rch = this.def.len.uparm + this.def.len.fore;
    const el = clamp(d.z / rch, -1, 1), far = clamp((L / rch - 0.72) / 0.28, 0, 1), fw = clamp(-d.y / rch, -1, 1), ac = clamp((-d.x * sg) / rch, -0.4, 1);
    const lift = (clav?.[0] || 0) + Math.max(0, el + 0.15) * 17 + far * Math.max(0, el) * 7, pro = (clav?.[1] || 0) + fw * far * 13 + Math.max(0, ac) * 14;
    const dq = this.Q.chest.clone().multiply(QT().setFromAxisAngle(Y, -sg * lift * RAD)).multiply(QT().setFromAxisAngle(Z, -sg * pro * RAD));
    s.setGlobal(out, cl, dq.multiply(rr['clav_' + c])); s.fk(out, [cl, ...this.def.kids[cl]]);
    s.ik(out, up, I['uparm_tw_' + c], I['fore_' + c], I['hand_' + c], pos, pole, 1, rot);
    this.fingers(c, grip, out);
  }
  fingers(c, g, out) {
    const { I, def } = this, q = QT(), e = QT();
    FN.forEach((f, k) => { const v = g[FK[k]]; for (let j = 0; j < 3; j++) { const i = I[`${f}${j + 1}_${c}`]; q.fromArray(def.restLocal, i * 4);
      if (f === 'thumb') { e.setFromAxisAngle(X, (j ? v[j] : v[0] * 0.4) * RAD); if (!j) e.premultiply(QT().setFromAxisAngle(Y, (c === 'l' ? 1 : -1) * v[0] * RAD)); }
      else { e.setFromAxisAngle(X, v[j] * RAD); if (!j) e.premultiply(QT().setFromAxisAngle(Z, (c === 'l' ? 1 : -1) * (1.7 - k) * -g.s * RAD)); }
      q.multiply(e).toArray(out.q, i * 4); } });
  }
}

// ── 열쇠 자세 이어 그리기 ─────────────────────────────────────
const BASE = {
  hip: [0, -0.013, 0.975], tilt: [2, 0, 0], torso: [2, 0, 0], head: [0, 0, 0], look: null,
  lf: [0.15, 0.13, 9, 0, 0], rf: [-0.15, 0.13, -9, 0, 0], lk: 0, rk: 0, lkp: null, rkp: null,
  lh: { p: [0.27, 0.05, -0.50], s: 'c', f: [0.12, 0.18, -1], n: [-1, 0.12, 0], e: [0.45, -0.85, -0.2], g: 'relax' },
  rh: { p: [-0.27, 0.05, -0.50], s: 'c', f: [-0.12, 0.18, -1], n: [1, 0.12, 0], e: [-0.45, -0.85, -0.2], g: 'relax' },
  sh: null,
};
const grip = (g) => (typeof g === 'string' ? GRIP[g] : g);
const foot5 = (f) => [f[0], f[1], f[2] ?? 0, f[3] ?? 0, f[4] ?? 0];
// 앞 열쇠에서 안 바꾼 것은 이어받음
export function keyframes(list) {
  let prev = structuredClone(BASE); const out = [];
  for (const k of list) {
    const c = { ...prev }; for (const [n, v] of Object.entries(k)) { if (n === 'lh' || n === 'rh') { c[n] = { ...prev[n], ...v }; if (v.p && !v.o) c[n].o = v.o || 'wrist'; } else c[n] = v; }
    c.t = k.t; c.flat = !!k.flat; c.lf = foot5(c.lf); c.rf = foot5(c.rf); out.push(c); prev = { ...c, flat: false };
  }
  return out;
}
const hermite = (p0, p1, m0, m1, u, h) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 * h + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1 * h; };
const sm = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class KeyMove {
  constructor(rigger, list, { loop = false } = {}) { this.r = rigger; this.K = keyframes(list); this.loop = loop; this.dur = this.K.at(-1).t; }
  // 스칼라 묶음 보간
  chan(t, get) {
    const K = this.K, n = K.length; let i = 0; while (i < n - 2 && K[i + 1].t <= t) i++;
    const at = (j) => (this.loop ? K[((j % (n - 1)) + (n - 1)) % (n - 1)] : K[clamp(j, 0, n - 1)]), tm = (j) => (this.loop ? at(j).t + Math.floor(j / (n - 1)) * this.dur : K[clamp(j, 0, n - 1)].t);
    const a = get(at(i)), b = get(K[i + 1]), h = K[i + 1].t - K[i].t, u = clamp((t - K[i].t) / h, 0, 1), z = get(at(i - 1)), c = get(at(i + 2)), o = [];
    const fa = K[i].flat || (!this.loop && i === 0), fb = K[i + 1].flat || (!this.loop && i + 2 >= n);
    for (let k = 0; k < a.length; k++) {
      let m0 = fa ? 0 : (b[k] - z[k]) / (K[i + 1].t - tm(i - 1)), m1 = fb ? 0 : (c[k] - a[k]) / (tm(i + 2) - K[i].t);
      // 넘침 방지: 방향이 바뀌는 열쇠에서는 기울기를 줄임
      const s = (b[k] - a[k]) / h; if (!fa && (b[k] - a[k]) * (a[k] - z[k]) <= 0) m0 *= 0.15; else m0 = clamp(m0, -3 * Math.abs(s), 3 * Math.abs(s)); if (!fb && (c[k] - b[k]) * (b[k] - a[k]) <= 0) m1 *= 0.15; else m1 = clamp(m1, -3 * Math.abs(s), 3 * Math.abs(s));
      o.push(hermite(a[k], b[k], m0, m1, u, h));
    }
    return o;
  }
  seg(t) { const K = this.K; let i = 0; while (i < K.length - 2 && K[i + 1].t <= t) i++; return [K[i], K[i + 1], clamp((t - K[i].t) / (K[i + 1].t - K[i].t), 0, 1)]; }
  footAt(t, n) {
    const [a, b, u] = this.seg(t), A = a[n], B = b[n], d = Math.hypot(B[0] - A[0], B[1] - A[1]), turn = Math.abs(B[2] - A[2]);
    const step = d > 0.03 || turn > 25, e = step ? sm(u, 0.06, 0.94) : sm(u, 0, 1), o = A.map((v, k) => v + (B[k] - v) * e);
    if (step && A[3] < 0.01 && B[3] < 0.01 && !b.drag) { const h = Math.min(0.16, 0.035 + d * 0.16) * (b.stepH ?? 1); o[3] += h * Math.sin(Math.PI * e); o[4] += 26 * Math.sin(Math.PI * Math.min(1, e * 1.35)) * (d > 0.12 ? 1 : 0.6); }
    return o;
  }
  hand(t, n) {
    const r = this.r, pt = (k) => { const h = k[n], rot = Rigger.hand(r.dir(h.rs || h.s, h.f), r.dir(h.rs || h.s, h.n)), p = r.to(h.s, h.p), o = SPOT[h.o || 'wrist'] || h.o; if (h.o !== 'wrist') p.sub(V(...o).multiply(n === 'rh' ? V(-1, 1, 1) : V(1, 1, 1)).applyQuaternion(rot)); return { p, rot, e: r.dir(h.s === 'b' ? 'c' : h.s, h.e) }; };
    const cache = new Map(), G = (k) => { if (!cache.has(k)) cache.set(k, pt(k)); return cache.get(k); };
    const pos = V(...this.chan(t, (k) => G(k).p.toArray())), pole = V(...this.chan(t, (k) => G(k).e.toArray()));
    const [a, b, u] = this.seg(t), qa = G(a).rot, qb = G(b).rot.clone(); const e = a.flat && b.flat ? sm(u, 0, 1) : a.flat ? u * u * (2 - u) : b.flat ? u * (1 + u * (1 - u)) : u;
    const rot = qa.clone().slerp(qb, clamp(e, 0, 1));
    const ga = grip(a[n].g), gb = grip(b[n].g), k = sm(u, 0, 1), g = { s: ga.s + (gb.s - ga.s) * k }; for (const f of FK) g[f] = ga[f].map((v, j) => v + (gb[f][j] - v) * k);
    return { pos, rot, pole, g };
  }
  sample(t, out) {
    const r = this.r, C = {}; if (this.loop) t = ((t % this.dur) + this.dur) % this.dur;
    for (const n of ['hip', 'tilt', 'torso', 'head']) C[n] = this.chan(t, (k) => k[n]);
    C.look = this.chan(t, (k) => k.look || [0, 8, 1.6]); C.lookW = this.chan(t, (k) => [k.look ? 1 : 0])[0];
    r.trunk(C, out);
    const kn = this.chan(t, (k) => [k.lk, k.rk]), kp = (n) => this.chan(t, (k) => (k[n] ? [...k[n], 1] : [0, 0, 0, 0]));
    r.foot('l', this.footAt(t, 'lf'), kn[0], out, kp('lkp')); r.foot('r', this.footAt(t, 'rf'), kn[1], out, kp('rkp'));
    const sh = this.chan(t, (k) => k.sh || [0, 0, 0, 0]);
    for (const [n, c, o] of [['lh', 'l', 0], ['rh', 'r', 2]]) { const h = this.hand(t, n); r.arm(c, h.pos, h.rot, h.pole, h.g, [sh[o], sh[o + 1]], out); }
    return out;
  }
}

// 30Hz로 굽고 열쇠 줄이기 → {t,q,p}
export function bake(move, fps = 30, tolDeg = 0.55, tolM = 0.0025) {
  const nb = move.r.def.n, n = Math.max(2, Math.round(move.dur * fps) + 1), P = new Pose(move.r.def), T = [], Q = [], H = [];
  for (let i = 0; i < n; i++) { const t = (move.dur * i) / (n - 1); move.sample(move.loop && i === n - 1 ? 0 : t, P); T.push(t); Q.push(Float32Array.from(P.q)); H.push(Float32Array.from(P.p)); }
  const keep = [0]; let i = 0; const cos = Math.cos((tolDeg * RAD) / 2);
  const ok = (a, b) => { for (let m = a + 1; m < b; m++) { const f = (T[m] - T[a]) / (T[b] - T[a]); for (let k = 0; k < 3; k++) if (Math.abs(H[a][k] + (H[b][k] - H[a][k]) * f - H[m][k]) > tolM) return false;
    for (let j = 0; j < nb * 4; j += 4) { const A = Q[a], B = Q[b], M = Q[m]; let d = A[j] * B[j] + A[j + 1] * B[j + 1] + A[j + 2] * B[j + 2] + A[j + 3] * B[j + 3]; const g = d < 0 ? -f : f, e = 1 - f; let x = A[j] * e + B[j] * g, y = A[j + 1] * e + B[j + 1] * g, z = A[j + 2] * e + B[j + 2] * g, w = A[j + 3] * e + B[j + 3] * g; const l = Math.hypot(x, y, z, w); if (Math.abs(x * M[j] + y * M[j + 1] + z * M[j + 2] + w * M[j + 3]) / l < cos) return false; } } return true; };
  while (i < n - 1) { let b = i + 1; while (b + 1 < n && T[b + 1] - T[i] <= 0.35 && ok(i, b + 1)) b++; keep.push(b); i = b; }
  return { t: keep.map((k) => T[k]), q: keep.map((k) => Q[k]), p: keep.map((k) => H[k]) };
}
