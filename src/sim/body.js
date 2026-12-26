// 몸: 자리·방향·달리기와 지금 하는 동작(어느 동작의 몇 초인지). 그림 없이 계산만 하고, 화면의 선수(gfx/actor.js)는 이것을 그대로 따라 그린다.
// 좌표: x = 1루 쪽, y = 3루 쪽, h = 높이(m). 몸 기준 자리는 [왼쪽, 앞, 위].
import { MOVE } from '../gfx/moveinfo.js';

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const yawOf = (dx, dy) => Math.atan2(dx, -dy);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export { MOVE };

export const anchor = (name, t, mir) => { const A = MOVE[name]?.anc; if (!A) return [0, 0]; const f = clamp(t / 0.1, 0, A.length - 1), i = Math.min(A.length - 2, Math.floor(f)), k = f - i; if (A.length < 2) return A[0]; return [(A[i][0] + (A[i + 1][0] - A[i][0]) * k) * (mir ? -1 : 1), A[i][1] + (A[i + 1][1] - A[i][1]) * k]; };

export class Body {
  constructor(o = {}) {
    this.x = o.x || 0; this.y = o.y || 0; this.h = o.h || 0; this.yaw = o.yaw || 0; this.vx = 0; this.vy = 0; this.left = !!o.left; this.scale = o.scale || 1; this.base = o.base || 'Idle';
    this.vmax = o.vmax || 7; this.acc = o.acc || 9; this.act = null; this.n = 0; this.goal = null; this.eye = null; this.slide = null; this.outfit = o.outfit; this.tag = o.tag || ''; this.wz = 0; this.turned = false;
  }
  get p() { return [this.x, this.y]; }
  get speed() { return Math.hypot(this.vx, this.vy); }
  dir() { return [Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  // 몸 기준 → 경기장
  at(p, yaw = this.yaw, x = this.x, y = this.y) { const s = this.scale, fx = Math.sin(yaw), fy = -Math.cos(yaw), l = p[0] * s * (this.left ? -1 : 1), f = p[1] * s; return [x + fx * f - fy * l, y + fy * f + fx * l, (p[2] || 0) * s + this.h]; }
  // 글러브(몸 기준 g)가 경기장의 q에 오려면 몸이 있어야 할 자리
  rootFor(g, q, yaw) { const o = this.at(g, yaw, 0, 0); return [q[0] - o[0], q[1] - o[1]]; }
  place(x, y, yaw = this.yaw) { this.x = x; this.y = y; this.yaw = yaw; this.vx = this.vy = this.wz = 0; this.act = null; this.goal = null; this.slide = null; return this; }

  // 동작 시작. 앞 동작에서 옮겨 간 몸 자리를 이어받아 튀지 않게 함
  play(name, { from = 0, rate = 1, blend = 0.2, mirror = false, hold = false, keep = false, root = null, yaw, center = false, settle } = {}) {
    const m = MOVE[name]; if (!m) throw new Error('없는 동작 ' + name); const y0 = this.yaw; if (yaw !== undefined) { this.yaw = yaw; this.wz = 0; }                 // yaw: 이 동작을 할 방향(돌아서며 시작할 때 몸의 중심이 옆으로 밀리지 않게 함께 셈함). settle: 이 초를 넘기면 빨리 돌리던 동작이 제 빠르기로 돌아옴. center: 서 있다가 시작할 때도 중심을 그 자리에 둠
    if ((this.act || center) && !keep) { const a = this.act ? this.at(anchor(this.act.name, this.act.t, this.act.mirror), y0, 0, 0) : [0, 0], b = this.at(anchor(name, from, mirror), this.yaw, 0, 0); this.x += a[0] - b[0]; this.y += a[1] - b[1]; }
    this.act = { name, t: from, rate, blend, mirror, hold, dur: m.dur, keep, settle }; this.n++; this.slide = root; return this.act;
  }
  stop(blend = 0.3) { if (!this.act) return; const a = anchor(this.act.name, this.act.t, this.act.mirror), o = this.at(a, this.yaw, 0, 0); this.x += o[0]; this.y += o[1]; this.act = null; this.face = undefined; this.outBlend = blend; this.n++; this.slide = null; }
  setBase(b) { this.base = b; }
  busy(cut = 0) { return !!this.act && this.act.t < this.act.dur - cut; }

  go(x, y, o = {}) { this.goal = { x, y, v: o.v || this.vmax, near: o.near || 0, face: o.face, shuffle: o.shuffle }; return this; }
  halt() { this.goal = null; return this; }
  // 돌아섬: 서서히 빨라졌다가 다 와서는 서서히 멈춤(rate: 가장 빠를 때, rad/s)
  turn(yaw, dt, rate = 9) { const w = clamp(wrap(yaw - this.yaw) * 11, -rate, rate); this.wz += clamp(w - this.wz, -100 * dt, 100 * dt); this.yaw = wrap(this.yaw + this.wz * dt); this.turned = true; }
  // 목표까지 걸리는 시간 어림
  eta(p, v = this.vmax) { const d = dist(p, this.p); if (d < 0.05) return 0; const u = ((p[0] - this.x) * this.vx + (p[1] - this.y) * this.vy) / d; return d / v + 0.34 * (1 - Math.exp(-d / 1.4)) * clamp(1 - u / v, 0, 1.8); }

  step(dt, t) {
    const A = this.act; if (!this.turned) this.wz = 0; this.turned = false;
    if (A) { A.t += dt * A.rate; if (A.t > A.settle && A.rate > 1) A.rate = 1 + (A.rate - 1) * Math.exp(-dt * 14); if (A.t >= A.dur) { if (A.hold) A.t = A.dur; else { this.stop(0.32); } } }
    if (this.slide) { // 동작 중에 미끄러지듯 자리 맞추기(3차 곡선)
      const S = this.slide; if (S.t0 === undefined) { S.t0 = t - dt; S.x0 = this.x; S.y0 = this.y; S.v0 = [this.vx, this.vy]; S.yaw0 = this.yaw; }
      const T = Math.max(1e-3, S.t1 - S.t0), u = clamp((t - S.t0) / T, 0, 1), h0 = 2 * u ** 3 - 3 * u * u + 1, h1 = u ** 3 - 2 * u * u + u, h2 = 1 - h0, h3 = u ** 3 - u * u, ve = S.v1 || [0, 0], px = this.x, py = this.y;
      this.x = h0 * S.x0 + h1 * T * S.v0[0] + h2 * S.x + h3 * T * ve[0]; this.y = h0 * S.y0 + h1 * T * S.v0[1] + h2 * S.y + h3 * T * ve[1];
      if (dt > 0) { this.vx = (this.x - px) / dt; this.vy = (this.y - py) / dt; }
      if (S.yaw !== undefined) this.yaw = wrap(S.yaw0 + wrap(S.yaw - S.yaw0) * ss(u, 0, 1)); if (u >= 1) this.slide = null; return;
    }
    if (A && !A.keep) { // 동작 중에는 제자리(남은 빠르기만 줄어듦)
      const k = Math.exp(-dt * 9); this.vx *= k; this.vy *= k; this.x += this.vx * dt; this.y += this.vy * dt; if (this.face !== undefined) this.turn(this.face, dt, 7); return;
    }
    // 달리기
    let wx = 0, wy = 0; const G = this.goal;
    if (this.want) { wx = this.want[0]; wy = this.want[1]; }
    else if (G) { const dx = G.x - this.x, dy = G.y - this.y, d = Math.hypot(dx, dy); if (d > 0.04) { const v = Math.min(G.v, Math.sqrt(2 * 6.5 * d), d / Math.max(dt, 1e-3)); wx = (dx / d) * v; wy = (dy / d) * v; } }
    let ax = wx - this.vx, ay = wy - this.vy; const a = Math.hypot(ax, ay), lim = this.acc * dt * (a > 0 && this.vx * wx + this.vy * wy < 0 ? 1.25 : 1); if (a > lim) { ax *= lim / a; ay *= lim / a; }
    this.vx += ax; this.vy += ay; this.x += this.vx * dt; this.y += this.vy * dt;
    const v = this.speed, d = G ? Math.hypot(G.x - this.x, G.y - this.y) : 0; let yaw = null;
    if (this.want) yaw = this.wantYaw ?? null; else if (v > 1.6 && d > (G?.shuffle ?? 1.6)) yaw = yawOf(this.vx, this.vy); else if (G?.face !== undefined) yaw = G.face; else if (this.eye) yaw = yawOf(this.eye[0] - this.x, this.eye[1] - this.y);
    if (yaw !== null) this.turn(yaw, dt, this.want ? 11 : 9);
  }
}
