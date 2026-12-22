// 내 몸이 보이는 카메라. 몸을 크게 쓰는 순간(던지기, 다이빙, 미끄러지기, 스윙, 판정 동작)에 눈을 뒤로 빼서 내 동작을 보여 주고, 끝나면 다시 내 눈으로 돌아간다.
import * as THREE from 'three';
import { perimeterRadius } from '../play/field.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; }, V = () => new THREE.Vector3(), A = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), KEYS = ['b', 'r', 'u', 'f'];

export class Over {
  constructor() { this.a = V(); this.p = V(); this.w = 0; this.o = null; }
  reset(cut) { this.w = 0; this.o = null; this.y0 = undefined; this.cut = !!cut; }                           // cut: 다음 붙박이 카메라로 바로 건너뜀
  // o: { b 뒤로, r 오른쪽, u 위로(m), f 화각, k 빠져나가는 빠르기, x 돌아오는 빠르기, at 붙박이 자리 [x, y, h], l 보는 곳, y 물러나는 쪽의 반대(내다보는 각), m 올려다보는 한계, q 옆으로 도는 비율(붙박이) } 또는 null
  update(cam, actor, dt, o, look, eye) {
    const fresh = this.w < 0.003; if (!o && fresh) { this.w = 0; this.o = null; return false; }
    if (o) { const c = this.o; if (fresh || !c) this.o = { ...o }; else { const k = 1 - Math.exp(-dt * (o.s || 7)), was = KEYS.map((n) => c[n]); this.o = { ...o }; KEYS.forEach((n, i) => { this.o[n] = was[i] + (o[n] - was[i]) * k; }); } } const c = this.o;
    this.w += ((o ? 1 : 0) - this.w) * (1 - Math.exp(-dt * (o ? c.k || 9 : c.x || 6))); if (o && (this.w > 0.997 || this.cut && c.at)) this.w = 1; this.cut = false;
    // 머리는 많이 흔들리므로 골반 위의 한 자리를 붙잡고 따라감
    if (c.at) A.set(c.at[0], c.at[2], -c.at[1]); else { actor.a.bone('pelvis', A); A.y = actor.h + 1.42 * actor.a.scale; } if (fresh) this.a.copy(A); else { const k = 1 - Math.exp(-dt * 24), ky = 1 - Math.exp(-dt * 8); this.a.x += (A.x - this.a.x) * k; this.a.z += (A.z - this.a.z) * k; this.a.y += (A.y - this.a.y) * ky; }
    const L = c.l || look, a = this.a; let ty = c.y ?? eye.yaw; if (L && c.y === undefined) { const dx = L[0] - a.x, dy = L[1] + a.z; if (Math.hypot(dx, dy) > 0.9) ty = Math.atan2(dx, -dy); if (c.q) { this.y0 ??= this.y ?? ty; ty = this.y0 + wrap(ty - this.y0) * c.q; } else this.y0 = undefined; } if (fresh) this.y = c.at ? ty : eye.yaw; else this.y = wrap(this.y + wrap(ty - this.y) * (1 - Math.exp(-dt * 9))); const y = this.y + eye.dy, fx = Math.sin(y), fz = Math.cos(y);
    this.p.set(a.x - fx * c.b - fz * c.r, Math.max(0.35, a.y + c.u), a.z - fz * c.b + fx * c.r);
    { const r = Math.hypot(this.p.x, this.p.z), m = perimeterRadius(this.p.x, -this.p.z) - 0.7; if (r > m && m > 4) { this.p.x *= m / r; this.p.z *= m / r; } }          // 담장 밖으로 나가지 않음
    let yy = y, pp = -0.05; if (L) { const dx = L[0] - this.p.x, dy = L[1] + this.p.z, D = Math.hypot(dx, dy); yy = Math.atan2(dx, -dy) + eye.dy; pp = clamp(Math.atan2(L[2] - this.p.y, D), -0.9, c.m ?? 0.8); } if (fresh) { this.vy = eye.yaw + eye.dy; this.vp = c.at ? pp : eye.pit; } else { const k = 1 - Math.exp(-dt * 12); this.vy = wrap(this.vy + wrap(yy - this.vy) * k); this.vp += (pp - this.vp) * k; } if (c.at && fresh) this.vy = yy;
    E.set(clamp(this.vp + eye.dp, -1.2, 1.2) + eye.sx, this.vy + Math.PI + eye.sy, eye.roll * 0.6); Q.setFromEuler(E); const e = this.w; cam.position.lerp(this.p, e); cam.quaternion.slerp(Q, e); cam.fov += (c.f - cam.fov) * e; cam.updateProjectionMatrix(); return true;
  }
}
