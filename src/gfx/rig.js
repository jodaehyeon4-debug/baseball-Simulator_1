// 뼈대 계산: 부모 기준 회전 → 몸 좌표 회전·위치 → 스킨 행렬. Object3D 뼈를 쓰지 않아 가볍다.
// 몸 좌표는 Blender와 같음(미터, Z 위, 앞 −Y, 왼쪽 +X).
import * as THREE from 'three';

const qmul = (o, oi, a, ai, b, bi) => {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by;
  o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw;
  o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const rot = (o, oi, q, qi, x, y, z) => {
  const qx = q[qi], qy = q[qi + 1], qz = q[qi + 2], qw = q[qi + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[oi] = x + qw * tx + qy * tz - qz * ty;
  o[oi + 1] = y + qw * ty + qz * tx - qx * tz;
  o[oi + 2] = z + qw * tz + qx * ty - qy * tx;
};

export class RigDef {
  constructor(bones) {
    this.n = bones.length;
    this.names = bones.map((b) => b.n);
    this.ix = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.parent = Int16Array.from(bones, (b) => b.p);
    this.head = Float32Array.from(bones.flatMap((b) => b.h));
    this.rest = Float32Array.from(bones.flatMap((b) => b.q)); // 기본 자세의 몸 좌표 회전
    this.off = new Float32Array(this.n * 3); // 부모 좌표에서 본 관절 자리
    this.restLocal = new Float32Array(this.n * 4);
    this.inv = []; // 기본 자세 역행렬
    const q = new Float32Array(4), m = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < this.n; i++) {
      const p = this.parent[i], h = this.head, r = this.rest;
      if (p >= 0) {
        q[0] = -r[p * 4]; q[1] = -r[p * 4 + 1]; q[2] = -r[p * 4 + 2]; q[3] = r[p * 4 + 3];
        rot(this.off, i * 3, q, 0, h[i * 3] - h[p * 3], h[i * 3 + 1] - h[p * 3 + 1], h[i * 3 + 2] - h[p * 3 + 2]);
        qmul(this.restLocal, i * 4, q, 0, r, i * 4);
      } else {
        this.off.set([h[0], h[1], h[2]], 0);
        this.restLocal.set(r.subarray(0, 4), 0);
      }
      m.compose(P.set(h[i * 3], h[i * 3 + 1], h[i * 3 + 2]), Q.set(r[i * 4], r[i * 4 + 1], r[i * 4 + 2], r[i * 4 + 3]), S).invert();
      this.inv.push(Float32Array.from(m.elements));
    }
    // 좌우 짝(거울 자세용)
    this.pair = Int16Array.from(this.names, (n) => this.ix[n.endsWith('_l') ? n.slice(0, -2) + '_r' : n.endsWith('_r') ? n.slice(0, -2) + '_l' : n]);
    // 뼈 길이
    const d = (a, b) => Math.hypot(...[0, 1, 2].map((k) => this.head[a * 3 + k] - this.head[b * 3 + k]));
    const I = this.ix;
    this.len = { uparm: d(I.fore_l, I.uparm_l), fore: d(I.hand_l, I.fore_l), thigh: d(I.shin_l, I.thigh_l), shin: d(I.foot_l, I.shin_l) };
    // 후손 목록(IK 뒤에 다시 계산할 뼈)
    this.kids = Array.from({ length: this.n }, (_, i) => { const s = new Set([i]), o = []; for (let k = i + 1; k < this.n; k++) if (s.has(this.parent[k])) { s.add(k); o.push(k); } return o; });
  }
}

// 자세 = 부모 기준 회전 n개 + 골반 위치
export class Pose {
  constructor(def) { this.def = def; this.q = Float32Array.from(def.restLocal); this.p = Float32Array.from(def.off.subarray(0, 3)); }
  copy(o) { this.q.set(o.q); this.p.set(o.p); return this; }
  rest() { this.q.set(this.def.restLocal); this.p.set(this.def.off.subarray(0, 3)); return this; }
  // this ← this*(1-w) + b*w (mask: 뼈마다 0..1)
  blend(b, w, mask) {
    const q = this.q, r = b.q, n = this.def.n;
    for (let i = 0; i < n; i++) {
      const k = mask ? w * mask[i] : w;
      if (k <= 0) continue;
      const o = i * 4;
      let d = q[o] * r[o] + q[o + 1] * r[o + 1] + q[o + 2] * r[o + 2] + q[o + 3] * r[o + 3];
      let s = 1; if (d < 0) { s = -1; d = -d; }
      // 각도 차가 크면 구면 보간
      let a, c;
      if (d > 0.9995) { a = 1 - k; c = k; } else { const th = Math.acos(d), si = Math.sin(th); a = Math.sin((1 - k) * th) / si; c = Math.sin(k * th) / si; }
      c *= s;
      let x = q[o] * a + r[o] * c, y = q[o + 1] * a + r[o + 1] * c, z = q[o + 2] * a + r[o + 2] * c, wq = q[o + 3] * a + r[o + 3] * c;
      const l = 1 / Math.hypot(x, y, z, wq);
      q[o] = x * l; q[o + 1] = y * l; q[o + 2] = z * l; q[o + 3] = wq * l;
    }
    const k = mask ? w * mask[0] : w;
    if (k > 0) for (let i = 0; i < 3; i++) this.p[i] += (b.p[i] - this.p[i]) * k;
    return this;
  }
  mirror() {
    const { pair, n } = this.def, s = (MT ||= new Float32Array(n * 4)); s.set(this.q);
    for (let i = 0; i < n; i++) { const o = i * 4, j = pair[i] * 4; this.q[o] = s[j]; this.q[o + 1] = -s[j + 1]; this.q[o + 2] = -s[j + 2]; this.q[o + 3] = s[j + 3]; }
    this.p[0] = -this.p[0];
    return this;
  }
}

let MT = null;
const T1 = new Float32Array(4), T2 = new Float32Array(4);
const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), e = V(), ab = V(), nrm = V(), f0 = V(), M3 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion();

// 몸 좌표계로 푼 뼈대
export class Solver {
  constructor(def) {
    this.def = def;
    this.R = new Float32Array(def.n * 4);
    this.P = new Float32Array(def.n * 3);
    this.mats = new Float32Array(Math.ceil(Math.sqrt(def.n * 4) / 4) * 4 * Math.ceil(Math.sqrt(def.n * 4) / 4) * 4 * 4);
    const size = Math.ceil(Math.sqrt(def.n * 4) / 4) * 4;
    this.tex = new THREE.DataTexture(this.mats, size, size, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true;
  }
  fk(pose, from) {
    const { n, parent, off } = this.def, { R, P } = this;
    const list = from === undefined ? null : from;
    const one = (i) => {
      const p = parent[i];
      if (p < 0) { R.set(pose.q.subarray(0, 4), 0); P.set(pose.p, 0); return; }
      qmul(R, i * 4, R, p * 4, pose.q, i * 4);
      rot(P, i * 3, R, p * 4, off[i * 3], off[i * 3 + 1], off[i * 3 + 2]);
      P[i * 3] += P[p * 3]; P[i * 3 + 1] += P[p * 3 + 1]; P[i * 3 + 2] += P[p * 3 + 2];
    };
    if (list) for (const i of list) one(i); else for (let i = 0; i < n; i++) one(i);
    return this;
  }
  pos(i, o) { return o.fromArray(this.P, i * 3); }
  quat(i, o) { return o.fromArray(this.R, i * 4); }
  // 몸 좌표 회전 g를 뼈 i에 주고, 부모 기준 값으로 자세에 써넣음
  setGlobal(pose, i, g) {
    const p = this.def.parent[i];
    if (p < 0) { pose.q.set([g.x, g.y, g.z, g.w], 0); return; }
    T1[0] = -this.R[p * 4]; T1[1] = -this.R[p * 4 + 1]; T1[2] = -this.R[p * 4 + 2]; T1[3] = this.R[p * 4 + 3];
    T2[0] = g.x; T2[1] = g.y; T2[2] = g.z; T2[3] = g.w;
    qmul(pose.q, i * 4, T1, 0, T2, 0);
  }
  // 뼈 i를 몸 좌표에서 dq만큼 더 돌림
  turn(pose, i, dq) {
    this.quat(i, Q1).premultiply(dq);
    this.setGlobal(pose, i, Q1);
    this.fk(pose, [i, ...this.def.kids[i]]);
  }
  // 지금 굽은 쪽(몸 좌표). 거의 펴진 다리는 어느 쪽인지 알 수 없으므로 앞으로 굽게 함
  bend(up, lo, end, o) {
    this.pos(up, a); this.pos(end, c); ab.subVectors(c, a).normalize(); this.pos(lo, o).sub(a); o.addScaledVector(ab, -o.dot(ab)); const k = Math.max(0, 1 - o.length() / 0.09); o.y -= 0.10 * k * k; return o;
  }
  // 두 마디 IK: 위(up)·아래(lo) 뼈로 끝(end)을 target에. pole: 팔꿈치·무릎이 향할 쪽(몸 좌표 방향). w: 세기
  ik(pose, up, upTw, lo, end, target, pole, w = 1, endRot = null, mem = null) {
    const D = this.def;
    this.pos(up, a); this.pos(lo, b); this.pos(end, c);
    e.copy(target);
    if (w < 1) e.lerpVectors(c, target, w);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    ab.subVectors(e, a);
    const L = Math.min(ab.length(), (l1 + l2) * 0.9985);
    ab.normalize();
    // 굽힘 방향
    if (pole) nrm.copy(pole); else nrm.subVectors(b, a);
    nrm.addScaledVector(ab, -nrm.dot(ab));
    if (nrm.lengthSq() < 1e-8) nrm.set(0, 1, 0).addScaledVector(ab, -ab.y);
    nrm.normalize();
    if (w < 1 && pole) { // 약하게 걸 때는 굽는 쪽도 지금 자세에서 그만큼만 돌림(켜고 끄는 순간에 팔꿈치가 튀지 않음). mem: 지난 장에 돌린 각. 반대쪽을 볼 때 왼쪽과 오른쪽을 오가며 뒤집히지 않게 이어서 셈
      d.subVectors(b, a); d.addScaledVector(ab, -d.dot(ab)); if (d.lengthSq() > 1e-6) { d.normalize(); let g = Math.atan2(f0.crossVectors(d, nrm).dot(ab), d.dot(nrm)); if (mem) { if (mem.g !== undefined) g += 2 * Math.PI * Math.round((mem.g - g) / (2 * Math.PI)); mem.g = g; } nrm.copy(d.applyQuaternion(Q1.setFromAxisAngle(ab, g * w))); }
    }
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    d.copy(a).addScaledVector(ab, x).addScaledVector(nrm, y); // 새 팔꿈치
    const f = V().copy(a).addScaledVector(ab, L); // 새 끝
    // 위 뼈: Y = 뼈 방향, 굽힘면 안에서 Z = 아래 뼈가 꺾이는 쪽
    const setBone = (i, y1, z1) => {
      const Y = V().copy(y1).normalize(), Z = V().copy(z1).addScaledVector(Y, -z1.dot(Y)).normalize(), X = V().crossVectors(Y, Z);
      M3.makeBasis(X, Y, Z); return Q2.setFromRotationMatrix(M3).clone();
    };
    const y1 = V().subVectors(d, a), y2 = V().subVectors(f, d);
    if (y > 1e-4) {
      const g = setBone(up, y1, y2);
      this.setGlobal(pose, up, g); this.fk(pose, [up, ...D.kids[up]]);
      if (upTw >= 0) { pose.q.set(D.restLocal.subarray(upTw * 4, upTw * 4 + 4), upTw * 4); this.fk(pose, [upTw, ...D.kids[upTw]]); }
      const g2 = setBone(lo, y2, V().copy(y1).negate());
      this.setGlobal(pose, lo, g2);
    }
    this.fk(pose, [lo, ...D.kids[lo]]);
    if (endRot) this.setHandRot(pose, lo, end, endRot, w);
    return this;
  }
  // 손목 회전: 아래팔 비틀림은 팔뚝 뼈(fore_tw)와 나눠 가짐
  setHandRot(pose, lo, end, g, w = 1) {
    const D = this.def, tw = D.parent[end];
    this.quat(end, Q1); if (w < 1) Q1.slerp(g, w); else Q1.copy(g);
    const want = Q1.clone();
    if (tw !== lo) {
      // 팔뚝 축(Y) 둘레 비틀림만 뽑아 팔뚝 아래쪽 뼈에
      pose.q.set(D.restLocal.subarray(tw * 4, tw * 4 + 4), tw * 4);
      this.fk(pose, [tw, ...D.kids[tw]]);
      const base = this.quat(end, Q2).clone(); // 비틀지 않았을 때 손
      const dq = base.invert().premultiply(want); // want * base^-1
      const y = V().set(0, 1, 0).applyQuaternion(this.quat(tw, Q3));
      const s = dq.x * y.x + dq.y * y.y + dq.z * y.z;
      const t = 2 * Math.atan2(s, dq.w); let ang = t > Math.PI ? t - 2 * Math.PI : t < -Math.PI ? t + 2 * Math.PI : t;
      ang = Math.max(-1.75, Math.min(1.75, ang));
      Q3.setFromAxisAngle(y, ang * 0.85);
      this.turn(pose, tw, Q3.clone());
    }
    this.setGlobal(pose, end, want);
    this.fk(pose, [end, ...D.kids[end]]);
  }
  // 스킨 행렬(텍스처)
  upload() {
    const { n, inv } = this.def, m = this.mats, { R, P } = this;
    for (let i = 0; i < n; i++) {
      const o = i * 16, x = R[i * 4], y = R[i * 4 + 1], z = R[i * 4 + 2], w = R[i * 4 + 3];
      const xx = x * (x + x), xy = x * (y + y), xz = x * (z + z), yy = y * (y + y), yz = y * (z + z), zz = z * (z + z), wx = w * (x + x), wy = w * (y + y), wz = w * (z + z);
      const a0 = 1 - yy - zz, a1 = xy + wz, a2 = xz - wy, b0 = xy - wz, b1 = 1 - xx - zz, b2 = yz + wx, c0 = xz + wy, c1 = yz - wx, c2 = 1 - xx - yy;
      const t0 = P[i * 3], t1 = P[i * 3 + 1], t2 = P[i * 3 + 2], v = inv[i];
      for (let k = 0; k < 4; k++) {
        const p0 = v[k * 4], p1 = v[k * 4 + 1], p2 = v[k * 4 + 2], p3 = v[k * 4 + 3];
        m[o + k * 4] = a0 * p0 + b0 * p1 + c0 * p2 + t0 * p3;
        m[o + k * 4 + 1] = a1 * p0 + b1 * p1 + c1 * p2 + t1 * p3;
        m[o + k * 4 + 2] = a2 * p0 + b2 * p1 + c2 * p2 + t2 * p3;
        m[o + k * 4 + 3] = p3;
      }
    }
    this.tex.needsUpdate = true;
  }
}

// SkinnedMesh가 바라는 최소한의 뼈대 모양
export class FlatSkeleton {
  constructor(solver) { this.boneTexture = solver.tex; this.boneMatrices = solver.mats; this.bones = []; this.boneInverses = []; this.frame = -1; }
  update() {}
  computeBoneTexture() { return this; }
  dispose() { this.boneTexture.dispose(); }
}
export { qmul, rot };
