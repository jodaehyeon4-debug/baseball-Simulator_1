// 1인칭 눈: 내 선수의 눈 자리에 카메라를 두고, 공(또는 봐야 할 곳)을 부드럽게 따라 본다. 손가락·마우스로 둘러볼 수도 있다.
import * as THREE from 'three';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

export class Eye {
  constructor() { this.yaw = 0; this.pit = 0; this.dy = 0; this.dp = 0; this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.at = new THREE.Vector3(); this.fresh = true; this.shake = 0; this.fov = 58; this.sx = this.sy = 0; this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.roll = 0; }
  reset(yaw, pit = -0.05) { this.fresh = true; if (yaw !== undefined) this.yaw = yaw; this.pit = pit; this.dy = this.dp = 0; return this; }
  // 손으로 둘러보기(라디안)
  drag(dx, dy) { this.dy = clamp(this.dy + dx, -1.9, 1.9); this.dp = clamp(this.dp + dy, -1.0, 1.0); this.free = 1.2; }
  // 고개를 돌리는 빠르기까지 이어지게 따라감(한순간에 홱 돌지 않음). d: 봐야 할 곳에서 벗어난 각. 이번에 돌 각을 돌려줌
  turn(n, d, rate, max, dt) { const w = rate * 2, e = Math.exp(-w * dt), v = this[n] || 0, j = v + w * d, x = (d + j * dt) * e - d, m = max * dt; if (Math.abs(x) > m) { this[n] = Math.sign(x) * max; return Math.sign(x) * m; } this[n] = e * (v - w * j * dt); return x; }
  // look: 봐야 할 곳 [x, y, h] 또는 null(몸이 보는 쪽)
  update(cam, actor, dt, { look = null, fov = 58, rate = 9, max = 7, min = -1.28, up = 1.2, hold = true, back = 0 } = {}) {
    const a = actor.a, q = a.bone('eye_l', this.v).clone().add(a.bone('eye_r', this.v)).multiplyScalar(0.5);
    // 고개의 잔떨림은 줄이고 몸의 움직임만 남김
    if (this.fresh) this.p.copy(q); else { const k = 1 - Math.exp(-dt * 26), kh = 1 - Math.exp(-dt * 60); this.p.x += (q.x - this.p.x) * kh; this.p.z += (q.z - this.p.z) * kh; this.p.y += (q.y - this.p.y) * k; if (this.p.distanceTo(q) > 0.5) this.p.copy(q); }
    let ty = actor.yaw, tp = -0.06; if (look) { const dx = look[0] - this.p.x, dy = look[1] + this.p.z, dh = look[2] - this.p.y, D = Math.hypot(dx, dy); if (D > 0.55) ty = Math.atan2(dx, -dy); else ty = this.yaw; tp = clamp(Math.atan2(dh, Math.max(D, 0.3)), min, up); }
    if (this.fresh) { this.yaw = ty; this.pit = tp; this.wy = this.wp = 0; this.fresh = false; this.fov = fov; } else if (dt > 0) { this.yaw = wrap(this.yaw + this.turn('wy', wrap(this.yaw - ty), rate, max, dt)); this.pit += this.turn('wp', this.pit - tp, rate, max, dt); }
    if (this.free > 0) this.free -= dt; else if (!hold || look) { const k = Math.exp(-dt * 3); this.dy *= k; this.dp *= k; }
    const y = this.yaw + this.dy, p = clamp(this.pit + this.dp, -1.25, 1.25), side = (-Math.cos(this.yaw) * actor.vx - Math.sin(this.yaw) * actor.vy); this.roll += (clamp(side * 0.004, -0.03, 0.03) - this.roll) * (1 - Math.exp(-dt * 5));
    let sx = 0, sy = 0; if (this.shake > 0.001) { this.shake *= Math.exp(-dt * 9); sx = (Math.random() - 0.5) * this.shake * 0.05; sy = (Math.random() - 0.5) * this.shake * 0.05; } this.sx = sx; this.sy = sy;
    // 방향: 카메라는 −Z를 보므로 y축 둘레로 (yaw + 180°)
    this.e.set(p + sx, y + Math.PI + sy, this.roll); cam.quaternion.setFromEuler(this.e); cam.position.copy(this.p); const f = this.v.set(0, 0, -1).applyQuaternion(cam.quaternion); this.back = this.fresh ? back : (this.back || 0) + (back - (this.back || 0)) * (1 - Math.exp(-dt * 9)); const e = 0.05 - this.back; cam.position.x += f.x * e; cam.position.z += f.z * e; cam.position.y += 0.02 - f.y * this.back;
    this.fov += (fov - this.fov) * (1 - Math.exp(-dt * 6)); if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); } if (actor.fp) actor.fp.yaw = y; return this;
  }
  // 지금 보는 방향(경기장 좌표 단위 벡터)
  dir() { const y = this.yaw + this.dy; return [Math.sin(y), -Math.cos(y)]; }
}
