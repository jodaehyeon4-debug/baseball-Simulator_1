// 내 경기의 진행: 남의 타석은 중계 화면으로 빠르게 보여 주고, 내 차례가 오면 내 눈 속으로 들어간다.
import { Tape } from '../sim/tape.js';
import { uv } from '../sim/base.js';

const CF = { cam: 'cf' }, HOLD = 1.05;                                               // 한 줄 중계를 읽는 시간(초)
export const MatchFlow = {
  startMatch(M) { this.M = M; this.work = null; this.series = false; this.got = []; this.hist = []; this.fast = false; this.ahead = null; this.wire = []; this.res = null; this.book = null; this.send = false; this.mode = 'ticker'; this.X = null; this.vt = 0; this.hud.clear(); this.marks.clear(); this.net(false); this.hud.wire([]); this.talk?.start(M); this.nextStep(); },
  // 다음에 일어날 일을 조금씩 미리 셈해 둠: 한 화면에 ms밀리초까지만 써서 느린 기기에서도 멈칫하지 않게 함
  prepare(ms = 5) { if (this.ahead || this.M.done && !this.work) return; const W = (this.work ||= this.M.stepG()), t = performance.now(); let x; do x = W.next(); while (!x.done && performance.now() - t < ms); if (x.done) { this.ahead = x.value; this.work = null; } },
  // 다음에 일어날 일로 넘어감
  nextStep() {
    this.prepare(1e9); const X = (this.X = this.ahead || this.M.step()), H = this.hud; this.ahead = null; this.marks.clear(); if (X.over) return this.endMatch(); if (X.sit) return this.mineStart(X.sit); this.mode = 'ticker'; this.phase = 0;
    if (X.half) { this.fast = false; this.X.t = 0; this.X.dur = X.ask ? Infinity : this.M.solo ? 3.4 : 2.3; this.onHalf?.(this.M, X); this.talk?.half(this.M, X); H.clear(); H.half(this.M, X); this.stand(X.state); this.dir.cut = true; if (X.state.inning === 1 && X.state.half === 'top') this.snd?.call('playball'); else this.snd?.play('half'); return; }
    if (this.fast) { this.say_(X); return this.nextStep(); }                          // 빨리 넘기는 중
    const P = X.play, L = P.log, at = (k) => L.find((e) => e.k === k)?.t, hit = at('hit'), rel = at('release') ?? P.tape[0].t, last = Math.max(rel, ...L.filter((e) => ['catch', 'out', 'safe', 'score', 'dead', 'land'].includes(e.k)).map((e) => e.t)); X.t = Math.max(P.tape[0].t, rel - 0.55); X.hit = hit; X.t1 = Math.min(P.tape[P.tape.length - 1].t, hit === undefined ? P.contactT + 0.75 : P.dead === 'home_run' || P.dead === 'ground_rule_double' ? last + 1.0 : last + 0.35); X.cam = null;
    if (X.steal) X.t1 = Math.min(P.tape[P.tape.length - 1].t, last + 0.5); this.tape = new Tape(P); this.S.cast.setMe(null); this.S.cast.bind(this.tape, { order: X.deal.order, cast: X.deal.cast }); this.S.fx.clear(); this.net(false); H.live(X, this.M); this.dir.cut = true;
  },
  // 공수 교대: 선수들이 제자리에 선 넓은 화면
  stand(st) { this.sit = this.M.sit({ wait: 9 }); this.reset(); this.S.cast.setMe(null); this.net(false); this.hud.score(st); this.hud.bug.hidden = true; },
  say_(X) { if (!this.fast) this.talk?.done(X.play, { runs: X.runs, flip: X.state.half !== X.state0.half, over: !X.steal }, X.state0, X.state, { name: X.name, fast: true }); this.wire.push({ name: X.name, text: X.text, runs: X.runs, by: X.by, k: X.k }); if (this.wire.length > 40) this.wire.shift(); this.hud.wire(this.wire, this.M); this.hud.score(X.state); if (!this.fast) this.snd?.play(X.runs ? (X.by === 'home' ? 'good' : 'bad') : 'tick'); },
  skipTicker() { if (this.mode !== 'ticker') return; const X = this.X; if (X.half) { this.fast = false; return this.nextStep(); } this.fast = true; if (this.phase === 0) this.say_(X); this.nextStep(); },
  tickerFrame(dt) {
    const X = this.X, S = this.S, D = this.dir; if (!X) return; S.pane?.(null);
    if (X.half) { X.t += dt; this.snd?.idle(this, dt); this.play.step(dt); S.cast.sync(dt, S.cam); const t = Math.min(X.t, 9); D.set(S.cam, [...uv(92 - t * 3, (X.mine ? -30 : 30) * (1 - t * 0.12)), 17 - t * 0.8], [...uv(17, 0), 1.5], 36, dt, 6); S.park.update?.(dt); this.focus(); this.keepCam(); S.render(); if (t > 0.3) this.prepare(); if (X.t >= X.dur) this.nextStep(); return; }
    const T = this.tape, b = S.cast.ballP; if (this.phase === 0) {
      const live = X.hit !== undefined && X.t > X.hit, v = !live ? (X.hit === undefined ? 1.15 : 1.5) : X.play.primary > 6 ? 2.1 : 1.6, c = live && X.t > X.hit + 0.06 ? (X.play.primary > 6 || X.play.dead ? 'high' : 'home') : X.steal && X.t > X.play.contactT + 0.42 ? 'base' : 'cf'; this.prepare(4); X.t = Math.min(X.t1, X.t + dt * v); T.seek(X.t); S.cast.sync(dt * v, S.cam); if (c !== X.cam) { X.cam = c; D.cut = true; } D.C = [c === 'cf' ? CF : { cam: c, base: 2 }]; D.i = 0; D.camera(dt, b); S.fx.update(dt * v, S.cast, S.cam); this.snd?.listen(this, dt * v, v); if (X.t >= X.t1) { this.phase = 1; this.vt = HOLD + (X.runs ? 0.5 : 0); this.say_(X); }
    } else { this.vt -= dt; X.t = Math.min(T.t1, X.t + dt * 0.8); T.seek(X.t); S.cast.sync(dt * 0.8, S.cam); D.camera(dt, b); S.fx.update(dt, S.cast, S.cam); this.snd?.listen(this, dt * 0.8, 0.8); this.prepare(); if (this.vt <= 0) { this.keepCam(); S.render(); return this.nextStep(); } }
    S.park.update?.(dt); this.focus(); this.keepCam(); S.render();
  },
  // 지금 화면 자리를 적어 둠: 여기서부터 내 눈으로 날아 들어감
  keepCam() { const c = this.S.cam, L = (this.last ||= { p: c.position.clone(), q: c.quaternion.clone(), f: c.fov }); L.p.copy(c.position); L.q.copy(c.quaternion); L.f = c.fov; },
  mineStart(s) {
    const cut = this.M.solo && this.mode === 'verdict'; this.fast = false; this.top = s; this.all = [s]; this.at = 0; this.balls = 0; this.got = []; this.hist = []; this.next = null; this.sit = s; this.bag = []; this.seen = []; this.log_ = []; this.hud.clear(); this.hero_ = this.M.who(s.order); this.dive = cut ? 1 : 0; this.from = null; this.reset(); this.hud.wire([]); this.begin(); if (cut) { this.eye.fresh = true; this.over_.reset(true); this.hud.blink(); } if (!this.M.solo) this.hud.turn(s, this.M); else if (s.intro) { this.hud.intro(s.intro); if (s.intro.clutch) this.snd?.play('half'); } this.talk?.turn(this);
  },
  // 내 플레이가 끝남
  mineDone(P) {
    const J = this.M.after(P, this); this.wire = []; if (J.res) { this.res = J.res; this.mode = 'verdict'; this.vt = 0.75; this.hud.clear(true); this.hud.banner('비디오 판독', '', 'note'); this.snd?.play('half'); this.then = () => { this.playback(); this.after_ = () => { const D = this.dir, c = (v) => [v.x, -v.z, v.y]; this.tv = { p: c(D.p), l: c(D.l), f: D.f }; this.hud.clear(true); this.tellMine(J); }; }; return; } this.tellMine(J);
  },
  tellMine(J) { const u = this.sit.user || {}, x = this.M.set?.P === this.play ? this.M.set.x : null; if (x) this.talk?.done(this.play, x, J.state0, J.state, { me: !!u.bat, name: this.hero_ || '' }); this.mode = 'verdict'; this.vt = J.vt ?? (J.why ? 4.6 : 1.9); this.vt0 = this.clock; J.show?.(this.play, this); this.late = J.calm || this.react(J.good) ? null : J.good ?? null; this.hud.score(J.state0.half === J.state.half ? J.state : { ...J.state0, outs: 3, bases: [0, 0, 0], score: J.state.score }); this.hud.lesson(J); this.snd?.play(J.ach?.length ? 'win' : J.good === null ? 'tick' : J.good ? 'good' : 'bad'); if (J.ach?.length) this.hud.won(J.ach); },
  // 나 홀로 경기에서 투수를 바꾸거나(선수 번호) 이번 이닝을 컴퓨터에게 맡김('hand'). 공이 움직이는 중이면 그 공이 끝난 다음에 함.
  // 볼카운트는 그대로 두고 새 투수로 이어 감
  relieve(v) {
    const M = this.M; if (!M?.solo || M.done) return false; if (this.mode === 'live' || this.mode === 'verdict') { this.book = v; return true; } if (v === 'hand') M.hand = true; else if (!M.swap('home', v)) return false; if (this.ahead?.sit) this.ahead = null; this.work = null; const X = this.X;
    if (this.mode === 'ticker' && X?.half) { Object.assign(X, { ask: false, fresh: v === 'hand' ? null : v, t: 0, dur: 2.6 }); this.hud.clear(); this.hud.half(M, X); this.stand(X.state); this.snd?.play('good1'); return true; } if (this.mode !== 'ticker') this.nextStep(); return true;
  },
  endMatch() {
    const M = this.M, r = M.result(), B = M.best; this.mode = 'result'; this.hud.clear(); this.marks.clear(); this.S.cast.setMe(null); this.net(false); const P = B?.P || this.X?.play || this.play; this.tape = P?.tape?.length ? new Tape(P) : null; if (this.tape) { this.S.cast.bind(this.tape, { order: B?.order ?? 3, cast: B?.cast }); this.dir.start(this.tape, P, P === this.play ? this.sit : null, null, false); this.dir.loop = true; } this.onMatch?.(r, M); this.hud.card(r, M); this.snd?.play(r.ok ? 'win' : 'half'); const c = M.st.score; this.talk?.end(M, r); this.cheer?.end(c.home === c.away ? null : c.home > c.away);
  },
};
