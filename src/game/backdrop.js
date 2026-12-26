// 메뉴 뒤에 보이는 야구장: 첫 화면에서는 컴퓨터끼리 경기를 하고, 자리를 고를 때는 위에서 내려다보고, 내 선수 화면에서는 내 둘레를 돈다.
import { Match } from './match.js';
import { Tape } from '../sim/tape.js';
import { uv } from '../sim/base.js';
import { widen } from './stage.js';

const ez = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * t * (t * (6 * t - 15) + 10); }, mix = (a, b, k) => a + (b - a) * k, mixV = (a, b, k) => a.map((v, i) => mix(v, b[i], k)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// 투구를 보여 주는 자리들 [카메라, 보는 곳, 화각]. d: 1초에 카메라가 움직이는 만큼
const PITCH = [
  { p: [...uv(-9, -4.5), 1.5], l: [...uv(18, 3.6), 2.1], f: 38, d: [0.10, 0.05, 0] },
  { p: [...uv(24.5, -3.2), 2.1], l: [...uv(2, 0.35), 1.05], f: 24, d: [-0.12, 0.10, 0.02] },
  { p: [...uv(-5.4, 5.8), 1.05], l: [...uv(6, -1.4), 1.5], f: 44, d: [0.06, -0.12, 0.03] },
  { p: [...uv(13.5, -9.5), 1.6], l: [...uv(17.6, 0.4), 1.35], f: 30, d: [-0.05, 0.16, 0] },
];
const MAP = { u: -21.5, h: 23.5, l: 19.5, f: 55.5 };
// 세워 든 화면의 자리 지도: 높은 곳에서 보며, 홈플레이트가 b(위에서 잰 픽셀)에, 중견수가 t에 오도록 보는 각과 화각을 함께 구함
const TALL = { u: -58, h: 118 }, NEAR = Math.atan2(-TALL.h, -3 - TALL.u), FAR = Math.atan2(-TALL.h, 99 - TALL.u);
function tallMap(sway, w, h, [t, b]) {
  const mt = 1 - 2 * t / h, mb = 1 - 2 * b / h, half = (a) => (Math.tan(FAR - a) - Math.tan(NEAR - a)) / (mt - mb); let lo = NEAR - 0.8, hi = FAR; for (let i = 0; i < 30; i++) { const a = (lo + hi) / 2; if (Math.tan(FAR - a) > mt * half(a)) lo = a; else hi = a; }
  return { p: [...uv(TALL.u, sway), TALL.h], l: [...uv(TALL.u + Math.cos(lo) * 120, sway * 0.35), TALL.h + Math.sin(lo) * 120], f: 2 * Math.atan(half(lo) / widen(w / h)) * 180 / Math.PI };
}

export class Backdrop {
  constructor(game) { this.g = game; this.S = game.S; this.kind = null; this.cur = null; this.k = 1; this.drag = 0; this.shift = [0, 0]; this.want = [0, 0]; }
  // 화면 한쪽을 글이 가릴 때 장면을 옆으로 밀어 둠(화면 너비·높이의 비율)
  side(x, y = 0) { this.want = [x, y]; }
  // 세워 든 화면에서 장면을 담을 자리 [왼쪽, 위, 너비, 높이](비율). null이면 화면 전체
  pane(r) { this.box = r; if (!r) this.S.pane(null); }
  show(kind, o = {}) {
    const g = this.g, was = this.kind; this.o = o; if (kind === 'play') { if (was !== 'play') this.X = null; } else if (was !== 'map' && was !== 'me' && was !== 'plate' || o.fresh || this.cast !== (o.half || 'top')) this.lineup(o.half || 'top');
    this.kind = kind; this.t = 0; this.k = was && !o.cut ? 0 : 1; if (!was) this.shift = [...this.want]; g.mode = 'idle'; this.from = this.cur && { ...this.cur }; return this;
  }
  stop() { this.kind = null; this.cur = null; this.pane(null); this.S.shift(); this.g.marks.clear(); this.g.marks.update(1); }
  // 모두가 제자리에 선 판
  lineup(half) { const g = this.g, M = new Match({ pos: 6, level: 1, seed: 5 }); this.cast = half; M.st = { ...M.st, half, inning: 1, bases: [true, true, true] }; M.on = half === 'top' ? [6, 2, 4] : [3, 1, 7]; g.M = null; g.sit = M.sit({ wait: 1e9, order: half === 'top' ? 3 : 5, cast: { B: half === 'top' ? 3 : 5, R1: M.on[0], R2: M.on[1], R3: M.on[2] } }); g.reset(); this.S.cast.setMe(null); g.net(false); g.hud.clear(); for (let i = 0; i < 20; i++) g.play.step(1 / 30); this.S.cast.sync(0.5, this.S.cam); }
  body(tag) { const P = this.g.play; return !P ? null : tag[0] === 'U' ? P.U[tag[1]] : tag === 'B' || tag[0] === 'R' ? P.runner(tag)?.b : P.F[tag]; }

  // ── 첫 화면: 끝없이 이어지는 경기 ──
  // 다음에 보여 줄 타석을 고름. 오래 걸리므로 지금 장면이 나오는 동안 조금씩 셈해 둠
  *seekG() { for (;;) { let X; for (let i = 0; i < 6; i++) { if (!this.M || this.M.done) this.M = new Match({ auto: true, level: 1 }); X = yield* this.M.stepG(); if (X.play && (X.play.batted || Math.random() < 0.45)) break; } if (X?.play) return X; } }
  prep(ms) { if (this.ahead) return; const W = (this.W ||= this.seekG()), t = performance.now(); let x; do x = W.next(); while (!x.done && performance.now() - t < ms); if (x.done) { this.ahead = x.value; this.W = null; } }
  next() {
    const g = this.g, S = this.S; this.prep(1e9); const X = this.ahead; this.ahead = null;
    const P = X.play, L = P.log, at = (k) => L.find((e) => e.k === k)?.t, hit = at('hit'), rel = at('release') ?? P.tape[0].t, last = Math.max(rel, ...L.filter((e) => ['catch', 'out', 'safe', 'score', 'dead', 'land'].includes(e.k)).map((e) => e.t)), end = P.tape[P.tape.length - 1].t, ct = P.contactT || rel + 0.5; this.X = X; this.ct = ct; this.hitT = hit; X.t = Math.max(P.tape[0].t, rel - 1.7); X.t1 = Math.min(end, hit === undefined ? ct + 1.5 : last + 1.6); X.grab = L.find((e) => e.k === 'catch' && e.air);
    this.n = ((this.n ?? -1) + 1) % PITCH.length; this.shot = PITCH[this.n]; this.shotT = 0; this.tape = new Tape(P); g.play = P; g.sit = X.deal; S.cast.setMe(null); S.cast.bind(this.tape, { order: X.deal.order, cast: X.deal.cast }); S.fx.clear(); g.net(false); g.board(X.deal.state); this.cut = true; this.camK = null; this.from = null; this.k = 1; this.onPlay?.(X, this.M);
  }
  playFrame(dt) {
    const S = this.S, g_ = this.g; if (!this.X) this.next(); this.prep(3); const X = this.X, P = X.play, hit = this.hitT, v = X.t > this.ct - 0.16 && X.t < this.ct + 0.34 ? 0.16 : hit !== undefined && X.t > hit ? 1.15 : 0.9; X.v = X.v === undefined ? v : mix(X.v, v, 1 - Math.exp(-dt * 14)); X.t += dt * X.v; if (X.t >= X.t1) { this.next(); return this.playFrame(0); }
    this.tape.seek(X.t); S.cast.sync(dt * X.v, S.cam); S.fx.update(dt * X.v, S.cast, S.cam); g_.snd?.listen(g_, dt * X.v, X.v); this.shotT += dt; const b = S.cast.ballP; let kind = 'pitch', c; if (hit !== undefined && X.t > hit + 0.30) kind = P.primary > 6 || P.dead ? 'high' : 'low'; if (X.grab && X.t > X.grab.t - 1.1) kind = 'track';
    if (kind === 'pitch') { const q = this.shot; c = { p: q.p.map((a, i) => a + q.d[i] * this.shotT), l: q.l, f: q.f, k: 6 }; }
    else if (kind === 'high') { const d = clamp(Math.hypot(b[0], b[1]) / 90, 0, 1); c = { p: [...uv(-17, 0), 11], l: [b[0] * 0.92 + 1, b[1] * 0.92 + 1, Math.max(0.5, b[2] * 0.55)], f: 48 - d * 24, k: 5 }; }
    else if (kind === 'low') c = { p: [...uv(-14.5, 1.5), 6.4], l: [clamp(b[0], 0, 34) * 0.62 + 6.5, clamp(b[1], 0, 34) * 0.62 + 6.5, 0.6], f: 46, k: 3 };
    else { const a = S.cast.of(String(X.grab.by)), x = a ? a.x : b[0], y = a ? a.y : b[1], d = Math.hypot(x, y) || 1, s = [y / d, -x / d]; c = { p: [x - (x / d) * 9 + s[0] * 5, y - (y / d) * 9 + s[1] * 5, 2.0], l: [x, y, 1.35], f: 32, k: 6 }; }
    if (kind !== this.camK) { this.camK = kind; this.cur = null; } this.go(c, dt);
  }
  // ── 자리 지도와 내 선수 ──
  frame(dt) {
    if (!this.kind) return; dt = Math.min(dt, 0.05); this.t += dt; this.k = Math.min(1, this.k + dt / 1.05); for (const i of [0, 1]) this.shift[i] = mix(this.shift[i], this.want[i], 1 - Math.exp(-dt * 6)); const S = this.S, g = this.g;
    if (this.kind === 'play') this.playFrame(dt); else {
      g.play.step(dt); const I = this.kind === 'me' && this.body(this.o.at); if (I) I.base = 'HandsHips'; S.cast.sync(dt, S.cam); let c; if (this.kind === 'map') { const b = this.o.at && this.body(this.o.at), w = Math.sin(this.t * 0.16) * 1.4; c = { p: [...uv(MAP.u, w), MAP.h], l: [...uv(MAP.l, w * 0.35), 0], f: MAP.f }; if (S.w < S.h) c = tallMap(w, S.w, S.h, this.o.box || [S.h * 0.15, S.h * 0.5]); else if (b) { const far = Math.hypot(b.x, b.y); c.l = mixV(c.l, [b.x, b.y, 0.5], 0.22); c.p = mixV(c.p, [b.x, b.y, 6], far > 60 ? 0.16 : 0.10); } }
      else if (this.kind === 'plate') { const w = Math.sin(this.t * 0.2) * 0.8; c = { p: [...uv(-8.2, -4.2 + w), 1.7], l: [...uv(16, 3), 1.9], f: 42 }; }
      else { // 이름과 번호를 고칠 때는 등 쪽에서, 커리어에서는 앞쪽 낮은 곳에서 올려다봄
        const b = this.body(this.o.at), hero = this.o.front, a = b.yaw + (hero ? -0.62 : Math.PI - 0.45) + this.drag + Math.sin(this.t * 0.35) * 0.12, d = this.box ? 4.7 : hero ? 3.7 : 4.0; c = { p: [b.x + Math.sin(a) * d, b.y - Math.cos(a) * d, hero ? 0.78 : 1.62], l: [b.x, b.y, hero ? 1.12 : this.box ? 1.12 : 1.0], f: 34 }; }
      c.k = 5; this.go(c, dt); const b = this.kind === 'map' && this.o.at && this.body(this.o.at); g.marks.goal(b ? [b.x, b.y] : null, 1.7, '#ff8b2c'); g.marks.beam(0, b ? [b.x, b.y] : null, '#ff8b2c', 1); g.marks.update(dt);
    }
    S.park.update?.(dt); this.focus(); S.render();
  }
  // 앞 장면에서 새 장면으로 날아감
  go(c, dt) {
    const S = this.S, cam = S.cam; let q = this.cur; if (!q) q = { p: [...c.p], l: [...c.l], f: c.f }; else { const e = 1 - Math.exp(-dt * (c.k || 5)); q = { p: mixV(q.p, c.p, e), l: mixV(q.l, c.l, e), f: mix(q.f, c.f, e) }; } if (this.k < 1 && this.from) { const e = ez(this.k), d = Math.hypot(this.from.p[0] - c.p[0], this.from.p[1] - c.p[1]); q = { p: mixV(this.from.p, c.p, e), l: mixV(this.from.l, c.l, e), f: mix(this.from.f, c.f, e) }; q.p[2] += Math.sin(e * Math.PI) * Math.min(4, d * 0.08); }
    this.cur = q; cam.position.set(q.p[0], q.p[2], -q.p[1]); cam.lookAt(q.l[0], q.l[2], -q.l[1]); cam.fov = q.f; if (this.box) S.pane(this.box); else S.shift(...this.shift);
  }
  focus() { const q = this.cur; if (!q) return; const map = this.kind === 'map' || q.p[2] > 9, F = this.g.F; if (map) this.S.park.follow(F.set(q.l[0], 0, -q.l[1]), 34); else { const dx = q.l[0] - q.p[0], dy = q.l[1] - q.p[1], d = Math.hypot(dx, dy) || 1, s = Math.min(d, 9); this.S.park.follow(F.set(q.p[0] + (dx / d) * s, 0, -(q.p[1] + (dy / d) * s)), 13); } }
}
