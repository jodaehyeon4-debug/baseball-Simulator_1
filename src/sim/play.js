// 플레이 하나를 처음부터 끝까지 굴리는 시뮬레이터: 투구 → 타구 → 수비 → 송구 → 주루 → 판정.
// 그림 없이 돌아가므로 Node에서 수천 번 돌려 검사할 수 있다. 사람이 맡은 선수(user)만 바깥의 조종을 따르고 나머지는 스스로 움직인다.
import * as R from '../rules.js';
import { simulate, sampleAt, launch } from '../play/physics.js';
import { FIELD_POS } from '../play/plan.js';
import { Body, MOVE, clamp, ss, wrap, yawOf, dist } from './body.js';
import { beyond } from '../play/stands.js';
import { aimThrow, lobThrow } from './aim.js';
import { groundH } from './ground.js';
import { B, S2, MX, uv, BAG, STEP_AT, FV, ARM, TAU, VR, VB, CUT, EDGE, RC, INTO, REST, rng, pathAt, fly, runTime } from './base.js';
import { Pitching } from './pitching.js';
import { Umpires } from './umpire.js';
import { Control, freshInput } from './control.js';
import { tapeFrame } from './tape.js';
import { clearSpot } from './space.js';

export { B, uv, BAG, NAME, BASE_KO, pathAt, fly, runTime, rng } from './base.js';
const carryOn = (tr) => { const E = tr?.events; if (E && (E.overFence || E.outOfPlay || E.hitPole)) beyond(tr); };                         // 담장이나 그물을 넘은 공은 관중석까지 계속 날아감

const w0 = (P) => P.t - (P.hitT ?? P.t);
export class Play {
  constructor(o = {}) {
    this.o = o = { ...o, drop: o.drop && { ...o.drop }, wild: o.wild && { ...o.wild } }; this.t = 0; this.r = rng(o.seed || 7); this.state = R.newGame(o.state || {}); this.state.bases = this.state.bases.map(Boolean); this.phase = 'set'; this.log = []; this.ev = []; this.calls = []; this.outs = this.state.outs; this.retired = []; this.result = null; this.user = o.user || {};
    const st = this.state, F = (this.F = {}), hold1 = st.bases[0] && !st.bases[1], dp = st.bases[0] && st.outs < 2, POS = { ...FIELD_POS, 1: uv(18.36, 0), 2: uv(-1.02, 0), ...(hold1 ? { 3: [26.82, -0.05] } : {}), ...(dp ? { 4: [31.0, 18.4], 6: [18.4, 31.0] } : {}), ...(o.pos || {}) }; this.POS = POS;
    for (let n = 1; n <= 9; n++) { const [x, y] = POS[n]; F[n] = new Body({ x, y, vmax: FV[n] * (o.fast || 1), base: n === 2 ? 'CatchSet' : n > 6 ? 'ReadyOF' : 'Ready', left: !!o.lefty?.[n], tag: String(n), yaw: yawOf(-x, -y) }); F[n].no = n; F[n].h = groundH(x, y); F[n].arm = ARM[n] * (o.arm || 1); }
    if (hold1 && !o.pos?.[3]) { const m = POS[1]; this.hold1 = true; F[3].base = 'Target'; F[3].yaw = yawOf(m[0] - F[3].x, m[1] - F[3].y); }                    // 1루 주자를 묶어 두려고 베이스에 붙어 서서 견제구를 기다림
    F[1].yaw = yawOf(...uv(-1, 0)); F[1].base = 'Hold_' + (o.form || 'Pitch_A'); F[2].yaw = yawOf(...uv(1, 0));
    this.R = []; for (let k = 3; k >= 1; k--) if (st.bases[k - 1]) { const r = this.newRunner(k); r.lead = o.lead?.[k] ?? { 1: 3.3, 2: 4.6, 3: 2.6 }[k]; r.s = k * B + r.lead; r.aim = r.s; this.putRunner(r); r.b.yaw = yawOf(MX - r.b.x, MX - r.b.y); r.b.base = 'Lead'; this.R.push(r); }
    this.ball = { mode: 'held', by: 1, t: 0 }; this.holder = F[1]; this.fair = null; this.hitT = null; this.flyCaught = false; this.landed = false; this.touchT = null; this.dead = null; this.batRun = false; this.idle = 0; this.input = freshInput(o.input); this.kind = null; this.races = [];
    this.umps(); this.tape = o.tape === false ? null : [];
  }
  newRunner(k) { const id = k ? 'R' + k : 'B', b = new Body({ base: k ? 'Idle' : 'Swing', tag: id, outfit: 'runner' }), r = { id, k, b, s: k * B, v: 0, vmax: this.o.speed?.[id] || (k ? VR : VB), aim: k * B, o: k ? 0.12 : 0, turn: 0, set: k, slip: [0, 0], touched: k, out: false, done: false, off: null, sl: null, lead: 0, think: 0 }; if (k) { this.putRunner(r); b.yaw = yawOf(...[MX - b.x, MX - b.y]); } return r; }
  runner(id) { return this.R.find((r) => r.id === id); }
  say(k, o = {}) { const e = { t: this.t, k, ...o }; if (this.rest) return e; this.log.push(e); this.officiate(e); this.onEvent?.(e); return e; }

  setBatter(left = false, clip = 'Swing_A') { // 타석: 방망이 가운데가 홈플레이트 위 공 자리에 오도록 섬
    const r = this.newRunner(0), b = r.b, m = MOVE[clip]; b.left = left; b.outfit = 'batter'; b.base = 'Stance_' + clip.slice(6); b.yaw = yawOf(...uv(0, left ? -1 : 1)); const q = b.rootFor([m.bat[0], m.bat[1]], uv(0.30, left ? 0.02 : -0.02), b.yaw); b.x = q[0]; b.y = q[1]; b.home = q; r.box = true; this.R.push(r); this.batter = r; this.swingClip = clip; const u = this.U[0], q0 = uv(-2.35, left ? 0.30 : -0.30); u.x = q0[0]; u.y = q0[1]; return r;
  }
  // 타구: hit { speed, angle, spray, rpm, sideSpin }
  hit(h, from) {
    const p = from || this.pt?.to || [...uv(0.3, 0), 0.85], L = launch({ ...h, from: p }), tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 11 }); this.phase = 'live'; this.batted = true; this.hitT = this.t; this.h = h; this.F[2].base = 'Ready'; this.F[2].shiftTo = null; this.hitTr = tr; this.live(tr); this.ball.batted = true; this.batRun = true; this.landed = false; this.touchT = null; this.fair = null; this.touchBy = null;
    if (this.o.derby) { this.batRun = false; for (const n in this.F) { const f = this.F[n]; f.job = f.grab = null; f.coverAt = 0; } this.primary = 0; this.say('hit', { hit: h }); return this; }                 // 타격 연습: 아무도 뛰지 않음
    const b = this.batter; if (b) { b.box = false; b.goT = this.t + (b.b.left ? 0.30 : 0.38); b.aim = B + 5; b.through = true; }
    for (const n in this.F) { const f = this.F[n]; f.readyAt = this.t + (n > 6 ? 0.42 : 0.26) + this.r() * 0.05; f.job = null; f.grab = null; f.coverAt = 0; } this.say('hit', { hit: h }); this.assign(); this.runnersThink(true); return this;
  }
  live(tr, by = null) { this.ball = { mode: 'live', tr, t0: this.t, by, ev: {} }; this.holder = null; return this.ball; }
  ballAt(t = this.t) { const b = this.ball; if (b.mode === 'live') { const s = sampleAt(b.tr, t - b.t0); return [s.x, s.y, s.h]; } if (b.mode === 'held') { const f = this.holder; return f.at([0.05, 0.35, 1.05]); } return b.p || [0, 0, 0]; }
  vel(t = this.t) { const a = this.ballAt(t), b = this.ballAt(t + 0.03); return [(b[0] - a[0]) / 0.03, (b[1] - a[1]) / 0.03, (b[2] - a[2]) / 0.03]; }

  // ── 수비 ──
  // 공의 높이에 맞는 잡는 동작
  clipFor(h, lat = 0) { if (h < 0.62) return lat > 0.36 ? 'FieldFH' : lat < -0.34 ? 'FieldBH' : 'Field'; return h < 1.62 ? 'Receive' : h < 2.32 ? 'CatchHigh' : 'JumpCatch'; }
  // 이 선수가 공을 가장 빨리 잡을 수 있는 곳
  intercept(f, { late = 0, air = null } = {}) {
    const b = this.ball; if (b.mode !== 'live') return null; const tb = this.t - b.t0, tr = b.tr, E = tr.events, react = Math.max(0, (f.readyAt || 0) - this.t), land = E.firstLand?.t ?? 1e9, stop = E.overFence?.t ?? E.outOfPlay?.t ?? 1e9; const far = this.user.F === f.no && !this.auto ? 0.46 : f.no > 6 ? 0.22 : 0.34; let dive = null, jump = null; // far: 몸을 날려서 버는 시간
    for (let s = tb + 0.1; s < tr.end.t + 6; s += 1 / 30) {
      if (s >= stop) break; const q = s <= tr.end.t ? sampleAt(tr, s) : tr.end; if (q.h > 2.62) continue; const bounced = s > land; if (air === true && bounced) break; if (air === false && !bounced) continue;
      const v = s < tr.end.t - 0.05 ? sampleAt(tr, s + 0.04) : null, vx = v ? (v.x - q.x) / 0.04 : 0, vy = v ? (v.y - q.y) / 0.04 : 0, sp = Math.hypot(vx, vy), clip = this.clipFor(q.h), g = MOVE[clip].glove, yaw = !bounced && q.h > 1.6 ? yawOf(-q.x, -q.y) : sp > 1.5 ? yawOf(-vx, -vy) : yawOf(q.x - f.x, q.y - f.y);
      const root = f.rootFor([g[0], g[1]], [q.x, q.y], yaw), need = react + f.eta(root), slack = s - tb - need;
      if (slack >= late) { const R_ = { t: this.t + s - tb, q: [q.x, q.y, q.h], clip, root, yaw, air: !bounced, slack, sp }; if (clip !== 'JumpCatch') return dive && R_.t - dive.t > 0.9 ? dive : R_; jump ||= R_; continue; } // 뛰어서 잡기는 다른 수가 없을 때만
      if (s - tb - (react + Math.max(0, f.eta(root) - far)) >= 0 && !dive && q.h < 1.25 && dist(root, f.p) > 1.6) dive = { t: this.t + s - tb, q: [q.x, q.y, q.h], clip: 'Dive', root, yaw, air: !bounced, slack, sp, dive: true };
    }
    return jump || dive;
  }
  // 사람이 맡은 수비수가 한참 가만히 서 있나(그러면 그 선수는 빼고 할 일을 나눔)
  idleMe() { const p = this.user.F && !this.auto ? this.F[this.user.F] : null; if (!p || this.hitT === null) return 0; if (p.speed > 1.2 || p.gC && dist(p.p, p.gC.root) < 1.7 || this.ball.mode !== 'live') this.movedT = this.t; return p.speed <= 1.2 && this.t - Math.max(this.movedT ?? 0, this.hitT) > 2.0 ? p.no : 0; }
  assign(skip = this.idleMe()) { // 누가 잡고 누가 어느 베이스를 지키나
    const F = this.F, tr = this.ball.tr, land = tr.events.firstLand, far = land ? Math.hypot(land.x, land.y) : 99, end = tr.end, side = (land && far > 30 ? land.x - land.y : end.x - end.y) > 0; let P = null; const L = [];
    // 뜬공은 가까운 선수가, 비슷하면 앞으로 달려오는 외야수나 유격수가 잡음
    for (let n = 1; n <= 9; n++) { const c = n === skip ? null : this.intercept(F[n]); if (!c) continue; let cost = c.t - this.t; if (n === 1) cost += 0.3; if (n === 2) cost += Math.hypot(c.q[0], c.q[1]) < 14 ? 0.25 : 3; if (c.dive) cost += 0.8; if (n < 7 && c.air && Math.hypot(...c.q) > 48) cost += 0.7; if (c.air) cost += dist(c.root, F[n].p) * 0.05 - (n >= 7 ? 0.35 : n === 6 ? 0.1 : 0); L.push([cost, n, c]); }
    L.sort((a, b) => a[0] - b[0]); if (this.o.by) { const i = L.findIndex((l) => l[1] === this.o.by); if (i > 0) L.unshift(...L.splice(i, 1)); } if (!L.length) return; P = L[0][1]; this.primary = P; const out = P > 6, J = (n, j) => { if (n !== P) F[n].job = j; }, cov = {};
    F[P].job = { k: 'ball', c: L[0][2] }; this.catchPlan = L[0][2];
    cov[1] = P === 3 ? 1 : 3; cov[2] = P === 6 || (P !== 4 && (out ? !side : side) && P !== 5 && !(P === 1 && !side)) ? 4 : 6; if (P === 4) cov[2] = 6; if (P === 5 || P === 1 || P === 2) cov[2] = side ? 6 : 4; if (out) cov[2] = side ? 6 : 4;
    cov[3] = P === 5 ? (cov[2] === 6 ? 1 : 6) : 5; cov[4] = P === 2 ? 1 : 2; if (cov[1] === 1 && cov[4] === 1) cov[4] = 3; this.cov = cov;
    for (const k of [1, 2, 3, 4]) J(cov[k], { k: 'base', base: k });
    const cut = out ? (cov[2] === 6 ? 4 : 6) : null; this.cut = cut; if (cut) J(cut, { k: 'cut' });
    for (let n = 1; n <= 9; n++) if (n !== P && (!F[n].job || (F[n].job.k === 'ball'))) F[n].job = { k: n > 6 ? 'back' : n === 1 ? 'pback' : 'back2' };
  }
  chase(dt) { // 맡은 선수가 공을 놓쳤거나 더 빨리 잡을 선수가 있으면 할 일을 다시 나눔
    const b = this.ball, p = this.F[this.primary]; if (this.phase !== 'live' || this.dead || b.mode !== 'live' || b.pitched || (b.thrown && !b.wild) || !p || (this.chT = (this.chT || 0) - dt) > 0) return; this.chT = 0.2; if (p.grab || this.t < (p.readyAt || 0) || p.act && !p.act.keep && p.act.t < p.act.dur - 0.1) return;
    const idle = this.idleMe(); if (idle === p.no) { this.assign(idle); this.runnersThink(false); return; }                                    // 사람이 가만히 있으면 다른 선수가 대신 주우러 감
    const c = this.intercept(p, { late: -0.05 }); if (c && c.t - this.t < 1.1) return; let q = null; for (const n in this.F) if (+n !== p.no && +n !== idle) { const x = this.intercept(this.F[n]); if (x && (!q || x.t < q.t)) q = x; } if (q && (!c || c.t > q.t + 0.7)) { this.assign(); this.runnersThink(false); }
  }
  busyBase(k) { return this.R.some((r) => !r.out && !r.done && this.onBase(r) === k); }
  // 가만히 있을 때의 자세: 공을 쥐면 던질 준비, 베이스에서는 글러브를 들고 기다림, 할 일이 없으면 편하게 섬
  stand(f) {
    if (f.act || this.phase !== 'live') return; const n = f.no, J = f.job, w = this.t - (this.hitT ?? this.t); let b = n > 6 ? 'ReadyOF' : 'Ready';
    if (f === this.holder) b = 'Set'; else if (this.ball.mode === 'live' && this.ball.batted && !this.landed && f.speed < 2.6 && (J?.k === 'ball' && J.c?.air && dist(f.p, J.c.root) < 1.6 || this.user.F === n && !this.auto && this.guide?.air && dist(f.p, this.guide.at) < 1.8)) b = 'TrackFly'; else if (J?.k === 'base' && J.base && w > 0.45 && f.speed < 0.8 && dist(f.p, BAG[J.base]) < 1.4 && this.due(J.base)) b = 'Target'; else if (w > 0.9 && !f.grab && (J?.k === 'rest' || this.primary !== n && J?.k !== 'ball') || this.dead) b = 'Idle'; f.base = b;
  }
  // 플레이가 끝나면 베이스에 선 주자와 몸이 겹치지 않게 한 걸음 물러남
  giveRoom(f, me) {
    if (me || f.grab || f.throwing || f.act && f.act.t < (CUT[f.act.name] ?? 0) + 0.25) return; const r = this.R.find((r) => !r.done && dist(r.b.p, f.p) < 0.86); if (!r) return;
    const dx = f.x - r.b.x, dy = f.y - r.b.y, d = Math.hypot(dx, dy) || 1; if (f.act) f.stop(0.34); f.go(f.x + dx / d * 0.75, f.y + dy / d * 0.75, { v: 1.5, face: yawOf(-dx, -dy), shuffle: 9 });
  }
  due(k) { const h = this.holder?.throwing; return this.ball.thrown && this.ball.k === k || h?.k === k || this.R.some((r) => !r.out && !r.done && !r.box && (this.heading(r) === k && r.touched < k && k * B - r.s < 40 || this.mustRetouch(r) && r.k === k)); }        // 그 베이스로 공이 올 만한 일이 있나
  fielderThink(f, dt) {
    const n = f.no, J = f.job, me = this.user.F === n; f.eye = f !== this.holder ? this.ballAt() : this.phase === 'live' || this.dead ? null : [0, 0]; if (me && !this.auto && !this.dead && n > 2 && (this.phase === 'windup' || this.phase === 'flight') && (this.sq && (n === 3 || n === 5) || this.R.some((r) => r.steal && r.aim > r.k * B + 6))) { this.userField(f, dt); return; } if (this.phase === 'over') this.giveRoom(f, me); if (this.phase !== 'live' || this.t < (f.readyAt || 0) || this.dead) return; if (f.act?.hold && !f.throwing && f.act.t >= f.act.dur - 0.02) f.stop(0.35); if (this.stepOff(f, me)) return; if (f.grab || f.throwing || f.busy(0.02) && f !== this.holder) return;
    if (f === this.holder) return this.holdThink(f, dt, me);
    if (me && !this.auto) { this.userField(f, dt); return; } if (!J) return;
    if (J.k === 'ball') {
      if ((f.re = (f.re || 0) - dt) <= 0) { f.re = 0.12; const c = this.intercept(f, { late: f.job.c?.dive ? 0 : -0.02 }); if (c) { J.c = c; this.catchPlan = c; } }
      const c = J.c; if (c) f.go(c.root[0], c.root[1], { face: c.yaw, shuffle: 1.4 }); if (this.ball.mode === 'live' && !this.ball.thrown && !this.ball.pitched) this.tryGrab(f, c?.dive ? 2.6 : 0.62); return;
    }
    if (J.k === 'base') { const [x, y] = this.spotFor(J.base, f), h = n === 2 && J.base === 4 && this.runner('B'); if (h && !h.out && w0(this) < 1.3 && dist(h.b.p, f.p) < 2.4) { f.halt(); return; } f.go(x, y, { shuffle: 1.2 }); }                 // 포수는 타자가 뛰어나간 다음에 홈 앞으로 나옴
    else if (J.k === 'cut') { const c = this.catchPlan; if (c) { const lead = this.R.filter((r) => !r.out && !r.done).sort((a, b) => b.s - a.s)[0], tb = BAG[lead ? clamp(Math.ceil((lead.s + 6) / B), 2, 4) : 2], k = clamp(26 / Math.max(30, dist(c.q, tb)), 0.25, 0.6); f.go(c.q[0] + (tb[0] - c.q[0]) * (1 - k) * 0.62, c.q[1] + (tb[1] - c.q[1]) * (1 - k) * 0.62, {}); } }
    else if (J.k === 'back') { const c = this.catchPlan; if (c) { const d = Math.hypot(c.q[0], c.q[1]), k = (d + 9) / d, w = n === 8 ? 0.7 : 0.55, h = this.POS[n]; f.go(h[0] + (c.q[0] * k - h[0]) * w, h[1] + (c.q[1] * k - h[1]) * w, { v: f.vmax * 0.75 }); } }
    else if (J.k === 'pback') { // 투수의 뒷받침: 홈으로 올 공이면 1루 쪽 파울 지역으로 돌아서 포수 뒤, 송구 길의 연장선에 섬(홈의 접전과 주심의 눈앞을 지나지 않음)
      if (this.R.some((r) => r.k >= 2 && !r.out && !r.done)) { const u = (f.x + f.y) * S2, v = (f.x - f.y) * S2, c = this.catchPlan?.q || this.ballAt(), d = Math.hypot(c[0], c[1]) || 1, q = u > 1.2 && !J.turned ? uv(-0.5, 6.4) : uv(-8.6, clamp((-(c[0] - c[1]) * S2 / d) * 8.6, -1.5, 4.5)); if (u <= 1.2 || v > 5 && u < 3) J.turned = true; f.go(q[0], q[1], { v: 5.6 }); } else f.go(B * 0.5, -3, { v: 5 }); }
    if (this.ball.mode === 'live' && !this.ball.thrown && !this.ball.pitched && this.t - this.ball.t0 > 0.15) this.tryGrab(f, 0.5);                 // 지나가던 공이 닿으면 잡음
  }
  crowded(k) { if (this.phase !== 'live' || this.ball.thrown && this.ball.k === k || this.holder?.throwing?.k === k) return null; return this.R.find((r) => !r.out && !r.done && !r.box && (Math.abs(r.s - k * B) < 5.5 && (Math.abs(r.aim - k * B) < 1.5 || k === 1 && r.through && r.s < B + 0.5) || r.aim > k * B && r.v > 2 && r.s < k * B + 0.4 && k * B - r.s < 9)); }        // 던질 공이 없는데 주자가 들어오거나 지나가면 베이스를 비켜 줌
  // 주자가 그 베이스를 지나는 길
  lane(r, k) { const b = BAG[k], L = [r.b.p, b]; if (r.aim > k * B + 1.5 || r.through && k === 1) L.push(k === 1 && r.through ? [b[0] + 5, b[1] - 0.4] : k === 4 ? [0, -4] : pathAt(k * B + 5).p); return L; }
  // 공을 쥔 동료나 내가 이미 그 베이스에 있나(있으면 두어 걸음 떨어져 섬)
  mate(k, f) { const b = BAG[k]; return Object.values(this.F).find((o) => o !== f && (o === this.holder || o.throwing || this.user.F === o.no && !this.auto) && (dist(o.p, b) < 1.4 || o === this.holder && o.goal && Math.hypot(o.goal.x - b[0], o.goal.y - b[1]) < 1.0 && dist(o.p, b) < dist(f.p, b) + 1)); }
  inner(a) { const x = -Math.cos(a) - 0.12, y = Math.sin(a) + 1.05, n = Math.hypot(x, y); return [x / n, y / n]; }                     // 1루에서 설 쪽: 공이 오는 쪽(a, 홈 쪽이 0)과 안쪽 모서리의 가운데
  spotFor(k, f) { // 베이스를 지킬 때 설 자리(공이 오는 쪽 모서리)
    const q = this.ballAt(), b = BAG[k], d = dist(q, b) || 1, u = [(q[0] - b[0]) / d, (q[1] - b[1]) / d]; const r = this.crowded(k); if (r) { const c = clearSpot(b, f.p, this.lane(r, k), { home: uv(18.4, 0), keep: f.aside?.k === k ? f.aside.i : -1 }); f.aside = { k, i: c.i }; return c.q; } if (f.aside) f.aside = null; const o = this.mate(k, f); if (o) { const w = [f.x - b[0], f.y - b[1]], l = Math.hypot(...w) || 1; return [b[0] + w[0] / l * 2.1, b[1] + w[1] / l * 2.1]; } if (k === 4) return [b[0] + 0.55 * S2 + 0.25, b[1] + 0.55 * S2 - 0.1]; if (k === 1) { const v = this.inner(clamp(Math.atan2(u[1], -u[0]), 0.5, 2.3)); return [b[0] + v[0] * 0.34, b[1] + v[1] * 0.34]; } return [b[0] + u[0] * 0.30, b[1] + u[1] * 0.30];
  }
  // 손 닿는 곳을 지날 공이면 잡는 동작 시작
  tryGrab(f, reach, o = {}) {
    const b = this.ball, tb = this.t - b.t0, tr = b.tr; if (f.grab || b.by === f && tb < 0.5) return false; let best = null; const E = tr.events, land = E.firstLand?.t ?? 1e9;
    for (let s = tb + 0.06; s < tb + 0.52; s += 1 / 60) {
      const q = s <= tr.end.t ? sampleAt(tr, s) : tr.end; if (q.h > 2.66) continue; const w = s - tb, k = Math.min(w, 0.28), px = f.x + f.vx * k * 0.8, py = f.y + f.vy * k * 0.8, v = sampleAt(tr, Math.min(tr.end.t, s + 0.03)), vx = v.x - q.x, vy = v.y - q.y, mv = Math.hypot(vx, vy) > 0.02;
      const yaw = f.speed > 3.2 && q.h > 0.62 && !o.still ? f.yaw : mv ? yawOf(-vx, -vy) : yawOf(q.x - f.x, q.y - f.y), dx = q.x - px, dy = q.y - py, lat = (Math.cos(yaw) * dx + Math.sin(yaw) * dy) * (f.left ? -1 : 1), clip = this.clipFor(q.h, lat), g = MOVE[clip].glove, root = f.rootFor([g[0], g[1]], [q.x, q.y], yaw), e = Math.hypot(root[0] - px, root[1] - py), c = e + w * 0.25 + Math.max(0, 0.29 - w) * (mv ? 0.5 : 2.4) + (q.h > 2.32 ? 0.7 : q.h > 2.15 ? 0.15 : 0);
      if (!best || c < best.c) best = { c, e, s, q: [q.x, q.y, q.h], clip, root, yaw, w, air: s < land };
    }
    if (!best) return false; let { e, w, clip, root, q, yaw } = best;
    if (e > reach) { return false; }
    if (e > 0.95) { if (q[2] > 1.15 || w > MOVE.Dive.catch + 0.03) return false; clip = 'Dive'; yaw = yawOf(q[0] - f.x, q[1] - f.y); const g = MOVE.Dive.glove; root = f.rootFor([g[0], g[1]], [q[0], q[1]], yaw); f.yaw = yaw; }
    const m = MOVE[clip]; if (w > m.catch + 0.02) return false;
    const run = f.speed > 3.4 && clip !== 'Dive' && clip !== 'JumpCatch' && e > 0.25 && q[2] > 0.4 && best.air;                       // 달리면서 잡기: 달리는 동작 그대로 글러브만 뻗음
    f.halt(); f.grab = { t: this.t + w, q, clip, air: best.air, run, reach: true };
    if (run) { f.grab.keepGoal = true; const u = f.speed; f.go(f.x + f.vx / u * 6, f.y + f.vy / u * 6, {}); }
    else f.play(clip, { from: Math.max(0, m.catch - w), blend: clip === 'Dive' ? 0.12 : 0.16, root: { x: root[0], y: root[1], yaw: clip === 'Dive' ? undefined : yaw, t1: this.t + w, v1: clip === 'Dive' ? [0, 0] : [f.vx * 0.25, f.vy * 0.25] } });
    this.say('reach', { by: f.no, at: q, clip, in: w }); return true;
  }
  secure(f, g) { // 공이 글러브에 들어옴
    const b = this.ball, was = b; f.grab = null; this.holdT = null; if (b.pitched) { this.ball = { mode: 'held', by: f.no, t: this.t }; this.holder = f; f.gotT = this.t + 0.12; f.plan = null; this.say('mitt', { at: g.q }); return this.pitchDone(true); } const drop = this.o.drop && this.o.drop.by === f.no && !this.o.drop.did && !!b.batted === !this.o.drop.thrown;
    if (this.touchT === null) { this.touchT = this.t; this.touchBy = f.no; }
    if (b.batted && this.fair === null) this.judgeFair([g.q[0], g.q[1]], g.air);
    if (drop) { this.o.drop.did = true; const v = this.vel(this.t - 0.03), k = 0.16, a = (this.r() - 0.5) * 1.6, c = Math.cos(a), s = Math.sin(a), tr = simulate([g.q[0], g.q[1], Math.max(0.1, g.q[2])], [(v[0] * c - v[1] * s) * -k, (v[0] * s + v[1] * c) * -k, 1.6], { maxT: 6 }); this.live(tr); this.ball.batted = !!was.batted; this.ball.loose = !was.batted; this.landed = true; this.say('drop', { by: f.no, at: g.q }); this.assign(); f.readyAt = this.t + 0.45; this.runnersThink(true); return; }
    this.ball = { mode: 'held', by: f.no, t: this.t }; this.holder = f; f.gotT = this.t; f.runTo = 0; f.wish = f.wish || 0; f.plan = null; f.gather = undefined; f.want = this.user.F === f.no ? f.want : null;
    if (was.batted && g.air && !this.landed) { this.flyCaught = true; this.flyT = this.t; this.batRun = false; for (const r of this.R) if (r.k && r.done && !r.out) { r.done = r.free = false; r.v = 0; r.aim = 4 * B; this.shift(r, 4 * B - 0.3); this.ev = this.ev.filter((e) => !(e.type === 'score' && e.who === r.k)); } // 잡히기 전에 홈을 밟은 것은 소용없음: 돌아가야 함
      this.say('catch', { by: f.no, air: true, fair: this.fair }); this.out('B', 'fly', f.no, 0, { at: [f.x, f.y] }); }
    else this.say('catch', { by: f.no, air: false, thrown: !!was.thrown, base: g.base, at: g.q });
    f.stepped = 0; f.runTo = g.runTo || 0; if (this.fair === 'foul' && !this.flyCaught) return this.kill('foul');
    if (g.base && this.o.choice && this.user.F === f.no && !this.auto && this.R.some((r) => !r.out && !r.done && !r.box && (this.heading(r) === g.base || this.mustRetouch(r) && r.k === g.base))) { this.choice = { t: this.t, base: g.base, tag: !!g.tag, f, yaw: g.plan?.tagYaw, by: was.by?.no }; if (f.act) f.act.rate = 0; this.say('choice', { by: f.no, base: g.base }); return; }
    if (g.plan?.tagYaw !== undefined) f.face = g.plan.tagYaw; if (g.base) this.baseTouched(f, g.base); for (const r of this.R) r.think = 0; this.runnersThink(false);
  }
  // 사람이 베이스에서 공을 받은 순간: 베이스만 밟을지('step') 주자를 태그할지('tag') 고름
  choose(kind) {
    const C = this.choice, f = C?.f; if (!C) return; this.choice = null; if (f !== this.holder) return; this.chose = kind; this.say('choose', { by: f.no, base: C.base, what: kind }); for (const r of this.R) r.think = 0;
    if (kind === 'tag') { const L = this.R.filter((r) => !r.out && !r.done && !r.box).sort((a, b) => Math.abs(C.base * B - a.s) - Math.abs(C.base * B - b.s))[0], y = C.yaw ?? (L ? yawOf(L.b.x - f.x, L.b.y - f.y) - Math.atan2(MOVE.TagLow.tagAt[0], MOVE.TagLow.tagAt[1]) * (f.left ? -1 : 1) : f.yaw); const from = this.F[C.by] || f, p = this.recvSpot(C.base, f, true, from === f ? this.F[1] : from); f.play('TagLow', { from: MOVE.TagLow.catch, blend: 0.14, root: C.tag ? null : { x: p.root[0], y: p.root[1], yaw: p.tagYaw ?? y, t1: this.t + 0.27 } }); f.face = C.tag ? y : p.tagYaw ?? y; }
    else { if (f.act) { f.act.rate = 1; if (f.act.name === 'TagLow') f.stop(0.3); } this.baseTouched(f, C.base); } this.runnersThink(false);
  }
  // ── 공을 가진 수비수 ──
  options(f, prep = this.prepOf(f)) { // 베이스마다 아웃이 될 여유(초)
    const L = []; for (const r of this.R) {
      if (r.out || r.done || r.box) continue; const want = this.heading(r), forced = this.forced(r); let ks = []; if (forced) ks = [r.touched + 1]; else if (want > r.touched) ks = [want]; if (this.mustRetouch(r)) ks = [r.k];
      for (const k of ks) { if (k < 1 || k > 4) continue; const re = this.mustRetouch(r), tag = !forced && !re, D = Math.abs(k * B - r.s) - (tag ? 0.9 : 0.35), tr = this.t + (re && r.aim > r.s ? 0.5 : 0) + runTime(D, Math.max(0, r.v * Math.sign(k * B - r.s)), r.vmax), w = dist(f.p, BAG[k]), foot = this.t + f.eta(BAG[k]) + (tag ? 0.12 : 0) - 0.04; const c = this.F[this.cov?.[k]] || null; let tb = this.o.toss && f.no === 3 && k === 1 ? 1e9 : foot, how = 'foot'; if (c && c !== f) { const p = this.recvSpot(k, c, tag, f), fl = fly(w, f.arm) + (w > 68 ? 0.7 : 0), arr = Math.max(this.t + prep + fl, this.t + c.eta(p.root) + 0.18) + (tag ? 0.24 : 0); if (arr < tb) { tb = arr; how = 'throw'; } } L.push({ r, k, tag, re, m: tr - tb, how, w, forced }); }
    } return L;
  }
  prepOf(f, side) { const a = f.act, c = a ? (CUT[a.name] ?? a.dur) : 0, wait = a ? Math.max(0, c - a.t) : 0; return wait + 0.36; }
  decide(f) { // o.caution: 앞 주자를 노릴 때 바라는 여유(초). 크면 확실한 1루를 고름
    const L = this.options(f), outs = this.outs; if (!L.length) return null; let best = null;
    for (const o of L) { const must = (this.o.prefer?.[o.r.id] || 0) >= 4; if (o.m < (this.noBat || must ? -0.75 : -0.25) && !(o.k === 1 && o.m > -0.7)) continue; const p = clamp(0.5 + (o.m - (o.k === 1 ? 0 : this.o.caution ?? 0.06)) * 3.2, 0.02, 1); let v = p * ({ 1: 1, 2: 1.08, 3: 1.14, 4: 1.55 }[o.k]); if (outs < 2 && o.k !== 1 && o.forced && this.R.some((r) => r.id === 'B' && !r.out)) { const b = L.find((q) => q.r.id === 'B'); if (b && o.how === 'throw') { const t2 = b.m - 0.95; v += clamp(0.5 + t2 * 3, 0, 1) * 0.6; } } if (outs === 2) v = p + (o.how === 'foot' ? 0.05 : 0) - o.w * 0.002; if (o.tag) v -= 0.12; v += this.o.prefer?.[o.r.id] || 0; if (!best || v > best.v) best = { ...o, v }; }
    return best;
  }
  holdThink(f, dt, me) {
    if (this.outs >= 3 || this.dead || this.choice) return; const cut = CUT[f.act?.name] ?? 0; if (f.act && f.act.t < cut - 0.18) return;
    // 가까이 온 주자는 태그
    const near = this.R.filter((r) => !r.out && !r.done && !r.box && this.onBase(r) === null && !(r.id === 'B' && r.touched >= 1 && r.over)).map((r) => [this.reach(r, f.p), r]).sort((a, b) => a[0] - b[0])[0];
    const pk = me && !this.auto && this.input.base ? this.options(f).find((o) => o.k === this.input.base) : null, elsewhere = pk && pk.how === 'throw' && !(pk.tag && pk.r === near?.[1]);   // 던질 곳을 이미 골랐으면 곁을 지나가는 주자를 쫓지 않음
    if (near && near[0] < 1.55 && !elsewhere && !this.o.noTag && !(me && !this.auto && this.o.choice && this.chose !== 'tag') && !(f.act && f.act.name.startsWith('Tag')) && (!f.act || f.act.t >= cut)) { const r = near[1]; f.play('TagRun', { blend: 0.12, keep: true, yaw: yawOf(r.b.x - f.x, r.b.y - f.y) }); f.tagging = { t: this.t + 0.18, r }; this.say('tagtry', { by: f.no, who: r.id }); return; }
    if (f.runTo) { const k = f.runTo, d = dist(f.p, BAG[k]), M = me && !this.auto ? this.input.move : null; if (this.input.base && me || M && Math.hypot(...M) > 0.3 && M[0] * (BAG[k][0] - f.x) + M[1] * (BAG[k][1] - f.y) < -0.3 * d) f.runTo = 0; else { f.want = null; f.go(...STEP_AT(k), { near: 0.05 }); if (d < 0.42) { f.runTo = 0; f.stepped = k; this.baseTouched(f, k); } return; } }   // 달리면서 받았으면 그대로 베이스를 밟음
    if (me && !this.auto) return this.userHold(f, dt);
    if (this.t < f.gotT + 0.10) return; if (!f.plan || (f.re2 = (f.re2 || 0) - dt) <= 0) { f.re2 = 0.15; f.plan = this.decide(f); } const p = f.plan;
    if (!p) { this.carry(f); return; }
    if (p.how === 'foot' && (p.w < 7.5 || p.tag)) { const q = p.tag && !this.o.noTag && dist(p.r.b.p, f.p) < 9 && !p.re ? p.r.b.p : STEP_AT(p.k); if (f.act && f.act.t >= cut) f.stop(0.2); f.go(q[0], q[1], { near: 0.1 }); if (!p.tag && dist(f.p, BAG[p.k]) < 0.42) this.baseTouched(f, p.k); return; }
    // 여유가 있으면 서두르지 않고 한두 걸음 디디며 던짐. 상황에서 정한 머뭇거림(o.delay)도 여기서
    const lazy = f.no === (this.o.delayBy || f.no) && this.o.delay !== undefined ? this.o.delay : p.how === 'throw' && !p.tag && (p.k === 1 || this.outs === 2) ? clamp(p.m - 0.55, 0, 0.62) : 0;
    if (lazy > 0.1 && f.gather === undefined) f.gather = this.t + lazy; if (f.gather !== undefined && this.t < f.gather) { const b = BAG[p.k], w = dist(b, f.p) || 1, y = yawOf(b[0] - f.x, b[1] - f.y); if (f.act && f.act.t >= cut + 0.04) f.stop(0.26); if (!f.act) f.go(f.x + (b[0] - f.x) / w * 3, f.y + (b[1] - f.y) / w * 3, { v: 2.5, face: y, shuffle: 9 }); return; }
    if (!this.ready(p.k)) { const b = BAG[p.k]; if (f.act && f.act.t >= cut + 0.04) f.stop(0.26); if (!f.act) f.go(f.x + (b[0] - f.x) * 0.1, f.y + (b[1] - f.y) * 0.1, { v: 1.6, face: yawOf(b[0] - f.x, b[1] - f.y), shuffle: 9 }); return; }
    this.throwTo(f, p.k, p.tag);
  }
  // 받을 사람이 사람(조종하는 선수)이면 베이스 가까이 왔을 때만 던짐
  ready(k) { const c = this.F[this.cov?.[k]]; if (!c || this.user.F !== c.no || this.auto) return true; const b = BAG[k], d = dist(c.p, b); return d < 2.6 || d < 6.5 && ((b[0] - c.x) * c.vx + (b[1] - c.y) * c.vy) / d > 3; }
  carry(f) { // 더 할 일이 없으면 공을 들고 가운데로
    if (f.act && f.act.t < f.act.dur - 0.02) return; if (f.no > 6 && dist(f.p, BAG[2]) > 24) { const c = this.F[this.cut || 6]; if (c && !c.grab) { this.throwTo(f, 'c', false); return; } } f.go(MX, MX, { v: 2.2 });
  }
  recvSpot(k, c, tag, from) { // 받을 자리·동작. 태그할 때는 주자가 들어오는 길목(베이스 바로 앞)에 글러브가 내려가도록 섬
    const stop = c.speed / 22, b = k === 'c' ? [c.x + c.vx * stop, c.y + c.vy * stop] : BAG[k], q = from.p, yaw = yawOf(q[0] - b[0], q[1] - b[1]), dp = k !== 1 && k !== 'c' && this.outs < 2 && this.R.some((r) => r.id === 'B' && !r.out && !r.done && r.touched < 1), clip = k === 'c' || dp && !tag ? 'Receive' : tag ? 'TagLow' : k === 1 || dist(q, b) > 12 ? 'Stretch' : 'Receive', u = [Math.sin(yaw), -Math.cos(yaw)]; if (k === 'c') return { clip, root: [b[0], b[1]], yaw };
    if (clip === 'Stretch') { // 1루에서는 안쪽(2루 쪽) 모서리에 발을 대고 몸을 페어 지역으로 뻗어, 바깥쪽을 밟고 지나가는 타자와 부딪치지 않게 함
      let v = u, y = yaw; if (k === 1) { const a = clamp(Math.atan2(u[1], -u[0]), 0.5, 2.3); y = yawOf(-Math.cos(a), Math.sin(a)); v = this.inner(a); }
      const w = this.o.offBag === c.no ? 0.86 : 0.2286 / Math.max(Math.abs(v[0]), Math.abs(v[1])) - 0.03; return { clip, root: [b[0] + v[0] * w, b[1] + v[1] * w], yaw: y, off: w > 0.5 }; } if (!tag) return { clip, root: [b[0] + u[0] * 0.2, b[1] + u[1] * 0.2], yaw };
    const r = this.R.filter((x) => !x.out && !x.done && !x.box).sort((x, y) => Math.abs(k * B - x.s) - Math.abs(k * B - y.s))[0], back = r && r.s > k * B, w = pathAt(k * B + (back ? 0.9 : -0.9)).p, l = dist(w, b) || 1, e = [(b[0] - w[0]) / l, (b[1] - w[1]) / l], T = [b[0] - e[0] * 0.34, b[1] - e[1] * 0.34], A = MOVE.TagLow.tagAt, R0 = Math.hypot(A[0], A[1]);
    let d = [e[0] * 0.75 + u[0] * 0.66, e[1] * 0.75 + u[1] * 0.66]; const n = Math.hypot(d[0], d[1]); d = n > 0.2 ? [d[0] / n, d[1] / n] : u; const root = [T[0] + d[0] * R0, T[1] + d[1] * R0], off = Math.atan2(A[0], A[1]) * (c.left ? -1 : 1), tagYaw = wrap(yawOf(-d[0], -d[1]) - off); let dy = wrap(tagYaw - yaw); dy = clamp(dy, -1.9, 1.9); return { clip, root, yaw: wrap(yaw + dy * 0.35), tagYaw, T };
  }
  throwTo(f, k, tag) { // 가깝고 여유가 있으면 밑으로 던져 줌(Toss)
    if (f.throwing) return; if (this.o.noTag) tag = false; if (k !== 'c' && this.cut && f.no > 6 && dist(f.p, BAG[k] || f.p) > 68 && !this.F[this.cut].grab) { this.relay = k; k = 'c'; }
    const c = k === 'c' ? this.F[this.cut || 6] : typeof k === 'object' ? k : this.F[this.cov?.[k]]; if (!c || c === f) return; const p = this.recvSpot(k, c, tag, f), D = dist(f.p, p.root), cut = CUT[f.act?.name] ?? 0; if (f.act && f.act.t < cut) return;
    const soft = D < 6.8 && k !== 'c' && (this.options(f).find((x) => x.k === k)?.m ?? 1) > 0.42, clip = D > 46 ? 'ThrowLong' : D > 24 ? 'Throw' : soft ? 'Toss' : 'ThrowSide', m = MOVE[clip], from = clip === 'ThrowLong' ? 0.08 : 0.06, yaw = yawOf(p.root[0] - f.x, p.root[1] - f.y), turn = Math.abs(wrap(yaw - f.yaw)); f.halt(); f.want = null; const v = [f.vx, f.vy]; f.play(clip, { from, blend: 0.16 + turn * 0.05, yaw, center: true }); f.face = undefined; f.vx = v[0] * 0.4; f.vy = v[1] * 0.4; if (f.no === 2) this.clearBat(f, yaw, m.release - from); this.clearRun(f, clip, yaw, m.release - from);
    f.throwing = { t: this.t + m.release - from, k, c, tag, clip, p, D }; f.wish = 0; if (c.job?.k !== 'ball') c.job = { k: 'base', base: k === 'c' ? 0 : k, hold: true }; if (k === 'c') c.job = { k: 'wait' }; this.say('windthrow', { by: f.no, base: k }); this.runnersThink(false, k);
  }
  // 포수의 송구: 던지고 나면 몸이 글러브 쪽(왼쪽)으로 기울므로, 그쪽 타석에 타자가 서 있으면 반대쪽으로 비켜 디디며 던짐
  clearBat(f, yaw, T) {
    const b = this.batter?.box && this.batter.b; if (!b) return; const s = f.left ? -1 : 1, r = [-Math.cos(yaw) * s, -Math.sin(yaw) * s], w = (b.x - f.x) * r[0] + (b.y - f.y) * r[1], need = clamp(1.22 + w, 0, 0.62); if (w > 0 || need < 0.05) return;
    f.slide = { x: f.x + r[0] * need, y: f.y + r[1] * need, yaw, t1: this.t + T * 0.86 };
  }
  // 미끄러져 들어오는 주자 곁에서 던질 때(병살의 2루처럼): 주자가 눕는 길에서 비켜나도록 옆으로 디디며 던짐
  clearRun(f, clip, yaw, T) {
    if (f.slide || f.no > 6) return; const r = this.R.find((x) => { if (x.done || x.box || x.id === 'B' && !x.sl) return false; const k = x.sl ? x.sl.k : Math.round(x.aim / B); return k >= 2 && k <= 4 && dist(BAG[k], f.p) < 1.6 && (x.sl || x.v > 3.5 && k * B - x.s < 14 && k * B - x.s > 0); }); if (!r) return;
    const k = r.sl ? r.sl.k : Math.round(r.aim / B), b = BAG[k], a = pathAt(k * B - 2).p, l = dist(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]], L = MOVE[clip].anc.slice(2).map((p) => f.at(p, yaw)).map((p) => [(p[0] - b[0]) * u[0] + (p[1] - b[1]) * u[1], (p[0] - b[0]) * n[0] + (p[1] - b[1]) * n[1]]).filter((p) => p[0] > -2.4 && p[0] < 0.25); if (!L.length) return;
    const m = L.reduce((q, p) => q + p[1], 0) / L.length, side = Math.abs(m) > 0.15 ? Math.sign(m) : Math.sign(n[0] + n[1]) * (k === 4 || k === 1 ? 1 : -1) || 1, need = clamp(Math.max(...L.map((p) => 0.62 - side * p[1])), 0, 0.7); if (need > 0.04) f.slide = { x: f.x + n[0] * side * need, y: f.y + n[1] * side * need, yaw, t1: this.t + T * 0.9 };
  }
  release(f) {
    const T = f.throwing, m = MOVE[T.clip], from = f.at(m.hand), c = T.c; f.throwing = null; const p = this.recvSpot(T.k, c, T.tag, f), g = MOVE[p.clip].glove; const to = c.at(g, p.yaw, p.root[0], p.root[1]), D = dist(from, to), sp = D > 58 ? f.arm : T.clip === 'Toss' ? clamp(D * 1.15 + 2.6, 4.5, 10.5) : clamp(D * 1.5 + 12, 15, f.arm); let a = aimThrow(from, to, sp); const need = c.eta(p.root) + 0.10; if (a.T < need) a = lobThrow(from, to, need);
    const run = a.T < need - 0.06 && T.k !== 'c' && !T.tag && !this.o.wild ? this.meetRun(c, T.k, from) : null; if (run) a = run.a;                        // 베이스로 달려오느라 서서 받을 틈이 없으면 달리는 앞에 띄워 줌
    const wild = this.o.wild && !this.o.wild.did && this.o.wild.by === f.no; if (wild) { this.o.wild.did = true; a.v0 = [a.v0[0] * 1.03 + (this.o.wild.dx || 0), a.v0[1] * 1.03 + (this.o.wild.dy || 0), a.v0[2] + (this.o.wild.dz ?? 2.2)]; }
    this.live(simulate(from, a.v0, { spin: a.spin, maxT: 8 }), f); this.ball.thrown = true; this.ball.k = T.k; this.ball.to = c; this.say('throw', { by: f.no, base: T.k, to: c.no, T: a.T, D, soft: T.clip === 'Toss' });
    if (run) { c.grab = { t: this.t + a.T, q: run.q, clip: 'Receive', base: 0, runTo: T.k, run: true, reach: true, sure: true, go: true }; c.want = null; c.go(...STEP_AT(T.k), { near: 0.05 }); }
    else if (!wild) { const t = this.t + a.T; c.grab = { t, q: to, clip: p.clip, base: T.k === 'c' || p.off ? 0 : T.k, tag: T.tag, plan: p, sure: true }; c.want = null; const d = dist(c.p, p.root), T0 = a.T - MOVE[p.clip].catch - 0.05; c.go(p.root[0], p.root[1], { face: p.yaw, shuffle: 0.8, v: d < 0.4 && d < T0 * 0.32 ? 0.33 : 0 }); } /* 한 뼘만 고치면 될 때는 글러브를 든 채 살짝 옮김 */ else { this.ball.wild = true; this.primary = null; this.assign(); this.runnersThink(true); }
    f.job = { k: 'rest' }; if (this.user.F !== f.no || this.auto) for (const k of [1, 2, 3]) { const o = this.F[this.cov?.[k]]; if (o && o !== f && o !== c && !o.grab && dist(f.p, BAG[k]) < 1.2 && dist(o.p, BAG[k]) > dist(f.p, BAG[k]) + 0.3) { this.cov[k] = f.no; f.job = { k: 'base', base: k }; if (o.job?.k === 'base') { o.job = { k: 'rest' }; o.halt(); } } }          // 던지고도 베이스에 서 있으면 그 베이스는 던진 사람이 맡음
  }
  // 공을 쥐고(또는 달리면서 받아) 베이스로 달려가는 수비수: 발이 베이스에 떨어지도록 남은 거리를 알려 줌
  markBag(f) {
    f.mark = null; const v = f.speed; if (f !== this.holder && !f.grab?.runTo || v < 2 || f.act) return;
    for (const k of [1, 2, 3]) { const q = STEP_AT(k), dx = q[0] - f.x, dy = q[1] - f.y, d = Math.hypot(dx, dy); if (d < 7 && d > 0.42 && dx * f.vx + dy * f.vy > 0.94 * d * v) { f.mark = { d: d - 0.28 - 0.12 * ss(v, 4.4, 6.6), k }; return; } }
  }
  // 서로 뚫고 지나가지 않게 함: 곧 부딪칠 것 같으면 덜 바쁜 쪽이 옆으로 비켜 감. 달리는 주자와 내가 맡은 선수가 먼저임
  makeWay(dt) {
    if (this.phase === 'set' || this.phase === 'windup' || this.phase === 'flight') return; const L = [], push = new Map(), shove = (b, x, y) => { const e = push.get(b) || [0, 0]; e[0] += x; e[1] += y; push.set(b, e); }, me = this.auto ? null : this.user.F ? this.F[this.user.F] : this.user.R ? this.runner(this.user.R)?.b : this.user.U !== undefined ? this.U?.[this.user.U] : null, low = (n) => /^(Tag|Slide|Rise|Dive|Block)/.test(n || '');
    for (const n in this.F) { const f = this.F[n], a = f.act && !f.act.keep; L.push([f, f.throwing || f.grab || a ? 8 : f === this.holder ? 6 : f.job?.k === 'ball' && this.ball.mode === 'live' ? 7 : this.ball.thrown && this.ball.to === f ? 7 : 3]); }
    for (const r of this.R) if (!r.box) L.push([r.b, r.free ? 1 : 9]); for (const n in this.U || {}) if (this.U[n]) L.push([this.U[n], this.U[n].act ? 4 : 2]);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const [p, a0] = L[i], [q, b0] = L[j], dx = q.x - p.x, dy = q.y - p.y; if (Math.abs(dx) > 4 || Math.abs(dy) > 4 || low(p.act?.name) || low(q.act?.name)) continue; const a = p === me && a0 < 9 ? 8.5 : a0, b = q === me && b0 < 9 ? 8.5 : b0; if (a >= 8 && b >= 8 && a !== 8.5 && b !== 8.5) continue;
      const vx = q.vx - p.vx, vy = q.vy - p.vy, vv = vx * vx + vy * vy, t = vv > 0.04 ? clamp(-(dx * vx + dy * vy) / vv, 0, 0.8) : 0; let cx = dx + vx * t, cy = dy + vy * t, m = Math.hypot(cx, cy); const need = 0.72 + 0.2 * ss(vv, 1, 16); if (m >= need) continue;
      if (vv > 1 && t > 0.05) { const l = Math.sqrt(vv), s = (cx * -vy + cy * vx) / l < 0 ? -1 : 1; cx = (-vy / l) * s; cy = (vx / l) * s; } else { if (m < 0.02) { cx = 0.7; cy = 0.7; m = 1; } cx /= m; cy /= m; }                            // 스쳐 갈 때는 가는 길의 옆으로, 서 있을 때는 서로 멀어지는 쪽으로
      const v = Math.min(3.2, (need - m) / Math.max(0.16, t)), w = a === b ? 0.5 : a > b ? 1 : 0; shove(q, cx * v * w, cy * v * w); shove(p, -cx * v * (1 - w), -cy * v * (1 - w));
    }
    for (const [b] of L) { const e = push.get(b) || [0, 0], x = b.wx || 0, y = b.wy || 0, dx = e[0] - x, dy = e[1] - y, d = Math.hypot(dx, dy), k = d > 26 * dt ? (26 * dt) / d : 1; if (!d && !x && !y) continue; b.wx = x + dx * k; b.wy = y + dy * k; b.x += b.wx * dt; b.y += b.wy * dt; if (e[0] || e[1]) b.giveT = this.t; }
  }
  // 베이스로 달려오는 선수에게 줄 공: 베이스를 밟기 한두 걸음 전에 가슴 앞에서 만나게 함
  meetRun(c, k, from) {
    const b = BAG[k], d = dist(c.p, b), v = d > 0.3 ? ((b[0] - c.x) * c.vx + (b[1] - c.y) * c.vy) / d : 0; if (v < 2.5 || d < 0.9) return null; const m = Object.assign(Object.create(Object.getPrototypeOf(c)), c, { act: null, slide: null, want: null, goal: null }); m.go(...STEP_AT(k), { near: 0.05 }); const L = [];
    for (let t = 1 / 60; t < 1.3; t += 1 / 60) { m.step(1 / 60, this.t + t); L.push([t, m.x, m.y, m.yaw]); if (dist(m.p, b) < 0.45) break; } const te = L[L.length - 1][0], w = clamp(te - 0.24, 0.26, 0.85); let best = null;
    for (const e of L) { if (e[0] < 0.2 || e[0] > 0.9) continue; const q = c.at([0.12, 0.58, 1.22], e[3], e[1], e[2]), a = lobThrow(from, q, e[0]), z = Math.abs(a.T - e[0]) * 12 + Math.abs(e[0] - w); if (!best || z < best.z) best = { a, q, z }; }
    return best;          // 공이 닿는 때와 손이 그 자리에 가 있는 때가 가장 잘 맞는 점
  }
  // 던져진 공을 받는 쪽: 때맞춰 받는 동작 시작
  recvStep(f) { const g = f.grab; if (!g || !g.sure || g.go) return; const m = MOVE[g.clip], w = g.t - this.t; if (w > m.catch) return; g.go = true; const p = g.plan; f.halt(); f.play(g.clip, { from: Math.max(0, m.catch - w), blend: 0.18, root: { x: p.root[0], y: p.root[1], yaw: p.yaw, t1: this.t + Math.max(0.05, w - 0.02) } }); }
  baseTouched(f, k) { // 공을 가진 채 베이스를 밟음(또는 밟고 공을 받음)
    if (this.user.F === f.no && !this.auto && this.input.base === k) this.input.base = 0;                                 // 밟았으니 다음에 던질 곳을 다시 고르게 함
    for (const r of this.R) {
      if (r.done && k === 4 || !r.out && r.touched === k) { const x = this.races.find((q) => q.who === r.id && q.base === k); if (x && !x.ballT && !x.out && this.t - x.footT < 2.5) { x.ballT = this.t; x.by = f.no; } }
      if (r.out || r.done) continue; const est = () => this.t + this.footIn(r, k);
      if (this.mustRetouch(r) && k === r.k && this.onBase(r) !== k) { this.race(r, k, { ballT: this.t, footT: est(), est: true, out: true, forced: false, retouch: true, by: f.no }); this.out(r.id, 'retouch', f.no, k); continue; }
      if (this.forced(r) && r.touched + 1 === k) { this.race(r, k, { ballT: this.t, footT: est(), est: true, out: true, forced: true, by: f.no }); this.out(r.id, r.id === 'B' ? 'batter_before_first' : 'force', f.no, k); }
    }
    this.say('bag', { by: f.no, base: k });
  }
  race(r, k, o) { let x = this.races.find((q) => q.who === r.id && q.base === k); if (!x) { x = { who: r.id, base: k, t: this.t }; this.races.push(x); } return Object.assign(x, o); }                 // 접전: 공(태그)과 발이 닿은 때
  footIn(r, k) { if (r.sl) return r.sl.k === k ? Math.max(0, r.sl.tc - r.sl.t) : 0; const g = k * B - r.s, D = Math.abs(g) - (g > 0 ? RC[k] : EDGE[k] + 0.2); return D <= 0 ? 0 : runTime(D, Math.max(0, r.v * Math.sign(g)), r.vmax); }
  tagStep(f) { // 태그가 닿았나
    const T = f.tagging; if (T && this.t >= T.t) { f.tagging = null; const r = T.r; if (!r.out && !r.done && this.onBase(r) === null && this.reach(r, f.p) < 1.9) this.tagOut(r, f); else this.say('tagmiss', { by: f.no, who: r.id }); }
    const a = f.act; if (f === this.holder && a && a.name === 'TagLow' && !this.choice && !a.tagged) { // 공이 먼저 왔으면 글러브를 낮추고 주자가 들어올 때까지 기다림
      const k = [1, 2, 3, 4].find((n) => dist(BAG[n], f.p) < 1.7), r = k && this.R.find((x) => !x.out && !x.done && !x.box && Math.abs(x.aim - k * B) < 0.8 && Math.abs(k * B - x.s) < 13 && (k * B - x.s) * x.v > 0), e = r ? this.footIn(r, k) : 0; a.rate = a.t > MOVE.TagLow.tag - 0.13 && e > 0.2 && e < 1.7 ? 0 : 1; }
    if (f === this.holder && a && a.name === 'TagLow' && a.t >= MOVE.TagLow.tag - 0.06 && a.t < 1.2) { const s = f.at(MOVE.TagLow.tagAt); for (const r of this.R) if (!r.out && !r.done && !r.box && this.onBase(r) === null && this.reach(r, s) < 0.52) this.tagOut(r, f); }
    if (f === this.holder && a && a.name === 'TagLow' && a.t >= MOVE.TagLow.tag - 0.06 && !a.tagged) { a.tagged = true; for (const x of this.races) if (!x.out && !x.ballT && this.t - x.footT < 1.2 && dist(BAG[x.base], f.p) < 1.8) { x.ballT = this.t; x.tag = true; x.by = f.no; } }
  }

  tagOut(r, f) { const k = clamp(r.aim >= r.s ? Math.ceil(r.s / B - 0.03) : Math.floor(r.s / B + 0.03), 1, 4); this.race(r, k, { ballT: this.t, footT: this.t + this.footIn(r, k), est: true, out: true, tag: true, forced: false, by: f.no }); this.out(r.id, 'tag', f.no, dist(BAG[k], f.p) < 3 ? k : 0, { at: [r.b.x, r.b.y] }); }

  // ── 주자 ──
  onBase(r) { if (r.box) return null; for (const k of [1, 2, 3]) if (this.onBag(r, k) && (r.touched === k || r.k === k)) return k; return null; }
  // 몸이 k루에 닿아 있나: 미끄러질 때는 뻗은 발이나 손끝이 닿은 다음부터, 서 있을 때는 발이 베이스에 걸치는 거리
  onBag(r, k) { if (r.sl) return r.sl.k === k && r.sl.t >= r.sl.tc; const d = r.s - k * B; return d > -RC[k] && d < EDGE[k] + 0.2; }
  forced(r) { if (!this.batRun || this.flyCaught || r.out || r.done || r.touched > r.k) return false; return R.isForced(this.state.bases, r.id === 'B' ? 'B' : r.k, { batterRunning: true, retired: this.retired.map((x) => (x === 'B' ? 'B' : +x[1])) }); }
  mustRetouch(r) { return this.flyCaught && r.k > 0 && !r.retouched && !r.out && !r.done; }
  heading(r) { return clamp(Math.round(r.aim / B - 0.001 + (r.through ? -5 / B : 0)), 0, 4); }
  // 길 위의 s가 경기장의 어디인지. 1루를 지나 곧장 달린 타자(line)는 파울선을 따라 앞으로 뻗은 줄 위에 있음
  way(r, s) { return r.line ? { p: [s, -r.o - 0.35 * clamp((s - B) / 2, 0, 1)], d: [1, 0] } : pathAt(Math.min(s, B * 4), r.o, r.turn); }
  putRunner(r, dt = 0) {
    const b = r.b, x0 = b.x, y0 = b.y, q = this.way(r, r.s), e = r.slip, w = r.drift; let [x, y] = q.p; if (w && dt > 0) { const m = Math.hypot(...w), k = Math.max(0, 1 - (dt * 7.5) / m); e[0] += w[0] * dt; e[1] += w[1] * dt; w[0] *= k; w[1] *= k; if (m < 0.1) r.drift = null; } if (r.off) { const k = Math.exp(-Math.max(0, r.s) / 3.2); x += r.off[0] * k; y += r.off[1] * k; }
    const l = Math.hypot(...e); if (l > 0 && dt > 0) { const k = Math.max(0, 1 - (dt * Math.max(Math.min(1.1, 0.25 + l * 3), Math.abs(r.v) * 0.35)) / l); e[0] *= k; e[1] *= k; }                 // slip: 길을 갈아탈 때 남은 어긋남. 걸음으로 천천히 없앰
    b.x = x + e[0]; b.y = y + e[1]; r.d = q.d; b.vx = q.d[0] * r.v; b.vy = q.d[1] * r.v; if (dt > 0) { const k = l > 0.02 ? 1 : 1 - ss(Math.abs(r.v), 2.5, 5.5); b.vx += ((b.x - x0) / dt - b.vx) * k; b.vy += ((b.y - y0) / dt - b.vy) * k; }                 // 천천히 갈 때는 정말로 옮겨 간 만큼을 빠르기로 봄(타석에서 1루 쪽으로 돌아 나갈 때)
  }
  // 길의 옆으로 비키는 빠르기: 천천히 갈 때는 옆으로도 천천히
  side(r, to, dt) { const q = (0.4 + Math.min(3, Math.abs(r.v) * 0.42)) * dt; r.o += clamp(to - r.o, -q, q); }
  // 몸은 그 자리에 둔 채 길 위의 자리만 바꿈. 달리던 힘은 남아서(drift) 새 길로 휘어 들어감
  shift(r, s) {
    const b = r.b, p = [b.x, b.y], v = [b.vx, b.vy]; r.s = s; r.slip = [0, 0]; this.putRunner(r); r.slip = [p[0] - b.x, p[1] - b.y]; b.x = p[0]; b.y = p[1]; if (Math.hypot(...v) < 0.4) return;
    r.v = v[0] * r.d[0] + v[1] * r.d[1]; r.drift = [v[0] - r.d[0] * r.v, v[1] - r.d[1] * r.v]; b.vx = v[0]; b.vy = v[1];
  }
  // 태그가 닿을 수 있는 몸에서 점 p까지의 거리: 서 있으면 앞발과 몸, 미끄러지면 뻗은 발과 엉덩이, 엎드리면 손끝과 어깨와 엉덩이
  reach(r, p) { const S = r.sl, g = S ? (S.head ? -1 : 1) : Math.sign(r.aim - r.s) || 1, L = !S ? [0.15, 0] : S.head ? [this.tip(S), this.tip(S) - 0.75, this.tip(S) - 1.2] : [this.tip(S), 0]; return Math.min(...L.map((x) => dist(this.way(r, r.s + g * x).p, p))); }
  // 미끄러지기: 뻗은 발(돌아갈 때는 손끝)이 베이스의 가까운 모서리를 지나 그 위에 멈추게 함. tc: 닿는 때(초)
  tip(S) { const T = MOVE.SlideHead.tip, f = clamp(S.t / 0.05, 0, T.length - 1), i = Math.min(T.length - 2, Math.floor(f)); return S.head ? T[i][1] + (T[i + 1][1] - T[i][1]) * (f - i) : 0.8 * ss(S.t, -0.06, 0.24); }
  slidAt(S, t) { const u = clamp(t / S.T, 0, 1); return S.s0 + (S.s1 - S.s0) * (1.72 * u - 0.72 * u * u); }
  slide(r, k, head = false) {
    const g = head ? -1 : 1, s1 = k * B - g * (EDGE[k] + (head ? 2.22 : k === 4 ? 0.32 : 0.64)), w = Math.abs(s1 - r.s), S = (r.sl = { t: 0, tc: 0, s0: r.s, s1, k, head, T: head ? 0.64 + Math.max(0, w - 0.7) * 0.12 : clamp((1.72 * w) / Math.max(4, Math.abs(r.v)), 0.45, 0.72) });
    for (; S.tc < S.T; S.tc += 0.01) if ((this.slidAt(S, S.tc) + g * this.tip({ t: S.tc, head }) - k * B) * g >= -EDGE[k]) break; const y = yawOf(r.d[0] * g, r.d[1] * g); r.b.play(head ? 'SlideHead' : 'Slide', { blend: (head ? 0.16 : 0.14) + Math.min(0.1, Math.abs(wrap(y - r.b.yaw)) * 0.05), hold: true, keep: true, yaw: y }); this.say('slide', { who: r.id, base: k, head });
  }
  // 베이스 하나를 더 노릴 여유(초): 공이 그 베이스에 닿는 시각 − 주자가 닿는 시각
  room(r, k) {
    const tr = this.t + runTime(k * B - r.s, Math.max(0, r.v), r.vmax); let tb = 1e9; const bl = this.ball; const tgt = BAG[k];
    if (bl.mode === 'held') { const f = this.holder, w = dist(f.p, tgt); tb = Math.min(this.t + this.prepOf(f) + fly(w, f.arm) + (w > 68 ? 0.7 : 0) + 0.2, this.t + f.eta(tgt)); }
    else if (bl.thrown && bl.to) { const g = bl.to.grab; tb = (g ? g.t : this.t + 1) + (bl.k === k ? 0.1 : 0.75 + dist(BAG[bl.k] || bl.to.p, tgt) / 32); }
    else { const c = this.catchPlan; if (c) { const w = dist(c.q, tgt), f = this.F[this.primary]; tb = c.t + 0.75 + fly(w, f?.arm || 36) + (w > 68 ? 0.7 : 0) + 0.2; if (c.air && !this.landed && k > r.k + 1) tb += 0; } }
    return tb - tr;
  }
  runnersThink(first, thrown) {
    if (this.phase !== 'live' || this.dead) return; const L = this.R.filter((r) => !r.out && !r.done && !r.box).sort((a, b) => b.s - a.s); let ahead = 9;
    for (const r of L) { if (!(this.user.R === r.id && !this.auto)) this.think(r, ahead); ahead = Math.max(r.touched, this.goal(r)); }
  }
  goal(r) { return r.through ? 1 : Math.round(r.aim / B - 0.1); }                                        // 그 주자가 차지하려는 베이스(리드하느라 조금 나온 것은 치지 않음)
  aheadOf(r) { const q = this.R.filter((x) => x !== r && !x.out && !x.done && !x.box && (x.k > r.k || x.s > r.s + 0.1)).sort((a, c) => a.s - c.s)[0]; return q ? { q, k: Math.max(q.touched, this.goal(q)) } : null; }
  think(r, ahead) { this.plan_(r, ahead); if (r.id === 'B' && ahead === 1 && r.touched < 1 && this.ball.batted && !this.landed && this.catchPlan?.air) { r.through = false; r.aim = B - 1.9; } if (ahead < 9 && !this.forced(r) && !r.sl && this.goal(r) >= ahead && ahead > r.touched) r.aim = Math.max(r.touched, ahead - 1, 1) * B; }   // 앞 주자가 있는 베이스로는 가지 않음(뜬공에 1루 주자가 돌아와 있으면 타자는 한 걸음 앞에서 멈춤)
  plan_(r, ahead) {
    if (this.o.react?.[r.id] && this.batted && this.t < this.hitT + this.o.react[r.id]) return;                            // 사람이 알아보고 움직이는 데 걸리는 시간만큼 늦게 출발
    const c = this.catchPlan, b = this.ball, fly = b.batted && !this.landed && c?.air && !this.flyCaught, outs = this.outs, base = Math.max(r.touched, r.k), at = (k) => k * B; if (this.pick && b.mode !== 'gone') { if (this.t >= (r.reactAt || 0) && r.touched === r.k && !r.sl) r.aim = at(r.k); return; } if (r.steal && !b.batted && r.touched === r.k) { r.aim = at(r.k + 1); return; } if (this.ifly && !this.landed && !this.flyCaught) { r.aim = at(r.k) + 1.2; return; } const dst = c ? Math.hypot(c.q[0], c.q[1]) : 0; if (r.sl) return;
    if (this.fair === 'foul') { r.aim = at(r.k); return; }
    if (this.o.dash === r.id && !this.flyCaught && this.batted && !this.landed) { r.aim = at(r.k + 1); return; }                                        // 뜬공인데도 안타인 줄 알고 냅다 뛰는 주자
    if (this.flyCaught) { // 잡힌 뜬공: 돌아가거나, 밟고 있었다면 달릴지 정함
      if (r.k === 0) return; if (!r.retouched) { r.aim = at(r.k); return; } if (r.touched === r.k && r.s <= at(r.k) + 0.6 && r.k + 1 < ahead + (ahead === 9 ? 0 : 0) && this.outs < 3) { const m = this.room(r, r.k + 1); if (m > (r.k === 3 ? -0.05 : 0.35) || this.o.brave?.[r.id]) r.aim = at(r.k + 1); } return; }
    if (r.id === 'B' && this.o.send?.B && this.batRun && !(fly && c && c.slack > 0) && r.touched < 2) { r.through = false; r.round = true; r.aim = at(this.o.send.B); return; }
    if (r.id === 'B') { if (r.touched < 1) { const m = this.primary > 6 && !fly ? this.room(r, 2) : -1; r.through = !(this.primary > 6); if (!r.through) { r.aim = m > 0.35 && ahead > 2 ? at(2) : at(1); r.round = true; } else r.aim = B + 5; return; } }
    else if (fly) { if (outs >= 2) { r.aim = at(Math.min(4, r.k + 1)); if (r.s > at(r.k) + 15) r.aim = at(Math.min(4, r.k + 2)); return; } const deep = dst > (r.k === 3 ? 62 : r.k === 2 ? 82 : 100); r.aim = deep ? at(r.k) : at(r.k) + clamp(dst * 0.11, 2.5, 9.5); r.tagup = deep; return; }
    else if (this.forced(r)) { if (r.aim < at(r.k + 1)) r.aim = at(r.k + 1); if (this.primary <= 6 && r.touched === r.k) return; }
    else if (r.touched === r.k && r.s < at(r.k) + 14) { // 밀리지 않는 주자: 갈까 말까
      const m = this.room(r, r.k + 1), inf = this.primary <= 6, go = this.o.brave?.[r.id] ? true : outs === 2 ? inf ? (r.k === 3 ? m > -0.6 : m > 0) : true : inf ? (r.k === 3 ? m > 0.15 : r.k === 2 ? (c && c.q[0] > c.q[1] ? m > -0.1 : m > 0.5) : m > 0.2) : true; r.aim = go && r.k + 1 < ahead + (r.k + 1 === 4 ? 9 : 0) ? at(r.k + 1) : at(r.k) + (this.ball.mode === 'held' ? 0 : 2.8); if (!go) return; }
    if (this.o.send?.[r.id] && this.batted && !(fly && !this.landed)) { r.aim = at(this.o.send[r.id]); return; }                 // 주루 코치가 끝까지 돌리는 주자
    // 다음 베이스까지 더 갈까(외야로 빠진 공)
    const next = Math.ceil((r.s + 0.5) / B); if (r.id === 'B' && r.through) return;
    if (r.aim >= at(next) - 0.1 && at(next) - r.s < 9 && next < 4) { const m = this.room(r, next + 1); r.aim = m > (outs === 2 ? 0.2 : 0.4) && (next + 1 < ahead || next + 1 === 4) ? at(next + 1) : at(next); }
    if (r.touched === next - 1 && r.touched > r.k && r.s < at(r.touched) + 6 && r.v > 1 && r.aim < at(next)) { const m = this.room(r, next); if (m < 0.15) r.aim = at(r.touched); }
    if (this.onBase(r) && r.v < 0.5 && !this.forced(r)) { const k = this.onBase(r); if (k < 4 && k + 1 < ahead + (k === 3 ? 9 : 0) && this.ball.mode !== 'held' && this.primary > 6 && this.room(r, k + 1) > 0.7) r.aim = at(k + 1); }
  }
  // 투수가 서 있는 동안 주자가 몇 걸음 더 나갔다가 들어오기를 되풀이함. 멀리 나온 순간이 견제할 기회
  dance(r, D) { if (this.t < (r.danceT ?? 0)) return; r.far = !r.far; r.danceT = this.t + (r.far ? D.far : D.near) * (0.8 + this.r() * 0.5); r.aim = r.k * B + r.lead + (r.far ? D.a : -D.a); }
  runnerStep(r, dt) {
    const b = r.b; if (r.walkAt && this.t >= r.walkAt) { r.walkAt = 0; if (r.id === 'B') { r.box = false; r.goT = this.t; } r.aim = r.walkTo * B; }
    if (r.out || r.done) return this.runnerOff(r, dt);
    if (r.box) { b.step(dt, this.t); return; } if (r.id === 'B' && this.t < r.goT) { b.step(dt, this.t); return; }
    if (r.id === 'B' && !r.off) { b.stop(0.5); b.outfit = 'runner'; r.s = 0; r.off = [b.x, b.y]; b.base = 'Idle'; this.say('batdrop', { at: [b.x, b.y] }); }
    if (this.user.R === r.id && !this.auto && !this.dead && !r.walkTo) this.userRun(r, dt); else if (this.phase === 'live' && !this.dead && !r.walkTo && (r.think -= dt) <= 0) { r.think = 0.1; this.think(r, this.aheadOf(r)?.k ?? 9); }
    const D = this.phase === 'set' && !this.dead && this.o.dance?.[r.id]; if (D) this.dance(r, D);
    if (r.id === 'B') { if (r.line && r.s > B && r.aim > B + 5.5) { r.line = r.over = r.through = false; this.shift(r, B + 0.01); } else r.line = r.through || r.line && r.s > B - 0.3; }                 // 1루를 지나친 다음 2루로 마음을 바꾸면 그 자리에서 길을 갈아탐
    // 베이스에 서면 다음 베이스 쪽 모서리에 한 발을 올림(뒤에서 온 주자는 베이스 위에 멈춘 다음 옮겨 섬)
    const kb = Math.round(r.aim / B), stay = !r.through && kb >= 1 && kb <= 3 && Math.abs(r.aim - kb * B) < 0.02; if (stay && r.set !== kb && Math.abs(r.s - kb * B) < 0.25 && Math.abs(r.v) < 0.5) r.set = kb; const aim = stay && (r.set === kb || r.s > kb * B + 0.3) ? kb * B + (r.line ? 0.05 : REST[kb]) : r.aim;
    let d = aim - r.s; const sg = Math.sign(d) || 1, next = kb, last = Math.abs(r.aim - next * B) < 0.2; if (b.act?.name === 'Dust' && (Math.abs(d) > 0.6 || Math.abs(r.v) > 0.8)) b.stop(0.2);
    const slid = !!r.sl; if (slid) { // 슬라이딩: 고르게 느려져 베이스에 닿음
      this.slideStep(r, dt);
    } else {
      const vm = D ? 2.3 : r.vmax * (r.jog || 1); let vt = sg * vm; if (!r.through || r.touched >= 1 && r.s > B + 0.5) vt = sg * Math.min(vm, Math.sqrt(2 * 5.8 * Math.abs(d))); if (Math.abs(d) < 0.03) { vt = 0; } else if (stay && r.set === kb && Math.abs(d) < 0.7 && Math.abs(r.v) < 1.3) vt = sg * Math.min(1.1, Math.abs(vt));
      if (Math.abs(vt) > Math.abs(r.v) || vt * r.v < 0) r.v += (vt - r.v) * (1 - Math.exp(-dt / (vt * r.v < 0 ? 0.30 : this.pick && sg < 0 ? 0.36 : TAU))); else r.v = vt; const mv = r.v * dt; r.s += Math.abs(mv) > Math.abs(d) && Math.sign(mv) === sg ? d : mv;
      // 미끄러져 들어가기
      const far = next * B - EDGE[next] - r.s, gap = r.s - next * B - EDGE[next] - 2.22;
      if (last && next >= 2 && sg > 0 && far < 3.07 && far > 1.97 && r.v > 5.2 && (r.wantSlide ?? this.close(r, next))) this.slide(r, next);
      else if (last && next === r.k && next > 0 && next < 4 && sg < 0 && gap > 0 && gap < clamp((-r.v - 1.2) * 0.37, 0, 1.9) && this.close(r, next)) this.slide(r, next, true);
    }
    // 바깥으로 도는 길. 베이스 앞에서는 베이스 쪽으로 붙어 발이 그 위에 놓이게 함
    const leg = clamp(Math.floor(r.s / B), 0, 3), q = r.s - leg * B, go = r.aim > (leg + 1) * B + 1 && !r.through; if (go && q > B - 3.3) r.bend = leg + 1; if (r.bend && (r.s > r.bend * B + 3.05 || r.s < r.bend * B - 3.4 || Math.abs(r.v) < 1.5)) r.bend = 0; r.turn += clamp((r.bend ? 1 : 0) - r.turn, -4 * dt, 60 * dt);
    let oT = r.id === 'B' && leg === 0 ? (r.through ? 0.55 : r.round ? 0.4 + 2.4 * ss(q, 8, 19) * (1 - ss(q, 20, 26)) : 0.4) : go ? 2.2 * ss(q, 10, 20) * (1 - ss(q, 20.5, 26)) : r.s > B * 1.02 && q < 9 && r.v > 5 ? 1.3 * ss(q, 0.5, 4) * (1 - ss(q, 5, 9)) : 0.12;
    if (r.line && r.s > B) oT += (INTO[1] - oT) * (r.over ? 1 : 1 - ss(r.s, B, B + 3)); else { oT += (INTO[leg + 1] - oT) * ss(q, B - 5.5, B - 0.8); if (leg > 0) oT += (INTO[leg] - oT) * (1 - ss(q, 0.7, 3.2)); } this.side(r, oT, dt);
    // 발이 베이스를 밟을 때까지 남은 거리: 화면의 선수가 보폭을 맞춤
    b.mark = r.sl ? null : sg > 0 && r.v > 1 && r.aim > (leg + 1) * B - 0.3 && r.s < (leg + 1) * B - RC[leg + 1] ? { d: (leg + 1) * B - RC[leg + 1] - r.s, k: leg + 1 } : sg < 0 && r.v < -1 && last && next > 0 && r.s > next * B + EDGE[next] + 0.18 && !r.line ? { d: r.s - next * B - EDGE[next] - 0.18, k: -next } : null;
    if (!slid) this.putRunner(r, dt); if (!r.sl) { const vv = Math.abs(r.v); if (vv > 2.6 || vv > 0.7 && (r.k === 0 || Math.abs(d) > 2 && !D)) b.turn(yawOf(r.d[0] * r.v, r.d[1] * r.v), dt, vv > 2.6 ? 10 : 7); else { const e = this.ballAt(); b.turn(yawOf(e[0] - b.x, e[1] - b.y), dt, 5); } b.base = this.onBase(r) ? (r.tagup ? 'TagUp' : 'Idle') : 'Lead'; const V = [b.vx, b.vy]; if (b.act) b.step(dt, this.t); b.vx = V[0]; b.vy = V[1]; if (r.dustT && this.t > r.dustT && !b.act && Math.hypot(...V) < 0.2 && b.base === 'Idle') { r.dustT = 0; b.play('Dust', { blend: 0.35, keep: true }); } }
    // 베이스 닿음
    for (let k = r.touched + 1; k <= 4; k++) { if ((r.sl ? r.sl.k === k && !r.sl.head && r.sl.t >= r.sl.tc : r.s >= k * B - RC[k]) && this.batRunOK(r, k)) { const fc = this.forced(r); r.touched = k; if (r.miss === k) { r.missed = k; continue; } this.race(r, k, { footT: this.t, out: false, slide: !!r.sl, forced: fc }); if (k === 4) { r.done = true; r.free = !r.sl; this.ev.push({ t: this.t, type: 'score', who: r.k || 'B' }); this.say('score', { who: r.id, close: this.close(r, 4) }); if (!r.sl) r.v = 0; } else { this.ev.push({ t: this.t, type: 'reach', who: r.k || 'B', base: k }); this.say('safe', { who: r.id, base: k, forced: r.k === 0 ? k === 1 : false, close: this.close(r, k) }); } } else break; }
    if (this.flyCaught && r.k && !r.retouched && this.onBag(r, r.k)) { r.retouched = true; this.say('retouch', { who: r.id, base: r.k }); r.think = 0; }
    if (r.touched > r.k && r.s < r.touched * B - 1.5 && r.aim <= (r.touched - 1) * B + 0.1) { r.touched--; this.ev.push({ t: this.t, type: 'reach', who: r.k || 'B', base: Math.max(1, r.touched) }); }
    if (r.id === 'B' && r.touched === 1 && r.through && r.s > B + 4.6) { r.over = true; r.through = false; r.aim = B; r.jog = 0.35; r.done1 = true; }
    if (r.over && Math.abs(r.s - B) < 0.3) r.over = false, r.jog = 1;
  }
  // 누운 주자가 일어서며 지나갈 자리(지금 자리에서 베이스까지)와 수비수 사이의 거리, 그 자리에서 수비수 쪽
  rise(r, f) { const a = r.b.p, b = r.b.at([0, MOVE.SlideUp.move[1]]), dx = b[0] - a[0], dy = b[1] - a[1], u = clamp(((f.x - a[0]) * dx + (f.y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), q = [a[0] + dx * u, a[1] + dy * u]; return [dist(f.p, q), q]; }
  // 태그나 송구를 마친 수비수가 한 걸음 물러서 주자가 일어설 자리를 내줌
  stepOff(f, me) {
    const a = f.act; if (f.grab || f.throwing || a && a.t < (a.name === 'TagLow' ? MOVE.TagLow.tag + 0.34 : (CUT[a.name] ?? a.dur) + 0.25) || me && !this.auto && (this.input.base || Math.hypot(...(this.input.move || [0, 0])) > 0.3)) return false;
    const o = f.back; if (o && this.t < o.t) { f.go(o.q[0], o.q[1], { v: 1.9, face: o.face, shuffle: 9 }); return true; }
    const r = this.R.find((x) => x.sl && !x.sl.up && x.sl.t >= x.sl.T - 0.02 && this.rise(x, f)[0] < 0.92); if (!r || f === this.holder && this.R.some((x) => x !== r && !x.out && !x.done && !x.box && Math.abs(x.v) > 1)) return false;
    const [d, q] = this.rise(r, f), n = d > 0.08 ? [(f.x - q[0]) / d, (f.y - q[1]) / d] : [-r.d[1], r.d[0]]; if (a) f.stop(0.34); f.want = null; f.face = undefined; f.back = { t: this.t + 0.62, q: [q[0] + n[0] * 1.08, q[1] + n[1] * 1.08], face: yawOf(-n[0], -n[1]) }; f.go(...f.back.q, { v: 1.9, face: f.back.face, shuffle: 9 }); return true;
  }
  slideStep(r, dt) {
    const b = r.b, S = r.sl, s0 = r.s; S.t += dt; if (!S.up) { r.s = this.slidAt(S, S.t); r.v = (r.s - s0) / Math.max(dt, 1e-4); } this.putRunner(r, dt); const p0 = [b.x, b.y, b.vx, b.vy, b.yaw]; b.step(dt, this.t); [b.x, b.y, b.vx, b.vy, b.yaw] = p0;
    if (S.t >= S.T && !S.up && S.t < S.T + 1.2 && this.phase !== 'over' && Object.values(this.F).some((f) => this.rise(r, f)[0] < 0.78)) { r.v = 0; r.s = S.s1; return; }
    if (S.t >= S.T && !S.up) { S.up = true; r.v = 0; r.s = S.s1; b.play(S.head ? 'RiseHead' : 'SlideUp', { blend: S.head ? 0.14 : 0.2, keep: true, hold: true }); }
    if (S.up && !b.busy(0.03)) { r.sl = null; r.v = 0; const p = b.at([0, MOVE[b.act.name].move[1]]); b.act = null; b.slide = null; b.n++; b.outBlend = 0.25; b.x = p[0]; b.y = p[1]; if (!r.out && !r.done) { this.shift(r, S.head ? S.k * B + REST[S.k] : S.k * B - (S.k === 2 ? 0 : 0.2)); r.set = S.k; r.dustT = this.t + 0.9; } }
  }
  // 아웃되거나 홈에 들어온 뒤: 달리던 힘으로 조금 더 가다가 천천히 더그아웃으로
  runnerOff(r, dt) {
    const b = r.b; if (r.sl) { this.slideStep(r, dt); return; } if (r.box) { b.step(dt, this.t); if (!b.busy(0.05)) { if (b.act) b.stop(0.4); r.box = false; r.free = true; } return; }
    if (b.act && !b.act.keep) { b.step(dt, this.t); if (b.busy(0.02)) return; b.stop(0.3); }
    if (!r.free && r.out && r.keep === 1 && r.id === 'B' && r.off && r.s < B + 3.4) { r.v += (r.vmax - r.v) * (1 - Math.exp(-dt / TAU)); r.s += r.v * dt; r.through = r.line = true; r.o += clamp((r.s < B ? 0.55 + (INTO[1] - 0.55) * ss(r.s, B - 5.5, B - 0.8) : INTO[1] + (0.12 - INTO[1]) * ss(r.s, B, B + 3)) - r.o, -3.4 * dt, 3.4 * dt); b.mark = r.s < B - RC[1] ? { d: B - RC[1] - r.s, k: 1 } : null; if (r.s >= B - RC[1]) { const x = this.races.find((q) => q.who === 'B' && q.base === 1); if (x?.est) { x.footT = this.t; x.est = false; } } this.putRunner(r); b.turn(yawOf(r.d[0], r.d[1]), dt, 10); return; }
    if (!r.free && r.keep >= 2 && !r.slid && r.v > 4.4 && r.keep * B - r.s < 8 && r.keep * B - r.s > 2.2) { // 베이스 바로 앞에서 아웃된 주자는 하던 대로 미끄러져 들어감
      if (r.keep * B - EDGE[r.keep] - r.s < 3.07) { r.slid = true; this.slide(r, r.keep); this.slideStep(r, dt); return; } r.s += r.v * dt; r.o += clamp(0.75 - r.o, -3 * dt, 3 * dt); this.putRunner(r); b.turn(yawOf(r.d[0], r.d[1]), dt, 8); return; }
    const h = this.state.half === 'bottom' ? [16, -9.5] : [-9.5, 16];
    if (!r.free && r.off !== null && Math.abs(r.v) > 1.4) { // 아웃된 타자는 달리던 쪽으로 힘을 빼며 더 가다가 더그아웃 쪽으로 휘어 감
      const g = Math.sign(r.v), v = Math.max(0, Math.abs(r.v) - 4.4 * dt), y = (r.veer ??= yawOf(r.d[0] * g, r.d[1] * g)) + clamp(wrap(yawOf(h[0] - b.x, h[1] - b.y) - (r.veer ?? 0)), -0.8 * dt, 0.8 * dt); r.veer = y; r.v = g * v; b.vx = Math.sin(y) * v; b.vy = -Math.cos(y) * v; b.x += b.vx * dt; b.y += b.vy * dt; b.turn(y, dt, 8); return; }
    r.free = true; b.acc = 4.5; b.base = 'Idle'; b.go(...this.around(b, h), { v: 2.3 }); b.want = null; b.step(dt, this.t);
  }
  // 걸어 나가는 길을 막고 선 사람이 있으면 옆으로 비켜 돌아감
  around(b, to) {
    const L = Math.hypot(to[0] - b.x, to[1] - b.y) || 1, d = [(to[0] - b.x) / L, (to[1] - b.y) / L]; let near = 1.7, w = null;
    for (const o of [...Object.values(this.F), ...Object.values(this.U)]) { const x = o.x - b.x, y = o.y - b.y, fw = x * d[0] + y * d[1], sd = y * d[0] - x * d[1]; if (fw > -0.2 && fw < near && Math.abs(sd) < 0.8) { near = fw; w = [o, sd > 0 ? -1 : 1]; } }
    return w ? [w[0].x + (d[0] * 0.25 - d[1] * w[1]) * 1.0, w[0].y + (d[1] * 0.25 + d[0] * w[1]) * 1.0] : to;
  }
  batRunOK(r, k) { return this.phase === 'live' || this.phase === 'steal'; }
  close(r, k) { // 접전인가: 공이 그 베이스로 오고 있거나 와 있음
    const b = this.ball; if (b.mode === 'live' && b.thrown) return b.k === k || (b.to && dist(b.to.p, BAG[k]) < 6); if (b.mode === 'held' && this.holder) return dist(this.holder.p, BAG[k]) < 9 || this.holder.throwing?.k === k; return false; }

  // ── 판정 ──
  out(who, how, by, base = 0, o = {}) {
    if (this.outs >= 3) return; const r = this.runner(who); if (r) { if (r.out || r.done) return; r.out = true; r.outT = this.t; r.outHow = how; r.keep = how === 'force' || how === 'batter_before_first' ? base : 0; }
    if (this.retired.includes(who)) return; this.retired.push(who); this.outs++; this.ev.push({ t: this.t, type: 'out', who: who === 'B' ? 'B' : +who[1], how: how === 'infield_fly' ? 'fly' : how }); this.say('out', { who, how, by, base, outs: this.outs, ...o }); if (this.outs >= 3) this.endAt = this.t + 1.6; for (const q of this.R) q.think = 0;
  }
  judgeFair(at, air) { const E = this.ball.tr.events, tb = this.t - this.ball.t0, f = {}; if (E.hitPole && tb >= E.hitPole.t) f.hitPole = true; if (E.firstLand && tb >= E.firstLand.t) f.firstLand = [E.firstLand.x, E.firstLand.y]; if (E.passedBase && tb >= E.passedBase.t) f.passedBase = E.passedBase.side; if (E.hitBase && tb >= E.hitBase.t) f.hitBase = true; if (at) { if (air && !f.firstLand) f.touchedInAir = at; else f.touchedAt = at; } if (E.settled && tb >= E.settled.t) f.settled = [E.settled.x, E.settled.y]; this.fair = R.fairFoul(f); this.fairWhy = f; this.say(this.fair, { why: f }); return this.fair; }
  ballStep() { // 타구가 땅에 닿음·베이스를 지남·담장을 넘음
    const b = this.ball; if (b.mode !== 'live' || !b.batted) return; const E = b.tr.events, tb = this.t - b.t0;
    if (this.o.derby) return this.derbyStep(E, tb);
    if (!this.landed && E.firstLand && tb >= E.firstLand.t) { this.landed = true; this.say('land', { at: [E.firstLand.x, E.firstLand.y] }); for (const r of this.R) { r.think = 0; r.tagup = false; } }
    if (E.overFence && tb >= E.overFence.t) { this.fair ??= 'fair'; const gr = this.landed; return this.kill(gr ? 'ground_rule_double' : 'home_run'); }
    if (E.outOfPlay && tb >= E.outOfPlay.t) { this.fair = 'foul'; return this.kill('foul'); }
    if (E.hitPole && tb >= E.hitPole.t) { this.fair = 'fair'; return this.kill('home_run'); }
    if (!this.landed && !this.iflyT && this.h && this.state.bases[0] && this.state.bases[1] && this.outs < 2 && !this.bunt && this.vel()[2] < 0.5) { // 인필드 플라이: 꼭대기에서 선언
      this.iflyT = this.t; const c = this.catchPlan, L = E.firstLand; if (c?.air && this.primary <= 6 && this.h.angle > 26 && L && L.x > -0.3 && L.y > -0.3 && !c.dive && c.slack > 0.3) { this.ifly = true; this.say('infieldfly', { at: c.q, by: this.primary }); this.out('B', 'infield_fly', this.primary); this.batRun = false; } }
    if (this.touchT === null && this.fair !== 'foul') for (const r of this.R) { if (r.out || r.done || r.box || r.id === 'B' || !(this.o.hitRunner || this.user.R === r.id)) continue; const q = this.ballAt(); if (q[2] < 1.75 && dist(q, r.b.p) < 0.42) { this.touchT = this.t; this.runnerHit(r, q); return; } }
    if (this.fair === null && this.landed) { const L = E.firstLand, far = L.x > B || L.y > B; if (far || (E.passedBase && tb >= E.passedBase.t) || (E.hitBase && tb >= E.hitBase.t) || (E.settled && tb >= E.settled.t)) { if (this.judgeFair() === 'foul') this.kill('foul'); } }
  }
  // 타격 연습: 공이 처음 떨어진 곳까지의 거리와 홈런·파울만 가림
  derbyStep(E, tb) {
    const L = E.firstLand, X = E.overFence || E.hitPole, O = E.outOfPlay; if (tb >= (X || O)?.t) carryOn(this.ball.tr); if (this.drive) return; if (X && !L && tb >= X.t && !this.over_) { this.over_ = true; this.fair = 'fair'; this.say('dead', { why: 'home_run' }); }
    const past = this.ball.tr.past, at = L && tb >= L.t ? L : O && tb >= O.t && !this.over_ ? O : this.over_ && tb >= (past.hits[0]?.t ?? X.t + 1.2) + 0.3 ? past.hits[0] || this.ball.tr.end : null; if (!at) return;
    if (!this.over_) { // 땅볼은 앞으로 굴러갈 길까지 내다보고 가림
      this.landed = true; const end = E.settled || this.ball.tr.end, why = { firstLand: [at.x, at.y], hitBase: !!E.hitBase, passedBase: E.passedBase?.side, settled: [end.x, end.y] }; this.fair = R.fairFoul(why); this.say(this.fair, { why }); this.say('land', { at: [at.x, at.y] }); } this.drive = { at: [at.x, at.y], d: this.over_ ? past.carry : Math.hypot(at.x, at.y), fair: this.fair, hr: !!this.over_, sign: !!past?.sign, far: at.k === 'ground' && !!past?.out }; this.endAt = this.t + 1.0;
  }
  passedInfielder(q) { const D = Math.hypot(q[0], q[1]); return [3, 4, 5, 6].some((n) => { const f = this.F[n], d = Math.hypot(f.x, f.y), k = d / D; return D > d + 0.6 && dist([q[0] * k, q[1] * k], f.p) < 2.0; }); }
  runnerHit(r, q) { // 타구가 주자에게 맞음
    const through = this.passedInfielder(q); this.say('runnerhit', { who: r.id, at: q, through }); if (through) { this.touchT = null; r.immune = true; return; } this.out(r.id, 'hit_by_ball', 0, 0, { at: q }); this.dead = 'runnerhit'; this.hitWho = r.k; this.ball = { mode: 'live', tr: simulate(q, [(this.r() - 0.5) * 3, (this.r() - 0.5) * 3, 1.5], { maxT: 5 }), t0: this.t, ev: {}, loose: true }; this.award({ B: 1 }, 0.8, 0.5); this.endAt = this.t + 4.2;
  }
  kill(why) { if (this.dead) return; this.dead = why; if (this.ball.mode === 'live') carryOn(this.ball.tr); this.endAt = this.t + (why === 'foul' ? (this.o.brisk ? 0.95 : 1.2) : 2.2); this.say('dead', { why }); if (why === 'home_run' || why === 'ground_rule_double') for (const r of this.R) if (!r.out && !r.done) { r.jog = 0.62; r.aim = why === 'home_run' ? 4 * B : Math.min(4, r.k + 2) * B; r.through = false; } if (why === 'foul') for (const r of this.R) { if (r.id !== 'B') { r.aim = r.k * B; r.jog = 0.4; } else r.v = 0; } }
  settle(dt) { // 플레이가 끝났나
    if (this.phase === 'over' || this.hold > this.t) return; if (this.endAt && this.t >= this.endAt) return this.finish(); if (this.dead || this.phase !== 'live') return;
    const h = this.holder, act = this.R.some((r) => !r.out && !r.done && !r.box && (Math.abs(r.v) > 0.9 && !(r.over && r.touched === 1 && this.t - (r.overT ??= this.t) > 0.8) || (this.onBase(r) === null && !r.over) || this.mustRetouch(r))); if (h && !act && !h.throwing) { this.idle += dt; if (this.idle > (this.o.brisk ? 0.6 : 0.9)) this.finish(); } else this.idle = 0; if (this.t - (this.hitT ?? 0) > 22) this.finish();
  }
  finish() {
    if (this.phase === 'over') return; this.phase = 'over'; const st = this.state; let res; if (this.o.derby && this.batted) { this.result = { state: st, runs: 0, call: 'derby' }; this.say('end', { runs: 0, outs: this.outs }); this.onEnd?.(this.result); return; } if (!this.batted || this.dead === 'balk') { res = this.dead === 'balk' ? R.balk(st) : this.pitchResult(); this.result = res; this.say('end', { runs: res.runs, outs: this.outs }); this.onEnd?.(res); return; }
    if (this.dead === 'home_run') res = { ...R.homeRun(st), call: 'home_run' }; else if (this.dead === 'ground_rule_double') res = { ...R.groundRuleDouble(st), call: this.dead }; else if (this.dead === 'foul') res = { ...R.applyPitch(st, this.bunt ? 'foul_bunt' : 'foul'), runs: 0, call: 'foul' }; else if (this.dead === 'runnerhit') { const b2 = [...st.bases]; b2[this.hitWho - 1] = false; const s2 = { ...st, bases: b2, outs: st.outs + 1, score: { ...st.score } }; res = s2.outs >= 3 ? { state: R.endHalfIfNeeded(s2), runs: 0, call: 'runnerhit' } : { ...R.awardForced(s2), call: 'runnerhit' }; }
    else { // 마지막에 있던 베이스
      for (const r of [...this.R].sort((a, b) => a.k - b.k)) if (!r.out && !r.done && r.touched && this.R.some((q) => q !== r && q.k > r.k && !q.out && !q.done && q.touched === r.touched)) this.out(r.id, 'tag', this.holder?.no || 0, r.touched, { two: true });      // 한 베이스에 둘이 서면 뒤 주자가 아웃
      for (const r of this.R) if (!r.out && !r.done && r.touched > r.k) this.ev.push({ t: this.t, type: 'reach', who: r.k || 'B', base: r.touched }); res = { ...R.resolvePlay(st, this.ev), call: 'play' }; }
    this.result = res; this.say('end', { runs: res.runs, outs: this.outs }); this.onEnd?.(res);
  }

  // ── 한 걸음 ──
  step(dt) {
    if (this.phase === 'over') return; this.t += dt; const F = this.F;
    this.runTodo(); this.pitchStep(dt); this.boxStep();
    this.ballStep(); this.chase(dt);
    for (const n in F) { const f = F[n]; if (f.throwing && this.t >= f.throwing.t) this.release(f); this.recvStep(f); if (f.grab && this.t >= f.grab.t && this.ball.mode === 'live' && !this.dead) this.secure(f, f.grab); this.tagStep(f); this.fielderThink(f, dt); this.stand(f); this.markBag(f); if (n === '1' && f.act?.hold && f.act.name.startsWith('Pitch') && f.act.t >= f.act.dur - 0.01) { f.stop(0.5); f.base = 'Ready'; } f.step(dt, this.t); if (n === '1') f.h = f.act?.name.startsWith('Pitch') ? f.h : groundH(f.x, f.y); }
    for (const r of this.R) this.runnerStep(r, dt); this.settle(dt); this.umpStep(dt); this.makeWay(dt); if (this.tape && (this.tape.length === 0 || this.t - this.tape[this.tape.length - 1].t > 0.0155)) { this.tape.push(tapeFrame(this)); if (this.phase === 'set' && this.tape.length > 40) this.tape.shift(); }
  }
  // 플레이가 끝난 뒤: 달리던 몸은 천천히 멈추고 수비는 제자리로 걸어간다. 기록에는 남기지 않음
  after(dt) {
    if (!this.rest) { this.rest = this.t; for (const n in this.F) { const f = this.F[n]; f.want = null; f.throwing = f.tagging = null; f.halt(); } } this.t += dt; const w = this.t - this.rest, b = this.ball;
    for (const n in this.F) {
      const f = this.F[n], h = this.POS[n], A = f.act; if (f === this.hero) { f.halt(); f.eye = null; f.step(dt, this.t); continue; } if (f.grab && this.t >= f.grab.t && b.mode === 'live') { this.ball = { mode: 'held', by: f.no, t: this.t }; this.holder = f; } if (this.t >= (f.grab?.t ?? 0)) f.grab = null;
      if (A && (A.hold && A.t >= A.dur - 0.02 || w > 1.2 && A.rate < 0.3)) f.stop(0.45); f.eye = this.holder && this.holder !== f ? [this.holder.x, this.holder.y, 1.2] : [18.4 * S2, 18.4 * S2, 1.4];
      if (!f.act) { if (f.speed < 0.3 || w > 0.8) f.base = 'Idle'; if (w > 0.75 + (n * 0.37) % 0.9 && dist(f.p, h) > 0.5) f.go(h[0], h[1], { v: n > 6 ? 3.0 : 1.9, shuffle: 1.0 }); } f.step(dt, this.t); if (n === '1') f.h = groundH(f.x, f.y);
    }
    for (const r of this.R) if (r.b === this.hero) r.b.step(dt, this.t); else this.runnerStep(r, dt); this.umpStep(dt); this.makeWay(dt);
  }
  run(max = 25, dt = 1 / 60) { const end = this.t + max; while (this.phase !== 'over' && this.t < end) this.step(dt); return this.result; }
}
for (const M of [Pitching, Umpires, Control]) Object.defineProperties(Play.prototype, Object.getOwnPropertyDescriptors(M));
