// 게임 한 판: 상황을 깔고, 사람의 손짓을 선수에게 전하고, 1인칭 화면과 느린 순간, 다시 보기를 이끈다.
import * as THREE from 'three';
import { Eye } from './eye.js';
import { Director } from './director.js';
import { Marks } from '../gfx/marks.js';
import { newPlay, outsOf } from './deal.js';
import { Tape } from '../sim/tape.js';
import { B, BAG, uv, rng, NAME, BASE_KO } from '../sim/base.js';
import { MOVE, yawOf, dist, clamp } from '../sim/body.js';

const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt * k)), V = new THREE.Vector3();
export const THINK = [6.5, 3.4, 1.2];                                             // 판단할 때 느려지는 시간(초, 실제 시간): 쉬움·보통·어려움

export class Game {
  constructor({ stage, hud, input, sound }) {
    this.S = stage; this.hud = hud; this.in = input; this.snd = sound; this.eye = new Eye(); this.marks = new Marks(stage.scene); this.dir = new Director(stage); this.mode = 'idle'; this.ts = 1; this.level = 1; this.clock = 0; this.fov = 62; this.F = new THREE.Vector3(); this.tips = true;
    input.onKey = (c) => this.key(c); hud.on = (a, v) => this.act(a, v);
  }
  get me() { return this.S.cast.me; }
  get body() { const P = this.play, u = P?.user; if (!u) return null; return u.F ? P.F[u.F] : u.R ? P.runner(u.R)?.b : u.U !== undefined ? P.U[u.U] : null; }
  get meTag() { const u = this.sit.user; return u.F ? String(u.F) : u.R || (u.U !== undefined ? 'U' + u.U : null); }

  // ── 시작 ──
  load(sit) { this.sit = sit; this.reset(); this.mode = 'brief'; this.hud.brief(sit); this.intro = 0; this.marks.clear(); }
  reset() {
    const s = this.sit, P = (this.play = newPlay(s, { input: { assist: this.level, easy: this.level === 0 } })); P.onEvent = (e) => this.event(e); this.tape = null; this.over = 0; this.ts = 1; this.think = 0; this.sel = 0; this.pitched = false; this.dec = null; this.tick = 0; this.asked = null; this.keep = 0; this.thrown = false;
    this.net(true); this.S.cast.bind(P, { order: s.order ?? 3 }); this.S.cast.setMe(this.meTag); this.S.cast.sync(0, this.S.cam); const b = this.body; this.eye.reset(b ? b.yaw : 0); this.hud.score(P.state, s.teams); this.board(P.state);
  }
  board(st) { const a = this.S.cast, d = st.half === 'top' ? 'home' : 'away', o = d === 'home' ? 'away' : 'home', nm = (t) => { const x = a.of(t); return x?.o?.name || ''; }; this.S.park.board?.draw({ inning: st.inning, top: st.half === 'top', score: [st.score.away, st.score.home], lines: this.sit.lines || [[0, st.score.away], [st.score.home, 0]], hits: [st.score.away + 3, st.score.home + 2], b: st.balls, s: st.strikes, o: st.outs, bases: st.bases.map(Boolean), pitcher: nm('1'), batter: nm('B'), msg: o && '' }); }
  begin() { this.mode = 'set'; this.wait = this.sit.wait ?? 1.1; this.hud.play(this.sit); this.hud.prompt(this.sit.cue || this.sit.goal, this.sit.tag); this.eye.fresh = false; this.snd?.play('ready'); }
  again() { this.reset(); this.hud.clear(); this.marks.clear(); this.begin(); }

  net(v) { const n = this.S.park.net; if (n) n.visible = v; }                                    // 중계 카메라 앞을 가리는 그물은 다시 보기에서 숨김

  // ── 손짓 ──
  key(c) {
    if (this.mode === 'brief' && (c === 'Enter' || c === 'Space')) return this.act('start'); if (this.mode === 'result') { if (c === 'Enter') return this.act('next'); if (c === 'KeyR') return this.act('again'); return; } if (this.mode === 'replay' && (c === 'Enter' || c === 'Space' || c === 'Escape')) return this.act('skip');
    const n = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4, KeyH: 4 }[c]; const u = this.sit?.user || {}; if (n && u.F) return this.act('base', n); if (c === 'Space') return this.act('main'); if (c === 'KeyE') return this.act('alt'); if (c === 'KeyQ') return this.act('alt2'); if (c === 'KeyF') return this.act('slide'); if (c === 'Escape') this.act('pause');
  }
  act(a, v) {
    const P = this.play, I = P?.input, u = this.sit?.user || {}; if (a === 'start' && this.mode === 'brief') return this.begin(); if (a === 'again') return this.again(); if (a === 'skip') return this.endReplay(); if (a === 'next' || a === 'quit' || a === 'pause' || a === 'whatif') return this.onAct?.(a, v); if (!P || !['set', 'live'].includes(this.mode)) return;
    if (a === 'base' && (u.F)) { if (P.holder === this.body && P.phase === 'set') return; I.base = I.base === v ? 0 : v; this.sel = I.base; this.hud.pad.select(I.base); this.snd?.play('tick'); }
    else if (a === 'dive') { I.dive = true; setTimeout(() => (I.dive = false), 350); }
    else if (a === 'go' || a === 'back' || a === 'stop') { if (P.phase === 'set' && a === 'go' && !this.sit.steal) return; I.run = a; this.snd?.play('tick'); this.dec = a; }
    else if (a === 'slide') I.slide = true;
    else if (a === 'call') { const c = P.umpCall(v); this.hud.calls?.(null); this.called(c); }
    else if (a === 'main') { if (u.F && u.F !== 1) this.act('dive'); else if (u.R && u.R !== 'B') this.act('go'); else if (u.U !== undefined) this.act('call', this.sit.calls?.[0]); }
    else if (a === 'alt' && u.R) this.act('back'); else if (a === 'alt2' && u.R) this.act('stop');
  }

  // ── 매 프레임 ──
  frame(dt) {
    dt = Math.min(dt, 0.05); this.clock += dt; const m = this.mode; if (m === 'idle') return; if (m === 'replay' || m === 'result') return this.replayFrame(dt);
    const P = this.play, cast = this.S.cast, I = P.input;
    if (m === 'set') { this.wait -= dt; if (this.wait <= 0 && !this.pitched) { this.pitched = true; this.mode = 'live'; this.sit.start ? this.sit.start(P, this) : P.pitch({ ...this.sit.pitch, ...(this.sit.hit && this.sit.user.R !== 'B' ? { swing: { clip: this.sit.swing || this.sit.clip, hit: this.sit.hit } } : {}) }); } }
    this.intent(P, I); this.ts = ease(this.ts, this.pace(P, dt), this.ts > 0.6 ? 14 : 7, dt); const sdt = dt * this.ts; if (m !== 'brief') { const n = Math.max(1, Math.ceil(sdt / (1 / 60))); for (let i = 0; i < n; i++) P.step(sdt / n); } else P.step(sdt);
    cast.sync(sdt, this.S.cam); this.camera(dt, sdt, m === 'brief'); this.guides(P); this.marks.update(dt); this.hud.frame(this, dt); this.snd?.listen?.(this, dt);
    this.S.park.update?.(dt); this.focus(); this.S.render(); if (m === 'live' && P.phase === 'over') { this.over += dt; if (this.over > 0.35) this.finish(); }
  }
  focus() { const c = this.S.cam, a = this.me; c.getWorldDirection(V); this.S.park.follow(this.F.set(c.position.x, 0, c.position.z).addScaledVector(V.setY(0).normalize(), a ? 6 : 14), a ? 10 : 16); }
  intent(P, I) { // 화면 기준 손짓 → 경기장 방향
    const v = this.in.vec(), l = this.in.takeLook(); if (l[0] || l[1]) this.eye.drag(l[0], l[1]); if (!v) { I.move = null; return; } const d = this.eye.dir(), r = [-d[1], d[0]]; I.move = [d[0] * v[1] + r[0] * v[0] * -1, d[1] * v[1] + r[1] * v[0] * -1];
  }
  pace(P, dt) { // 판단의 순간에는 시간이 느려짐
    if (this.mode !== 'live') return 1; const u = P.user, b = this.body; if (P.phase !== 'live' || P.dead || P.endAt) return 1; const lim = THINK[this.level]; let want = false;
    if (u.F && P.holder === b && !b.throwing && !P.input.base && P.options(b).some((o) => o.m > -0.5) && this.think < lim) want = true;
    if (u.R && u.R !== 'B' && !this.dec && P.hitT !== null && P.t - P.hitT > 0.12 && this.think < lim) want = true;
    if (want) { this.think += dt; if (!this.asked) { this.asked = P.t; this.hud.decide(u.F ? '어디로 던질까요?' : this.sit.ask || '어떻게 할까요?', lim); } this.hud.timer(1 - this.think / lim); return u.F ? 0.14 : 0.2; }
    if (this.asked) { this.asked = null; this.hud.decide(null); } return 1;
  }
  lookAt(P) { // 지금 봐야 할 곳
    const u = P.user, b = this.body, ball = this.S.cast.ballP || P.ballAt(), home = [0.4, 0.4, 1.0];
    if (u.F) {
      const gb = b.grab; if (gb && gb.t - P.t < 0.5) { this.keep = 0.42; this.keepP = gb.q; return gb.t - P.t < 0.34 ? gb.q : ball; } if (this.keep > 0 && P.holder === b) return ball;
      if (P.phase !== 'live') return u.F === 2 ? [MOUND[0], MOUND[1], 1.6] : home; if (P.holder === b) { const k = b.throwing?.k || P.input.base; if (typeof k === 'number' && k) return [BAG[k][0], BAG[k][1], 1.1]; const L = P.options(b).sort((x, y) => y.m - x.m).slice(0, 2).map((o) => BAG[o.k]); if (!L.length) return [18, 18, 1.2]; const dx = L.reduce((s, q) => s + (q[0] - b.x) / (dist(q, b.p) || 1), 0), dy = L.reduce((s, q) => s + (q[1] - b.y) / (dist(q, b.p) || 1), 0); return [b.x + dx * 12, b.y + dy * 12, 0.9]; }
      return ball;
    }
    if (u.R) { if (P.phase !== 'live') return u.R === 'B' ? [MOUND[0], MOUND[1], 1.6] : [MOUND[0], MOUND[1], 1.5]; const r = P.runner(u.R), v = Math.abs(r.v), slow = this.asked || v < 2.5 || P.t - P.hitT < 0.7; if (slow) return ball; const k = clamp(Math.round(r.aim / B), 1, 4), t = BAG[k], d = dist(t, b.p); return d < 1.5 ? ball : [t[0], t[1], d > 9 ? 1.1 : 0.4]; }
    if (u.U === 0) { if (P.phase !== 'live') return [...uv(2.5, 0), 0.95]; return ball; }
    if (u.U) { const mine = [BAG[u.U][0], BAG[u.U][1], 0.45], bl = P.ball; if (P.phase !== 'live') return home; if (bl.thrown && bl.k === u.U && bl.mode === 'live') { const g = bl.to?.grab, w = g ? clamp((g.t - P.t - 0.12) / 0.4, 0, 1) : 0; return [mine[0] + (ball[0] - mine[0]) * w * 0.35, mine[1] + (ball[1] - mine[1]) * w * 0.35, 0.5 + w * 0.5]; } if (P.races.length) return mine; return ball; }
    return ball;
  }
  camera(dt, sdt, brief) {
    const P = this.play, a = this.me, cam = this.S.cam; if (!a) { this.dir.live(dt, P, this.S.cast.ballP); return; } const u = P.user; let fov = 62; if (P.phase !== 'live') fov = u.U === 0 ? 50 : u.F && u.F > 6 ? 46 : u.R === 'B' ? 50 : 56; else if (P.holder === this.body) fov = 70; else if (u.U && P.ball.thrown) fov = 44; else if (u.R && Math.abs(P.runner(u.R).v) > 4) fov = 68;
    if (P.holder === this.body) this.keep -= dt; const L = this.lookAt(P); this.eye.update(cam, a, dt, { look: L, fov, rate: this.body.grab ? 15 : this.asked ? 6 : 10, max: 9, hold: !this.in.p.size });
    if (brief) { // 어깨 너머에서 천천히 내 눈으로 들어감
      this.intro = Math.min(1, this.intro + dt / 0.01) && this.intro + dt; const t = this.intro, b = this.body, k = Math.sin(t * 0.25) * 0.35, yw = b.yaw + Math.PI + 0.55 + k, d = 3.4, p = [b.x + Math.sin(yw) * d, b.y - Math.cos(yw) * d, 1.75]; cam.position.set(p[0], p[2], -p[1]); cam.lookAt(b.x + Math.sin(b.yaw) * 6, 1.0, -(b.y - Math.cos(b.yaw) * 6)); cam.fov = 40; cam.updateProjectionMatrix(); a.a.hideHead(false); this.dive = 0; if (a.fp) a.fp.on = false;
    } else if (this.dive < 1) { this.dive = Math.min(1, this.dive + dt / 0.75); const e = this.dive * this.dive * (3 - 2 * this.dive); if (!this.from) this.from = { p: this.last.p.clone(), q: this.last.q.clone(), f: this.last.f }; cam.position.lerpVectors(this.from.p, cam.position, e); cam.quaternion.slerpQuaternions(this.from.q, cam.quaternion, e); cam.fov = this.from.f + (cam.fov - this.from.f) * e; cam.updateProjectionMatrix(); this.eye.fov = cam.fov; if (e > 0.72) { a.a.hideHead(true); if (a.fp) a.fp.on = true; } if (this.dive >= 1) this.from = null; }
    (this.last ||= { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 50 }).p.copy(cam.position); this.last.q.copy(cam.quaternion); this.last.f = cam.fov;
  }
  guides(P) { // 바닥 표시
    const u = P.user, M = this.marks, G = u.F && this.level < 2 ? P.guide : null; M.landing(null); M.goal(null); for (let i = 0; i < 4; i++) M.beam(i, null); if (this.mode === 'brief' || P.dead) return;
    if (G && P.holder !== this.body) { if (G.kind === 'ball') { if (G.air) M.landing(G.q, G.t - P.t); else M.goal(G.at, 0.8); } else if (G.kind === 'base') M.beam(0, BAG[G.base]); else M.goal(G.at, 1.1, '#ffffff'); }
    if (u.F && P.holder === this.body && P.phase === 'live') { const k = P.input.base; if (k) M.beam(1, BAG[k]); }
    if (u.R && u.R !== 'B' && P.phase === 'live') { const r = P.runner(u.R), k = clamp(Math.round(r.aim / B), 1, 4); if (!r.out && !r.done && Math.abs(r.aim - r.s) > 1) M.beam(1, BAG[k]); }
  }
  event(e) {
    this.snd?.event?.(e, this); this.hud.event(e, this); this.sit.on?.(e, this.play, this); if (e.k === 'hit') { this.eye.shake = this.sit.user.R === 'B' ? 1.2 : 0.2; } if (e.k === 'catch' && e.by === this.sit.user.F) this.eye.shake = 0.5; if (e.k === 'throw' && e.by === this.sit.user.F) { this.sel = 0; this.thrown = true; this.hud.pad.select(0); }
    if (e.k === 'catch' && e.by === this.sit.user.F) this.thrown = false;
  }
  called(c) { const a = c.ask; this.hud.called(c, a); if (this.sit.oneCall !== false && a) this.play.endAt ??= this.play.t + 1.6; }

  // ── 끝: 다시 보기와 풀이 ──
  finish() {
    const P = this.play; this.mode = 'replay'; this.marks.clear(); this.marks.update(1); this.res = this.sit.judge ? this.sit.judge(P, this) : { ok: true, stars: 3, title: '끝', why: '' }; this.onResult?.(this.res); this.hud.clear(); this.S.cast.setMe(null); this.net(false); this.tape = new Tape(P); this.S.cast.bind(this.tape, { order: this.sit.order ?? 3 }); this.dir.start(this.tape, P, this.sit, this.res); this.hud.replay(this.res, this.dir); this.snd?.play(this.res.ok ? 'good' : 'bad');
  }
  replayFrame(dt) {
    const D = this.dir, T = this.tape; if (!T) return; const j = D.step(dt); T.seek(D.t); if (j) { for (const a of this.S.cast.on) { a.first = true; a.seen = -1; a.gr = null; a.reach = null; } this.S.cast.clearBats(); } this.S.cast.sync(j ? 0 : D.dt, this.S.cam); D.camera(dt, this.S.cast.ballP); this.hud.replayFrame(D, this); this.S.park.update?.(dt); this.focus(); this.S.render(); if (D.done && this.mode === 'replay') this.endReplay();
  }
  endReplay() { if (this.mode !== 'replay') return; this.mode = 'result'; this.dir.loop = true; if (this.dir.done) this.dir.restart(); this.hud.result(this.res, this.sit); }
  quit() { this.mode = 'idle'; this.marks.clear(); this.marks.update(1); this.S.cast.setMe(null); this.hud.clear(); this.tape = null; }
}
const MOUND = uv(18.2, 0);
export { NAME, BASE_KO, outsOf, rng, MOVE, yawOf };
