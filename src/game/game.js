// 게임 한 판: 상황을 깔고, 사람의 손짓을 맡은 역할에게 전하고, 1인칭 화면과 느린 순간, 다시 보기를 이끈다.
// 상황 하나로 끝나기도 하고(sit), 여러 번 이어서 하기도 한다(sit.list = [판마다 다른 것 …]).
import * as THREE from 'three';
import { Eye } from './eye.js';
import { Over } from './over.js';
import { Director } from './director.js';
import { Marks } from '../gfx/marks.js';
import { newPlay } from './deal.js';
import { Tape } from '../sim/tape.js';
import { BASE_KO, stir } from '../sim/base.js';
import { jo } from './why.js';
import { Fielder } from './roles/fielder.js';
import { Runner } from './roles/runner.js';
import { Umpire, CALLS } from './roles/umpire.js';
import { Batter } from './roles/batter.js';
import { Pitcher } from './roles/pitcher.js';
import { Catcher } from './roles/catcher.js';
import { MatchFlow } from './matchflow.js';
import { Cutscene, worth } from './cutscene.js';
import { CLUB } from './roster.js';
import { TEAMS } from '../gfx/teams.js';
import { isFair, perimeterRadius } from '../play/field.js';

const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt * k)), V = new THREE.Vector3();
// 카메라가 들어가면 안 되는 자리: 더그아웃 난간 뒤와 파울 지역 벽 뒤
const behind = (x, y) => (y < -10.9 && x > 8 && x < 28) || (x < -10.9 && y > 8 && y < 28) || (!isFair(x, y) && Math.hypot(x, y) > perimeterRadius(x, y) - 1.2);
const roleOf = (u) => (u?.U !== undefined ? Umpire : u?.bat ? Batter : u?.pitch ? Pitcher : u?.mask ? Catcher : u?.R ? Runner : u?.F ? Fielder : null);

export class Game {
  constructor({ stage, hud, input, sound }) {
    this.S = stage; this.hud = hud; this.in = input; this.snd = sound; this.eye = new Eye(); this.over_ = new Over(); this.backs = { pitch: true, bat: true }; this.marks = new Marks(stage.scene); this.dir = new Director(stage); this.mode = 'idle'; this.late = null; this.ts = 1; this.level = 1; this.clock = 0; this.film = null; this.films = false; this.F = new THREE.Vector3();
    input.onKey = (c) => this.key(c); input.onKeyUp = (c) => { if (['set', 'live'].includes(this.mode)) this.role?.keyUp?.(this, c); }; input.onAim = (a, k) => this.aimed(a, k); input.onTap = () => { const X = this.X; if (this.film) return this.cutEnd(true); if (this.M?.solo && this.mode === 'verdict' || this.mode === 'ticker' && X?.half && !X.ask && X.t > 0.4) this.act('skip'); }; hud.on = (a, v) => this.act(a, v); this.ray = new THREE.Vector3();
  }
  get me() { return this.S.cast.me; }
  get body() { const P = this.play, u = P?.user; if (!u) return null; return u.F ? P.F[u.F] : u.R ? P.runner(u.R)?.b : u.U !== undefined ? P.U[u.U] : null; }
  get meTag() { const u = this.sit.user || {}; return u.F ? String(u.F) : u.R || (u.U !== undefined ? 'U' + u.U : null); }

  // ── 시작 ──
  load(sit) { this.M = null; this.bag = []; this.log_ = []; this.seen = []; this.spot = null; this.series = !!sit.list; this.next = null; this.hist = []; this.all = sit.list ? sit.list.map((x) => ({ ...sit, list: null, ...x })) : [sit]; this.top = sit; this.at = 0; this.got = []; this.sit = this.all[0]; this.reset(); this.mode = 'brief'; this.hud.brief(sit); this.intro = 0; this.marks.clear(); }
  reset() {
    this.cutEnd(); const s = this.sit, P = (this.play = newPlay(s, { input: { assist: this.level, easy: this.level === 0 }, callWait: [6, 3.2, 2][this.level] })); P.onEvent = (e) => this.event(e); this.role = roleOf(s.user); this.tape = null; this.over = 0; this.ts = 1; this.think = 0; this.sel = 0; this.pitched = false; this.dec = null; this.decs = []; this.asking = null; this.asks_ = {}; this.callU = null; this.asked = null; this.keep = 0; this.thrown = false; this.relT = -9; this.rc = this.ch = this.then = null; this.call = null; this.early = 0; this.swing = null; this.tv = this.tvCam = null; this.in.mode = this.role?.aim ? 'aim' : 'move';
    this.net(true); this.S.fx.clear(); this.S.cast.bind(P, { order: s.order ?? 3, cast: s.cast }); this.S.cast.setMe(this.meTag); this.S.cast.sync(0, this.S.cam); const b = this.body; this.eye.reset(b ? b.yaw : 0); this.over_.reset(this.at > 0); this.full = null; this.lookL = null; this.hud.score(P.state, s.teams); this.board(P.state); s.ready?.(P, this);
  }
  board(st) { const a = this.S.cast, nm = (t) => a.of(t)?.o?.name || ''; this.S.park.board?.draw({ inning: st.inning, top: st.half === 'top', score: [st.score.away, st.score.home], lines: this.sit.lines || [[0, st.score.away], [st.score.home, 0]], hits: this.sit.hits || [st.score.away + 3, st.score.home + 2], b: st.balls, s: st.strikes, o: st.outs, bases: st.bases.map(Boolean), pitcher: nm('1'), batter: nm('B'), msg: '', teams: [CLUB.away.short, CLUB.home.short], colors: [TEAMS.away.main, TEAMS.home.main] }); this.S.park.clubs?.(CLUB.home, CLUB.away); }
  callList() { return this.role?.calls?.(this)?.map((v, i, L) => ({ v, ...CALLS[v], k: Umpire.keyName(L.length, i) })) || null; }
  begin() { const s = this.sit; this.mode = 'set'; this.wait = s.wait ?? (this.at ? 0.8 : 1.1); this.role?.start?.(this); this.hud.play(this); this.hud.prompt(this.role?.hello?.(this) || s.cue || s.goal, s.tag); if (this.at === 0) this.dive = this.dive || 0; else this.dive = 1; this.eye.fresh = this.at > 0; if (!this.at) this.snd?.play('ready'); }
  again() { this.bag = []; this.log_ = []; this.seen = []; this.at = 0; this.got = []; this.hist = []; this.next = null; if (!this.series) this.all = this.all.slice(0, 1); this.sit = this.all[0]; this.reset(); this.hud.clear(); this.marks.clear(); this.dive = 1; this.from = null; this.begin(); this.eye.fresh = true; }
  more() { this.at++; this.sit = this.all[this.at]; this.hud.blink(); this.hud.clear(); this.marks.clear(); this.marks.update(1); this.reset(); this.begin(); }
  // 겨누기: 화면의 손가락·마우스 자리 → 홈플레이트 앞에 세운 창 위의 자리 [가로, 높이]
  aimed(a, kind) { const R = this.role; if (!R?.pointer || !['set', 'live'].includes(this.mode)) return; const c = this.onPlane(a, R.aimU ?? 0.3); if (c) { this.aimN = [...a]; R.pointer(this, kind, c); } }
  onPlane(a, u) { const cam = this.S.cam, r = this.ray.set(a[0], a[1], 0.5).unproject(cam).sub(cam.position), S2 = Math.SQRT1_2, p = cam.position, U = (p.x - p.z) * S2, du = (r.x - r.z) * S2; if (Math.abs(du) < 1e-5) return null; const t = (u - U) / du; if (t <= 0) return null; const x = p.x + r.x * t, y = -(p.z + r.z * t), h = p.y + r.y * t; return [(x - y) * S2, h]; }
  net(v) { const n = this.S.park.net; if (n) n.visible = v; }                                    // 중계 카메라 앞을 가리는 그물은 다시 보기에서 숨김

  // ── 손짓 ──
  key(c) {
    const m = this.mode; if (this.film && ['Enter', 'Space', 'Escape'].includes(c)) return this.cutEnd(true); if (m === 'brief') { if (c === 'Enter' || c === 'Space') this.act('start'); return; } if (m === 'ticker') { if (c === 'Enter' || c === 'Space') this.skipTicker(); else if (c === 'Escape') this.act('pause'); return; } if (m === 'result') { if (c === 'Enter') this.act('next'); if (c === 'KeyR') this.act('again'); return; } if (m === 'replay' || m === 'verdict') { if (c === 'Escape' && m === 'verdict') this.act('pause'); else if (c === 'Enter' || c === 'Space' || c === 'Escape') this.act('skip'); return; } if (c === 'Escape') return this.act('pause'); if (c === 'KeyV') return this.act('view'); if (m === 'idle') return; const r = this.role?.key?.(this, c); if (r) this.act(...r);
  }
  act(a, v) {
    if (this.film) { if (a === 'skip') return this.cutEnd(true); if (!['pause', 'quit', 'stats'].includes(a)) this.cutEnd(); } if (a === 'opt' && this.mode === 'brief') return this.onAct?.(a, v);
    if (a === 'start' && this.mode === 'brief') return this.begin(); if (a === 'again') return this.again(); if (a === 'arm') return this.relieve(v); if (a === 'skip') return this.mode === 'ticker' ? this.skipTicker() : this.mode === 'verdict' ? (this.M?.solo && this.clock - this.vt0 < 0.25 ? undefined : this.endVerdict()) : this.endReplay(); if (['next', 'quit', 'pause', 'whatif', 'stats'].includes(a)) return this.onAct?.(a, v); if (a === 'view') return this.turnView(); if (!this.play || !['set', 'live'].includes(this.mode)) return; this.role?.act?.(this, a, v);
  }

  // 내 눈으로 볼지, 내 뒤에서 볼지 바꿈. 하는 일(치기, 던지기, 수비, 주루, 심판)마다 따로 기억함
  get camKey() { return ['set', 'live'].includes(this.mode) && this.role?.camKey?.(this) || null; }
  turnView() { const k = this.camKey; if (!k) return; this.backs = { ...this.backs, [k]: !this.backs[k] }; this.onView?.(this.backs); this.hud.view?.(k, this.backs[k], true); this.snd?.play('tick'); }

  // ── 매 프레임 ──
  frame(dt) {
    dt = Math.min(dt, 0.05); this.clock += dt; const m = this.mode; this.snd?.rest(this.paused); if (m === 'idle' || this.paused) return; if (m === 'ticker') return this.tickerFrame(dt); if (m === 'replay' || m === 'result') return this.replayFrame(dt); this.in.free = false; this.S.pane?.(null);
    const P = this.play, cast = this.S.cast; if (m === 'verdict') { if (this.M && !this.next) this.prepare(); if (this.late !== null && this.react(this.late)) { this.late = null; this.vt = Math.max(this.vt, 1.5); } this.vt -= dt; if (this.vt <= 0) return this.endVerdict(); }
    if (m === 'set') { this.wait -= dt; if (this.wait <= 0 && !this.pitched && !(this.role?.manual ?? this.sit.user?.pitch)) { this.pitched = true; this.mode = 'live'; this.sit.start ? this.sit.start(P, this) : P.pitch({ ...this.sit.pitch, ...(this.sit.hit && !this.sit.user?.bat && !this.sit.pitch?.swing ? { swing: { clip: this.sit.swing || this.sit.clip, hit: this.sit.hit } } : {}) }); } }
    if (this.in.mode === 'aim' && this.aimN && !this.in.touch) { const c = this.onPlane(this.aimN, this.role.aimU ?? 0.3); if (c) this.role.pointer(this, 'hold', c); }
    this.intent(P); let want = 1; if (this.film) want = this.ts = this.film.pace; else if (this.mode === 'live' && !(P.dead && !this.sit.user?.U) && !(P.endAt && !P.hold)) want = this.role?.pace?.(this, dt) ?? 1; if (this.clock - (this.tagAt ?? -9) < 0.55 && this.sit.user?.U === undefined) want = Math.min(want, 0.3); if (this.asked && this.asked !== this.askT) { this.asked = null; this.hud.decide(null); } this.askT = null; this.ts = ease(this.ts, want, this.ts > want ? 16 : 7, dt);
    const sdt = dt * this.ts; if (P.phase !== 'over') { const n = m === 'brief' ? 1 : Math.max(1, Math.ceil(sdt / (1 / 60))); for (let i = 0; i < n; i++) P.step(sdt / n); } else P.after(Math.min(sdt, 1 / 30));
    this.role?.tick?.(this); if (this.film && !this.film.tick(dt)) this.cutEnd(); cast.sync(sdt, this.S.cam); this.camera(dt, sdt, m === 'brief'); this.S.fx.update(sdt, cast, this.S.cam); this.guides(P); this.marks.update(dt); this.hud.frame(this, dt); this.snd?.listen(this, sdt, this.ts); this.sit.frame?.(P, this, dt);
    this.S.park.update?.(dt); this.focus(); this.S.render(); if (this.mode === 'live' && P.phase === 'over') { this.over += dt; if (this.over > (this.sit.quick ? 0 : 0.35)) this.finish(); }
  }
  // 느린 순간: 물음과 남은 시간을 화면에 띄우고, 시간의 빠르기를 돌려줌
  ask(q, lim, dt, slow) { this.think += dt; if (!this.asked) { this.asked = this.clock; this.hud.decide(q); } else if (this.askQ !== q) this.hud.decide(q); this.askQ = q; this.askT = this.asked; this.hud.timer(1 - this.think / lim); return slow; }
  focus() { const c = this.S.cam, a = this.me; c.getWorldDirection(V); this.S.park.follow(this.F.set(c.position.x, 0, c.position.z).addScaledVector(V.setY(0).normalize(), a ? 6 : 14), a ? 10 : 16); }
  intent(P) { // 화면 기준 손짓 → 경기장 방향
    const I = P.input, v = this.in.vec(), l = this.in.takeLook(); this.in.takeZoom?.(); if (l[0] || l[1]) this.eye.drag(l[0], l[1]); this.stickRole?.(v); if (!v || !this.role?.move || this.in.mode === 'aim') { I.move = null; return; } const d = this.facing(), r = [-d[1], d[0]]; I.move = [d[0] * v[1] - r[0] * v[0], d[1] * v[1] - r[1] * v[0]];
  }
  // 지금 화면이 바라보는 방향(경기장 좌표)
  facing() { if (!this.me) return this.eye.dir(); const c = this.S.cam.getWorldDirection(V), l = Math.hypot(c.x, c.z); return l < 0.2 ? this.eye.dir() : [c.x / l, -c.z / l]; }
  camera(dt, sdt, brief) {
    if (this.film) return this.film.camera(dt); const P = this.play, a = this.me, cam = this.S.cam, R = this.role; if (this.mode === 'verdict' && this.tv) { const f = typeof this.tv === 'function', t = f ? this.tv(dt) : this.tv; this.dir.set(cam, t.p, t.l, t.f, dt, f ? 14 : 6); return; } if (!a || !R) { this.dir.live(dt, P, this.S.cast.ballP, this.tvCam); this.keepCam(); return; } if (P.holder === this.body) this.keep -= dt;
    const U = this.calling(P), look = U || (P.phase === 'over' ? this.lookL : (this.lookL = R.look(this))); this.eye.update(cam, a, dt, { look, fov: U ? Math.max(15, Math.min(50, 2 * Math.atan(2.9 / Math.hypot(U[0] - this.body.x, U[1] - this.body.y)) * 57.3)) : R.fov(this), min: R.min?.(this) ?? -1.28, back: R.back?.(this) ?? 0, rate: U ? 7 : this.asked ? 9 : R.rate?.(this) ?? 10, up: this.sit.up?.(this.play, this) ?? R.up?.(this) ?? 1.2, max: 9, hold: !this.in.p.size });
    const E = this.eye.at.copy(cam.position), O = this.over_, out = brief ? null : this.sit.out?.(P, this) ?? R.out?.(this) ?? (P.phase === 'over' && O.w > 0.5 ? O.o : null); O.update(cam, a, dt, out && U && !out.at ? { ...out, l: undefined, y: undefined, q: undefined, m: undefined, f: Math.max(34, this.eye.fov) } : out, look, this.eye); let full = brief || E.distanceTo(cam.position) > 0.36;
    if (brief) { // 어깨 너머에서 천천히 내 눈으로 들어감
      this.intro += dt; const t = this.intro, b = this.body, k = Math.sin(t * 0.25) * 0.35, near = this.sit.user.U === 0 ? 2.5 : 3.4, fy = R.facing?.(this) ?? b.yaw, yw = fy + Math.PI + 0.55 + k, p = [b.x + Math.sin(yw) * near, b.y - Math.cos(yw) * near, 1.75]; cam.position.set(p[0], p[2], -p[1]); cam.lookAt(b.x + Math.sin(fy) * 6, 1.0, -(b.y - Math.cos(fy) * 6)); cam.fov = 40; this.S.shift(this.S.w > this.S.h * 1.2 ? 0.31 : 0.12, -0.11); this.dive = 0;
    } else if (this.dive < 1 && this.last) { this.dive = Math.min(1, this.dive + dt / 0.75); const e = this.dive * this.dive * (3 - 2 * this.dive); if (!this.from) this.from = { p: this.last.p.clone(), q: this.last.q.clone(), f: this.last.f, s: [...this.S.off] }; cam.position.lerpVectors(this.from.p, cam.position, e); cam.quaternion.slerp(this.from.q, 1 - e); cam.fov = this.from.f + (cam.fov - this.from.f) * e; this.S.shift(this.from.s[0] * (1 - e), this.from.s[1] * (1 - e)); if (e < 0.72) full = true; if (this.dive >= 1) this.from = null; }
    if (full !== this.full) { this.full = full; a.a.hideHead(!full); if (a.fp) a.fp.on = !full; } const nd = full && !brief ? E.distanceTo(cam.position) : 9, fd = Math.max(0, Math.min(1, (nd - 0.5) / 0.6, O.w > 0.003 && this.dive >= 1 ? (O.w - 0.4) / 0.36 : 1)); a.a.fade(full ? (fd < 0.3 ? 0 : fd * fd * (3 - 2 * fd)) : Math.max(0, 1 - this.over_.w * 9));   // 카메라가 몸 밖에 있을 때만 머리까지 온전한 몸을 보여 줌
    const ex = a.x - cam.position.x, ez = -a.y - cam.position.z, el = Math.hypot(ex, ez) || 1, cl = (v) => Math.max(0, Math.min(1, v));
    const W = brief ? null : R.sight?.(this), wx = W ? W.at[0] - cam.position.x : 0, wz = W ? -W.at[1] - cam.position.z : 0, wl = Math.hypot(wx, wz) || 1, rush = this.body.speed > 2.5 ? 1.25 : 0.7;      // 내가 달릴 때는 카메라가 사람들 사이를 지나가므로 더 멀리서부터 비침
    for (const o of this.S.cast.on) if (o !== a) { // 카메라에 바짝 붙은 사람, 내 등 뒤에서 볼 때 카메라와 나 사이를 가로막은 심판과 동료, 심판의 눈과 베이스 사이를 지나가는 사람은 비쳐 보이게 함
      const dx = o.x - cam.position.x, dz = -o.y - cam.position.z, d = Math.hypot(dx, dz), t = (dx * ex + dz * ez) / el, side = Math.abs(dx * ez - dz * ex) / el, w = W && !W.keep(o.body) ? (dx * wx + dz * wz) / wl : -1, open = full && !brief && !this.over_.o?.see && o.info?.kind !== 'R' && t > 0 && t < el - 0.45 ? cl((side - 0.35) / 0.45) : w > 0 && w < wl - 0.8 ? cl((Math.abs(dx * wz - dz * wx) / wl - 0.4) / 0.5) : 1; o.clear = (o.clear ?? 1) + (open - (o.clear ?? 1)) * (1 - Math.exp(-dt * 10));
      const f = brief ? 1 : Math.min(o.clear, cl(full ? (d - rush) / 0.55 : (d - 0.3) / 0.35)); o.a.fade(f < 0.34 ? 0 : f > 0.94 ? 1 : f * f * (3 - 2 * f));
    }
    (this.last ||= { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 50 }).p.copy(cam.position); this.last.q.copy(cam.quaternion); this.last.f = cam.fov;
  }
  // 내 할 일이 끝난 플레이를 중계 화면으로 지켜봄. shot: 중계 카메라가 볼 곳(없으면 공을 따라감)
  watch(shot = null) { this.cutEnd(); this.tvCam = shot; this.S.cast.setMe(null); this.net(false); this.dir.cut = true; }
  // 포수가 공을 받았는데 도루하는 주자가 있으면, 그 주자를 옆에서 따라가며 지켜봄
  chase(e) { const r = this.play.R.find((q) => q.steal && !q.out); if (!r || e.k !== 'strike' && e.k !== 'ball' || e.d3 || e.walk) return; this.hud.buttons(null); this.hud.prompt(`${BASE_KO[r.k]} 주자가 ${jo(BASE_KO[r.k + 1], '으로/로')} 뛰어요!`, this.sit.tag); this.watch({ cam: 'run', base: r.k + 1, run: r.b }); }
  // 플레이가 끝나고 심판이 판정하면 그 심판을 바라봄
  calling(P) { const c = this.callU, u = c && P.U[c.u]; return u && this.sit.user?.U === undefined && !P.o.derby && !this.asked && !this.sit.quick && P.t - c.t < 1.3 && (P.ball.mode !== 'held' || c.t >= P.ball.t - 0.02) && (P.endAt || P.dead || P.batted && P.holder && !P.options(P.holder).length) ? [u.x, u.y, 1.25] : null; }
  guides(P) { const M = this.marks; M.landing(null); M.goal(null); M.way(null); for (let i = 0; i < 4; i++) M.beam(i, null); if (this.film) { M.zone(null); for (const k of ['aim', 'meet', 'mit']) M.ring(k, null); return; } if (this.mode === 'brief' || this.mode === 'verdict') return; if (!P.dead || this.sit.user?.U !== undefined) this.role?.guides?.(this, M); else { M.zone(null); for (const k of ['aim', 'meet', 'mit']) M.ring(k, null); } }
  event(e) { if (e.k === 'call' && e.clip) this.callU = { u: e.u, t: this.play.t }; this.hud.event(e, this); this.sit.on?.(e, this.play, this); if (e.k === 'out' && e.how === 'tag') { this.tagAt = this.clock; this.S.fx.puff?.([e.at[0], e.at[1], 0.35], { n: 9, dir: [0, 0, 1.1], spread: 1.1, size: [0.05, 0.24], life: 0.5 }); this.eye.shake = Math.max(this.eye.shake || 0, 0.35); } if (e.k === 'hit') this.eye.shake = this.sit.user?.R === 'B' ? 1.2 : 0.2; this.role?.event?.(this, e); if (e.k === 'hit') this.cutStart(e.hit); }
  // 아주 잘 맞은 타구의 컷씬. 내가 친 공과 내가 던지다 맞은 홈런에만 나오고, 누르면 언제든 건너뜀
  cutStart(h) { const P = this.play, u = this.sit.user || {}, k = this.films && this.mode === 'live' && !this.sit.third && this.body && (u.bat || u.pitch) ? worth(P, h) : null; if (!k || u.pitch && k !== 'hr') return; this.film = new Cutscene(this, k, h, { mine: !!u.bat, brief: !!P.o.derby }); this.guides(P); this.marks.update(1); this.film.start(); }
  // tap: 손으로 건너뜀. 휘두르려고 누른 손짓에 끝나지 않게 처음 잠깐은 받지 않음
  cutEnd(tap) { const F = this.film; if (!F || tap && F.t < 0.3) return; this.film = null; F.end(); }

  // ── 끝: 다시 보기와 풀이 ──
  finish() {
    this.cutEnd(); const P = this.play, s = this.sit, n = s.flow?.(P, this); this.marks.clear(); if (n) this.talk?.pitch(P, n, this); if (n) { this.hist.push({ P, res: P.result }); this.next = { ...this.top, ...n, seed: stir(this.top.seed + this.at + 1), key: this.top.key + '-' + (this.at + 1) }; this.mode = 'verdict'; this.vt = n.pause ?? 1.2; this.vt0 = this.clock; this.hud.between(P, n, this); (s.show || this.role?.show)?.call(this.role, P, this, n); this.tv = n.tv === false || P.batted && P.dead !== 'foul' ? null : this.role?.tv; if (this.tv) { this.S.cast.setMe(null); this.net(false); this.dir.cut = true; } return; } if (this.M) return this.mineDone(P); this.res = s.judge ? s.judge(P, this) : { ok: true, stars: 3, title: '끝', why: '' }; this.got.push(this.res); this.hud.tally(this); this.snd?.play(this.res.ok ? 'good' : 'bad'); if (!this.series) this.onResult?.(this.res, this.top);
    if (s.quick) { this.mode = 'verdict'; this.vt = this.res.ok ? s.quick : s.quick + 0.9; this.hud.verdict(this.res); s.show?.(P, this, this.res); return; }
    if (!this.series && this.react(this.res.ok)) { this.mode = 'verdict'; this.vt = 1.75; this.hud.clear(true); this.hud.lesson({ good: this.res.ok, title: this.res.title }); this.then = () => this.playback(); return; } this.playback();
  }
  playback() { const P = this.play, s = this.sit; this.mode = 'replay'; this.marks.update(1); this.hud.clear(true); this.S.cast.setMe(null); this.net(false); this.tape = new Tape(P); this.S.cast.bind(this.tape, { order: s.order ?? 3, cast: s.cast }); this.dir.start(this.tape, P, s, this.res, this.series); this.hud.replay(this.res, this); s.show?.(P, this, this.res); }
  // 내 선수의 반응: 잘했으면 주먹을 불끈 쥐고, 아쉬우면 고개를 떨굼. 중계 카메라처럼 앞에서 잡아 줌.
  // 홈을 밟았거나 아웃되어 걸어 들어가는 주자는 걸으면서 함. 아직 달리는 중이면 false(멈춘 뒤에 다시 부름)
  react(ok) {
    const P = this.play, b = this.body, u = this.sit.user || {}, r = u.R ? P.runner?.(u.R) : u.bat ? P.runner?.('B') : null, home = P.dead === 'home_run' && r && !r.done, trot = home || r && (r.done || r.out) && !r.sl && b?.speed > 0.9; if (!b || !b.play || u.U !== undefined || ok === null || ok === undefined || !trot && (b.speed > 0.9 || r?.sl)) return false;
    if (trot) b.up = ok ? ['Cheer', 0.44] : ['Slump', 0.7]; else { P.hero = b; b.halt(); b.want = null; b.play(ok ? 'Cheer' : 'Slump', { blend: 0.32 }); } const all = [...Object.values(P.F), ...P.R.map((x) => x.b), ...Object.values(P.U || {})].filter((x) => x && x !== b), at = (s, d) => { const y = b.yaw + s; return [b.x + Math.sin(y) * d, b.y - Math.cos(y) * d]; }, near = (s) => all.filter((x) => [1, 2, 3.4].some((d) => { const q = at(s, d); return Math.hypot(x.x - q[0], x.y - q[1]) < 0.75; })).length, S = [0.5, -0.5, 0.95, -0.95, 0.1].map((s) => [near(s), s]).sort((x, y) => x[0] - y[0])[0][1]; let t = 0;
    this.S.cast.setMe(null); this.net(false); this.dir.cut = true; this.tv = (dt) => { t += dt; if (trot && !home && ok && t > 1.25) b.up = null; const d = (trot ? 4.2 : 3.0) - Math.min(0.5, t * 0.28); let a = S + t * 0.05, q = at(a, d); for (let i = 0; i < 24 && behind(...q); i++) q = at((a += Math.sign(S) * 0.1), d); return { p: [q[0], q[1], ok ? 1.0 : 1.3], l: [b.x, b.y, 1.16], f: 41 }; }; return true;
  }
  get last_() { return this.at >= this.all.length - 1; }
  endVerdict() { if (this.mode !== 'verdict') return; this.late = null; if (this.book != null) { const v = this.book; this.book = null; this.next = this.then = null; this.mode = 'set'; if (this.relieve(v)) return; } if (this.then) { const f = this.then; this.then = this.tv = null; return f(); } if (this.M && !this.next) return this.nextStep(); if (this.next) { this.all = [...this.all.slice(0, this.at + 1), this.next]; this.next = null; return this.more(); } if (!this.last_) return this.more(); this.mode = 'replay'; this.S.cast.setMe(null); this.net(false); this.marks.clear(); this.tape = new Tape(this.play); this.S.cast.bind(this.tape, { order: this.sit.order ?? 3 }); this.dir.start(this.tape, this.play, this.sit, this.res, true); this.endReplay(); }
  replayFrame(dt) {
    const D = this.dir, T = this.tape; if (!T) return; this.in.free = true; this.S.pane?.(this.mode === 'result' ? this.hud.room?.() : null, dt); { const l = this.in.takeLook(), z = this.in.takeZoom?.() || 0; D.turn(l[0], l[1], z); if (l[0] || l[1] || z) { this.held = 0.5; this.hud.looked?.(); } this.held = this.in.dragging ? Math.max(this.held || 0, 0.35) : Math.max(0, (this.held || 0) - dt); } const j = D.step(this.held ? dt * 0.1 : dt);           // 돌려 보는 동안에는 시간이 거의 멈춤
    T.seek(D.t); if (j) { for (const a of this.S.cast.on) { a.first = true; a.seen = -1; a.gr = null; a.reach = null; } this.S.cast.clearBats(); } this.S.cast.sync(j ? 0 : D.dt, this.S.cam); D.camera(dt, this.S.cast.ballP); this.thin(D.ow > 0.01); if (j) this.S.fx.clear(); this.S.fx.update(j ? 0 : D.dt, this.S.cast, this.S.cam); this.snd?.listen(this, D.dt, dt ? D.dt / dt : 0); this.marks.update(dt); this.hud.replayFrame(D, this); this.S.park.update?.(dt); this.focus(); this.S.render(); if (D.done && this.mode === 'replay') this.endReplay();
  }
  // 손으로 돌려 보는 카메라가 사람 몸속으로 들어가면 그 사람을 비치게 함
  thin(on) { if (!on && !this.thinned) return; this.thinned = on; const c = this.S.cam.position; for (const o of this.S.cast.on) { const f = on ? Math.max(0, Math.min(1, (Math.hypot(o.x - c.x, -o.y - c.z) - 0.55) / 0.4)) : 1; o.a.fade(f < 0.05 ? 0 : f); } }
  endReplay() { if (this.mode !== 'replay') return; if (this.after_) { const f = this.after_; this.after_ = null; return f(); } if (!this.last_) return this.more(); const r = this.series ? this.total() : this.res; if (this.series) this.onResult?.(r, this.top); this.mode = 'result'; this.dir.loop = true; if (this.dir.done) this.dir.restart(); this.hud.result(r, this.top); }
  total() { // 여러 판을 합친 결과
    const G = this.got, n = G.length, k = G.filter((r) => r.ok).length, bad = G.find((r) => !r.ok); const x = this.top.sum?.(G, this) || {}; return { ok: k / n >= 0.6, stars: k === n ? 3 : k / n >= 0.75 ? 2 : k / n >= 0.5 ? 1 : 0, title: k === n ? `${n}개를 모두 맞혔어요!` : `${n}개 가운데 ${k}개를 맞혔어요`, why: bad ? bad.why : this.top.praise || G[n - 1].why, table: G.map((r, i) => ({ name: this.all[i].short || `${i + 1}번째`, text: r.line || r.title, ok: r.ok })), ...x };
  }
  // 뜻밖의 오류가 났을 때: 하던 장면을 처음부터 다시 함. 같은 곳에서 또 나면 내 경기는 그 타석을 컴퓨터가 대신 치르고, 연습은 false를 돌려주어 메뉴로 돌아가게 함
  rescue() {
    const M = this.M, k = M ? `${M.seed}-${M.ab}-${M.n}` : this.top?.key || '', n = this.hurt?.k === k ? this.hurt.n + 1 : 1; this.hurt = { k, n }; if (this.mode === 'idle' || n > 2) return false; this.work = null; this.next = this.then = this.after_ = null; this.tv = null;
    if (!M) { if (n > 1 || !this.top) return false; this.again(); return true; } if (n === 1 && ['set', 'live'].includes(this.mode)) { this.mineStart(this.sit); return true; } if (['set', 'live'].includes(this.mode)) M.pass = true; this.hud.clear(); this.nextStep(); return true;
  }
  quit() { this.talk?.clear(); this.cheer?.stop(0.2); this.cutEnd(); this.M = null; this.mode = 'idle'; this.S.pane?.(null); this.marks.clear(); this.marks.update(1); this.S.cast.setMe(null); this.hud.clear(); this.tape = null; }
}
Object.assign(Game.prototype, MatchFlow);
