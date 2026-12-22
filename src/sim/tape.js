// 다시 보기: 플레이하는 동안 몸과 공을 적어 두었다가, 어느 때로든 되감아 느리게 다시 보여 준다.
import { sampleAt } from '../play/physics.js';
import { Body } from './body.js';
const wrap = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

export function tapeFrame(P) {
  const rec = (b, o) => { const a = b.act; return [b.x, b.y, b.h, b.yaw, b.vx + (b.wx || 0), b.vy + (b.wy || 0), b.n, a ? a.name : '', a ? a.t : 0, a ? a.rate : 1, a ? a.blend : 0, a ? a.mirror : false, b.base, b.left, b.outfit, b.outBlend || 0.3, b.grab || null, o]; };
  const f = []; for (const n in P.F) f.push(rec(P.F[n])); for (const r of P.R) f.push(rec(r.b, r.box)); for (const k in P.U) f.push(rec(P.U[k]));
  return { t: P.t, f, b: P.ball, h: P.holder ? P.holder.tag : null };
}

// Play처럼 생긴 재생기: Cast.bind(tape)로 그대로 붙일 수 있다.
export class Tape {
  constructor(play) {
    this.src = play; this.state = play.state; this.L = play.tape; this.t0 = this.L[0]?.t || 0; this.t1 = this.L[this.L.length - 1]?.t || 0; this.log = play.log; this.F = {}; this.R = []; this.U = {}; this.t = this.t0; this.i = 0;
    const mk = (b) => new Body({ tag: b.tag, left: b.left, base: b.base, outfit: b.outfit, scale: b.scale }); for (const n in play.F) { this.F[n] = mk(play.F[n]); this.F[n].no = +n; } for (const r of play.R) this.R.push({ id: r.id, k: r.k, b: mk(r.b), box: false }); for (const k in play.U) this.U[k] = mk(play.U[k]);
    this.all = [...Object.values(this.F), ...this.R.map((r) => r.b), ...Object.values(this.U)]; this.ball = { mode: 'held' }; this.seek(this.t0);
  }
  seek(t) {
    const L = this.L; t = Math.max(this.t0, Math.min(this.t1, t)); let lo = 0, hi = L.length - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (L[m].t <= t) lo = m; else hi = m; } const A = L[lo], C = L[Math.min(hi, L.length - 1)], w = C.t > A.t ? Math.min(1, Math.max(0, (t - A.t) / (C.t - A.t))) : 0; this.t = t;
    for (let i = 0; i < this.all.length; i++) {
      const b = this.all[i], a = A.f[i], c = C.f[i], s = a[6] === c[6]; if (!a) continue; b.x = a[0] + (c[0] - a[0]) * (s ? w : 0); b.y = a[1] + (c[1] - a[1]) * (s ? w : 0); b.h = a[2] + (c[2] - a[2]) * w; b.yaw = a[3] + wrap(c[3] - a[3]) * w; b.vx = a[4]; b.vy = a[5]; b.n = a[6]; b.act = a[7] ? { name: a[7], t: s ? a[8] + (c[8] - a[8]) * w : a[8], rate: 0, blend: a[10], mirror: a[11] } : null; b.base = a[12]; b.left = a[13]; b.outfit = a[14]; b.outBlend = a[15]; b.grab = a[16];
    }
    for (let i = 0; i < this.R.length; i++) this.R[i].box = !!A.f[Object.keys(this.F).length + i]?.[17]; this.ball = A.b; this.holder = A.h ? this.all.find((b) => b.tag === A.h) : null; return this;
  }
  ballAt(t = this.t) { const b = this.ball; if (b.mode === 'live') { const s = sampleAt(b.tr, t - b.t0); return [s.x, s.y, s.h]; } return this.holder ? this.holder.at([0.05, 0.35, 1.05]) : [0, 0, 0]; }
}
