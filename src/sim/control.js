// 사람이 맡은 선수: 바깥(게임 화면)이 play.input에 적어 둔 뜻을 몸의 움직임으로 바꾼다.
// input = { move: [경기장 x, y 방향, 길이 0~1] | null, base: 1~4 | 0, dive, assist: 0(쉬움)·1(보통)·2(어려움), run: 'go'|'back'|'stop'|null, slide }
import { clamp, yawOf, dist, ss } from './body.js';
import { B, BAG, STEP_AT, CUT, OVER, TAU, runTime } from './base.js';

export const freshInput = (o = {}) => ({ move: null, base: 0, dive: false, assist: 1, run: null, slide: false, easy: false, ...o });

export const Control = {
  get meF() { return this.user.F ? this.F[this.user.F] : null; },
  get meR() { return this.user.R ? this.runner(this.user.R) : null; },
  // 지금 내가 가야 할 곳(안내 표시와 도와주기에 씀)
  guideFor(f) {
    const J = f.job, b = this.ball; if (this.dead) return null; if (this.phase !== 'live') { if (this.sq && (f.no === 3 || f.no === 5) && this.user.R !== 'B') { const w = this.chargeAt(f); return dist(f.p, w) > 0.6 ? { kind: 'charge', at: w } : null; } const r = this.R.find((x) => x.steal && !x.out && x.aim > x.k * B + 6), k = r && r.k + 1; if (!k || this.cov?.[k] !== f.no) return null; const [x, y] = this.spotFor(k, f); return { kind: 'base', base: k, at: [x, y] }; }    // 도루하면 공이 오기 전에 베이스로 감
    if (f === this.holder) return null;
    if (b.mode === 'live' && !b.thrown) {
      const mine = J?.k === 'ball' || this.primary === f.no; if ((f.gT = (f.gT || 0) - 1) <= 0) { f.gT = 5; f.gC = this.intercept(f, { late: -0.05 }); if (!f.gC) f.gC = this.intercept(f, { late: -0.8 }); }
      const c = f.gC; if (c && (mine || (this.t < c.t && c.t - this.t < 0.9 && !this.F[this.primary]?.grab && dist(f.p, c.root) < 2.5))) return { kind: 'ball', at: c.root, q: c.q, t: c.t, yaw: c.yaw, air: c.air, dive: c.dive };
    }
    if (J?.k === 'base') { const [x, y] = this.spotFor(J.base, f); return { kind: 'base', base: J.base, at: [x, y] }; }
    if (J?.k === 'cut' && this.catchPlan) { const c = this.catchPlan, lead = this.R.filter((r) => !r.out && !r.done).sort((p, q) => q.s - p.s)[0], tb = BAG[lead ? clamp(Math.ceil((lead.s + 6) / B), 2, 4) : 2]; return { kind: 'cut', at: [c.q[0] + (tb[0] - c.q[0]) * 0.42, c.q[1] + (tb[1] - c.q[1]) * 0.42] }; }
    if (J?.k === 'back' && this.catchPlan) { const c = this.catchPlan, d = Math.hypot(c.q[0], c.q[1]) || 1, k = (d + 9) / d; return { kind: 'back', at: [c.q[0] * k, c.q[1] * k] }; }
    return null;
  },
  steer(f, guide, lv) { // 손짓 방향으로 달림. 쉬움·보통은 가야 할 곳 쪽으로 살짝 끌어 줌
    const m = this.input.move, l = m ? Math.hypot(m[0], m[1]) : 0; if (l < 0.12) return false;
    let dx = m[0] / l, dy = m[1] / l, v = f.vmax * Math.min(1, 0.25 + l * 0.85); this.movedAt ??= this.t;
    if (guide && lv < 2) { const gx = guide.at[0] - f.x, gy = guide.at[1] - f.y, d = Math.hypot(gx, gy), c = d > 0.05 ? (dx * gx + dy * gy) / d : 1; if (d > 0.05 && c > 0.3) { const w = (lv === 0 ? 0.95 : 0.62) * ss(c, 0.3, 0.85); dx += (gx / d - dx) * w; dy += (gy / d - dy) * w; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n; v = Math.min(v, Math.sqrt(2 * 6.5 * d) + 0.05); } }
    else if (guide && guide.kind === 'ball') { const gx = guide.at[0] - f.x, gy = guide.at[1] - f.y, d = Math.hypot(gx, gy); if (d < 2.4 && d > 0.05 && (dx * gx + dy * gy) / d > 0.6) v = Math.min(v, Math.sqrt(2 * 6.5 * d) + 0.4); }      // 어려움: 방향은 스스로, 떨어질 곳 앞에서 발을 고르는 것만 도움
    const e = this.ballAt(), fy = yawOf(e[0] - f.x, e[1] - f.y), my = yawOf(dx, dy), a = Math.abs(Math.atan2(Math.sin(my - fy), Math.cos(my - fy))); f.want = [dx * v, dy * v]; f.wantYaw = v < 3.3 && a > 0.6 ? fy : my; return true;
  },
  userField(f, dt) {
    const I = this.input, lv = I.assist, G = (this.guide = this.guideFor(f)); if (f.grab) { f.want = null; return; } if (f.act && !f.act.keep) { if (f.act.t >= (CUT[f.act.name] ?? f.act.dur) - 0.02 && (I.move || G)) f.stop(0.25); else return; }
    if (!this.steer(f, G, lv)) { if (lv === 0 && G) { f.want = null; f.go(G.at[0], G.at[1], { face: G.kind === 'ball' ? G.yaw : undefined, shuffle: 1.4 }); } else { const e = this.ballAt(); f.want = [0, 0]; f.wantYaw = yawOf(e[0] - f.x, e[1] - f.y); } }
    if (this.ball.mode === 'live' && !this.ball.thrown && !this.ball.pitched) { const ok = this.tryGrab(f, [1.15, 0.95, 0.72][lv] + (I.dive ? 1.7 : lv === 0 && G?.dive ? 1.7 : 0)); if (ok) { I.dive = false; f.want = null; } }
  },
  // 공을 가진 내 선수
  userHold(f, dt) {
    const I = this.input, cut = CUT[f.act?.name] ?? 0; this.guide = null; if (f.act && f.act.t < cut) return; this.holdT ??= this.t;
    if (I.base) {
      const k = I.base, d = dist(f.p, BAG[k]), c = this.F[this.cov?.[k]], o = this.options(f).find((x) => x.k === k), tag = o ? o.tag : false, self = !c || c === f || c.job?.k === 'ball', foot = self || (!tag && (d < 1.6 || (o && o.how === 'foot' && d < 6))); this.lastPick = { t: this.t, k, tag, m: o ? o.m : null, how: foot ? 'foot' : 'throw' };
      if (foot) { if (f.act) f.stop(0.2); f.want = null; if (tag && o && dist(o.r.b.p, f.p) < 9) f.go(o.r.b.x, o.r.b.y, { near: 0.1 }); else f.go(...STEP_AT(k), { near: 0.05 }); if (d < 0.42 && f.stepped !== k) { f.stepped = k; this.baseTouched(f, k); I.base = 0; } return; }
      this.throwTo(f, k, tag); I.base = 0; return;
    }
    if (I.move && Math.hypot(...I.move) > 0.12) { if (f.act) f.stop(0.22); this.steer(f, null, 2); for (const k of [1, 2, 3, 4]) if (dist(f.p, BAG[k]) < 0.45 && f.stepped !== k) { f.stepped = k; this.baseTouched(f, k); } }
    else { f.want = [0, 0]; const O = this.options(f).filter((o) => o.k !== undefined).sort((a, b) => b.m - a.m)[0], q = O && O.how !== 'foot' ? BAG[O.k] : null, L = this.lead_(); if (q && dist(q, f.p) > 3) f.wantYaw = yawOf(q[0] - f.x, q[1] - f.y); else if (L) f.wantYaw = yawOf(L.b.x - f.x, L.b.y - f.y); }
  },
  lead_() { return this.R.filter((r) => !r.out && !r.done && !r.box).sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || b.s - a.s)[0]; },
  // 내가 주자: 앞으로·뒤로·멈춤
  userRun(r, dt) {
    const I = this.input; if (r.out || r.done || r.sl) return; if (r.mine > 0 && r.touched >= r.mine) { r.mine = 0; if (!I.run && this.selfRun(r)) return; } const s = r.s, fwd = Math.floor((s + 0.45) / B) + 1, back = Math.ceil((s - 0.45) / B) - 1;
    if (r.id === 'B' && this.d3 && !r.go1) { r.aim = 0; if (I.run === 'go') { r.go1 = true; this.say('usergo', { base: 1, at: s }); } I.run = null; return; }                    // 낫아웃: 뛰기로 마음먹어야 뜀
    if (r.id === 'B' && r.touched < 1) { if (I.run === 'back' || I.run === 'stop') { I.run = null; r.wantTwo = false; r.mine = -1; } if (I.run === 'go') { r.wantTwo = true; I.run = null; r.mine = 2; } if (this.landed || this.d3) r.through = !(r.wantTwo && this.primary > 6); const fl = this.primary > 6 && r.wantTwo; r.round = fl; r.aim = this.batRun ? (fl ? 2 * B : B + (r.through ? OVER : 0)) : r.aim; r.touchedAt = this.t; return; }
    if (this.mustRetouch(r) && I.assist < 2) { // 도와주기: 뜬공이 잡히면 먼저 베이스로 돌아가 밟게 함
      if (I.run === 'go') { r.goNext = true; I.run = 'back'; this.say('mustback', { base: r.k }); } else if (!I.run && r.aim > r.k * B + 0.05 && this.t - this.flyT > (r.goT0 ? 0.55 : 0.12)) I.run = 'back'; }
    if (this.phase === 'live' && this.ball.mode === 'held' && this.holder?.no < 7 && !I.run && Math.abs(r.v) < 0.3 && this.onBase(r) === null && this.t - this.ball.t > 1.1 && !(this.pick && I.assist)) I.run = 'back';     // 공이 내야수 손에 있으면 베이스로 돌아가 섬
    if (r.goNext && r.retouched) { r.goNext = false; I.run = 'go'; }
    if (I.run === 'go') { r.through = false; r.over = false; r.jog = 1; r.aim = Math.min(4, r.aim > s + 0.5 && r.aim >= fwd * B - 0.1 && fwd * B - s < 11 ? fwd + 1 : fwd) * B; I.run = null; r.goT0 = this.t; r.mine = Math.round(r.aim / B); this.say('usergo', { base: Math.round(r.aim / B), at: s }); }
    else if (I.run === 'back') { r.through = false; r.aim = Math.max(r.k === 0 ? 1 : 0, back) * B; if (r.k && s <= r.k * B + 0.45) r.aim = r.k * B; I.run = null; r.mine = -1; r.jog = 1; this.say('userback', { base: Math.round(r.aim / B), at: s }); }
    else if (I.run === 'stop') { const d = (r.v * Math.abs(r.v)) / (2 * 5.8); r.aim = r.s + d; r.through = false; I.run = null; r.mine = -1; }
    { // 앞 주자가 서 있는 베이스로 달려가면 그 앞에서 돌아섬(한 베이스에는 한 명만)
      const a = this.aheadOf(r), k = this.goal(r); if (a && k >= a.k && a.k > r.k && !this.forced(r) && Math.abs(a.q.v) < 1.5 && Math.abs(a.q.s - a.k * B) < 5 && a.k * B - r.s < 6.5) { r.aim = (a.k - 1) * B; this.say('occupied', { who: r.id, base: a.k }); } }
    r.wantSlide = I.slide === null ? undefined : I.slide || undefined;
  },
};
export { runTime, TAU };
