// 선수 되어 보기: 타자(스윙할까 참을까)·투수(볼배합)·포수(사인)·수비(어디로 던질까)·주자(어디까지 뛸까)
// 화면 구성은 MLB The Show의 방식을 참고: 타자 뒤 높은 '스트라이크 존' 카메라, 투명한 존 상자, 투구 기록 점(번호·색),
// 구종 목록 버튼, 타이밍 판정(빠름·완벽·늦음), 위쪽 점수판(볼카운트·아웃·주자 다이아몬드).
// 판정·확률은 src/play/atbat.js(조사한 수치) + plan.js·rules.js(판정 엔진).
import * as THREE from 'three';
import { v3, fromUV, Stage } from './stage.js';
import { sampleAt, simulate, launch, aimWithSpin } from '../play/physics.js';
import { PITCHES, spinVector, SHORT } from '../play/pitches.js';
import { toEngine } from './chapters.js';
import { placeRunners, playAfterContact } from './plays.js';
import { planPlay, FIELD_POS } from '../play/plan.js';
import * as A from '../play/atbat.js';
import * as R from '../rules.js';
import { sfx } from './sfx.js';

const S2 = Math.SQRT1_2;
const uv = (u, v) => [(u + v) * S2, (u - v) * S2];
const RELEASE = 27 / 30, CONTACT_T = 14 / 30;
const REP = ['four', 'slider', 'change', 'curve'];
const KEYS = ['1', '2', '3', '4'];
const RESULT_COLOR = { strike: '#ff5a4f', ball: '#3ddc84', foul: '#ffd23f', inplay: '#5ab0ff', whiff: '#ff5a4f' };
const $ = (s) => document.querySelector(s);
const pct = (x) => `${Math.round(x * 100)}%`;
// 구역×결정별 득실(100구당 득점, Statcast 2021~22)
const RV = { heart: [0.42, -5.92], shadow: [-3.62, -0.06], chase: [-8.09, 6.07], waste: [-12.29, 5.63] };

export const ROLES = {
  batter: { name: '타자', icon: '🏏', desc: '공이 들어올 때 칠까, 참을까? 좋은 공만 골라 쳐요.' },
  pitcher: { name: '투수', icon: '⚾', desc: '구종과 코스를 골라 던져요. 카운트에 맞는 볼배합으로 타자를 잡아요.' },
  catcher: { name: '포수', icon: '🧤', desc: '타자의 약점을 보고 사인을 내요. 투수는 가끔 빗나가요.' },
  fielder: { name: '수비', icon: '🥎', desc: '공을 잡은 순간 어디로 던질지 골라요. 가장 좋은 선택은?' },
  runner: { name: '주자', icon: '👟', desc: '공이 맞으면 어디까지 뛸지, 뜬공이면 언제 출발할지 정해요.' },
};

export class RoleMode {
  constructor({ stage, cast, play, startScene }) {
    Object.assign(this, { stage, cast, play, startScene });
    this.r = A.rng((Date.now() % 100000) + 7);
    this.zoneMarks = [];
  }
  // ── 공통 ────────────────────────────────────────────
  start(role) {
    this.role = role;
    this.active = true;                            // 나간 뒤 남은 타이머가 투구를 다시 시작하지 않게(stop에서 끔)
    setTimeout(() => this.active && sfx.call('playball'), 400);
    this.game = R.newGame({});
    this.game.bases = [false, false, false];
    this.newBatter();
    this.renderBoard();
    $('#rlTitle').textContent = `${ROLES[role].name}가 되어 보기`;
    $('#rlLog').innerHTML = '';
    $('#rlZone').hidden = role === 'fielder' || role === 'runner';   // 수비·주자는 존 기록이 필요 없음
    this.stats = { good: 0, total: 0, by: {}, pa: [], halves: [] };
    this.half0 = { key: this.halfKey(), good0: 0, total0: 0, runs: this.runsNow() };
    this.guess = this.nextGuess = null;
    this.pitches = 0;
    if (role === 'fielder' || role === 'runner') this.nextSituation();
    else this.nextPitch();
  }
  halfKey() { return `${this.game.inning}${this.game.half}`; }
  runsNow() { return this.game.score.away + this.game.score.home; }
  tally(label, good) {
    const b = (this.stats.by[label] ||= { good: 0, total: 0 });
    b.total++; if (good) b.good++;
  }
  newBatter() {
    const r = this.r;
    const hot = Array.from({ length: 9 }, () => r());       // 타자 강점(1에 가까울수록 잘 침) — 포수 모드에서 보여 줌
    const kind = ['당겨 치는 힘 있는 타자', '맞히는 데 능한 타자', '공을 잘 고르는 타자', '아무 공에나 휘두르는 타자'][Math.floor(r() * 4)];
    const profile = { aggr: kind.includes('휘두르는') ? 1.25 : kind.includes('고르는') ? 0.8 : 1, contact: kind.includes('맞히는') ? 0.06 : 0, power: kind.includes('힘') ? 2 : 0, pullBias: kind.includes('당겨') ? 14 : 4 };
    // 높은 쪽·낮은 쪽 중 하나를 확실한 약점으로
    const weakLow = r() < 0.5;
    for (let i = 0; i < 9; i++) { const row = Math.floor(i / 3); if ((weakLow && row === 2) || (!weakLow && row === 0)) hot[i] *= 0.35; else hot[i] = 0.35 + hot[i] * 0.65; }
    this.batter = { kind, profile, hot, weakLow, n: (this.batter?.n || 0) + 1 };
    this.history = [];
    this.game.balls = 0; this.game.strikes = 0;
  }
  renderBoard() {
    const g = this.game;
    const dots = (n, max, cls) => Array.from({ length: max }, (_, k) => `<i class="${k < n ? cls : ''}"></i>`).join('');
    const on = (k) => (g.bases[k - 1] ? 'on' : '');
    $('#rlBoard').innerHTML = `<div class="sb-l"><b>${g.half === 'top' ? '▲' : '▼'}${g.inning}</b><span>원정 ${g.score.away} : ${g.score.home} 홈</span></div>
      <div class="dia"><span class="b2 ${on(2)}"></span><span class="b3 ${on(3)}"></span><span class="b1 ${on(1)}"></span></div>
      <div class="cnt"><div><b>B</b>${dots(g.balls, 3, 'g')}</div><div><b>S</b>${dots(g.strikes, 2, 'y')}</div><div><b>O</b>${dots(g.outs, 2, 'r')}</div></div>
      ${this.role === 'pitcher' || this.role === 'catcher' ? `<div class="sb-l" title="투구 수가 60개를 넘으면 제구가 흔들려요"><b>${this.pitches || 0}</b><span>투구 수${(this.pitches || 0) > 60 ? ' (지침)' : ''}</span></div>` : ''}`;
  }
  log(html, cls = '') {
    const el = document.createElement('div'); el.className = 'rl-item ' + cls; el.innerHTML = html;
    $('#rlLog').prepend(el);
    while ($('#rlLog').children.length > 6) $('#rlLog').lastChild.remove();
  }
  toast(text, cls = '') {
    const t = $('#rlToast'); t.textContent = text; t.className = 'show ' + cls;
    clearTimeout(this._tt); this._tt = setTimeout(() => (t.className = ''), 1400);
  }
  // 미니 존(왼쪽 아래): 3×3 + 투구 기록 점. pick이면 5×5 칸을 눌러 표적 고르기
  drawMiniZone({ pick = false, heat = null, sel = null } = {}) {
    const W = 220, H = 250, zx = (x) => W / 2 + x * 330, zz = (z) => H - 25 - (z - 0.2) * 175;
    const L = zx(-A.PLATE_HALF), Rr = zx(A.PLATE_HALF), T = zz(A.ZONE.top), B = zz(A.ZONE.bottom);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`;
    if (pick) {
      for (let row = 2; row >= -2; row--) for (let col = -2; col <= 2; col++) {
        const [x, z] = A.gridTarget(col, row), cw = (Rr - L) / 3, ch = (B - T) / 3;
        const inner = Math.abs(col) <= 1 && Math.abs(row) <= 1;
        let fill = inner ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.03)';
        if (heat && inner) { const h = heat[(1 - row) * 3 + (col + 1)]; fill = h > 0.6 ? `rgba(255,70,60,${0.25 + h * 0.4})` : `rgba(60,140,255,${0.25 + (1 - h) * 0.35})`; }
        const isSel = sel && sel[0] === col && sel[1] === row;
        s += `<rect class="cell" data-c="${col}" data-r="${row}" x="${zx(x) - cw / 2 + 1}" y="${zz(z) - ch / 2 + 1}" width="${cw - 2}" height="${ch - 2}" rx="3" fill="${fill}" stroke="${isSel ? '#ffd23f' : 'rgba(255,255,255,.12)'}" stroke-width="${isSel ? 3 : 1}"/>`;
      }
    }
    s += `<rect x="${L}" y="${T}" width="${Rr - L}" height="${B - T}" fill="none" stroke="#fff" stroke-width="2"/>`;
    for (let k = 1; k < 3; k++) { s += `<line x1="${L + (Rr - L) * k / 3}" y1="${T}" x2="${L + (Rr - L) * k / 3}" y2="${B}" stroke="rgba(255,255,255,.35)"/><line x1="${L}" y1="${T + (B - T) * k / 3}" x2="${Rr}" y2="${T + (B - T) * k / 3}" stroke="rgba(255,255,255,.35)"/>`; }
    this.history.forEach((h, i) => {
      s += `<circle cx="${zx(h.x)}" cy="${zz(h.z)}" r="9" fill="${RESULT_COLOR[h.res] || '#fff'}" stroke="#0008"/><text x="${zx(h.x)}" y="${zz(h.z) + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#111">${i + 1}</text>`;
    });
    s += `<text x="${W / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#cfe">포수 쪽에서 본 모습 · 왼쪽이 ${this.cast.hands.batter === 'L' ? '바깥' : '몸쪽'}</text></svg>`;
    $('#rlZone').innerHTML = s;
    if (pick) $('#rlZone').querySelectorAll('.cell').forEach((c) => (c.onclick = () => this.onPickCell(+c.dataset.c, +c.dataset.r)));
  }

  // ── 한 구 장면(투구 → 스윙/참기 → 결과) ────────────────────
  pitchScene({ pitch, x, z, decide }) {
    const cast = this.cast, P = cast.f[1], g = this.game;
    cast.resetLineup();
    for (const n of [7, 8, 9]) cast.f[n].show(true);
    cast.setZone(A.ZONE.top, A.ZONE.bottom, true);
    placeRunners(cast, g.bases);
    for (const rn of cast.runners) rn.setLabel(null);
    if (['batter', 'pitcher', 'catcher'].includes(this.role)) cast.f[2].show(false);   // 타석 카메라: 포수 머리가 존을 가리지 않게(심판도 숨김)
    if (this.role === 'runner' && this.sit) cast.runners[this.sit.k.me - 1].setLabel('나', '#ffe14d');
    // 놓는 순간의 손 위치에서 표적까지(구종 회전 포함)
    P.setGrip('R', PITCHES[pitch].grip, 1);
    P.pose('Pitch', RELEASE);
    const from = toEngine(P.ballInHand('R').pos);
    P.play('Idle', { loop: true, fade: 0 });
    const lefty = cast.hands.pitcher === 'L';
    const xx = cast.hands.batter === 'L' ? -x : x;          // 화면의 '몸쪽'이 왼손 타자면 반대
    const [tx, ty] = uv(0.22, xx);
    const spinFn = lefty ? (d) => { const w = spinVector(pitch, [d[1], d[0], d[2]]); return [-w[1], -w[0], -w[2]]; } : (d) => spinVector(pitch, d);
    const speed = PITCHES[pitch].kmh / 3.6;
    const aim = aimWithSpin(from, [tx, ty, z], speed, spinFn);
    const K = PITCHES[pitch];
    const traj = simulate(from, aim.v0, { spin: aim.spin, airOnly: true, untilU: -0.9, maxT: 3, flutter: K.flutter ? { amp: K.flutter, seed: Math.floor(Math.random() * 1e9) } : null });
    const cross = traj.samples.find((s) => (s.x + s.y) * S2 <= 0.22) || traj.samples.at(-1);
    const tCross = RELEASE + cross.t;
    const self = this;
    const sc = {
      tCross, duration: tCross + 0.9, events: [], swingAt: null, after: null, last: 0,
      update(t) {
        if (this.after && t >= tCross) { this.after.update(t); return; }
        if (t < RELEASE) { const h = P.ballInHand('R'); cast.ball.set(h.pos, { trail: false }); cast.ball.setQuat(h.quat); return; }
        const s = sampleAt(traj, t - RELEASE);
        cast.ball.set(v3(s.x, s.y, s.h));
        cast.ball.rotate(Math.max(0, t - RELEASE - this.last)); this.last = t - RELEASE;
      },
    };
    sc.events.push({ t: 0, fn: () => { P.setGrip('R', PITCHES[pitch].grip, 1); P.play('Pitch', { fade: 0.1 }); } });
    sc.events.push({ t: RELEASE, fn: () => { P.setGrip('R', 'release', 1); cast.ball.spin = aim.spin; cast.ball.clearTrail(); } });
    // 결과 정하기: 공이 홈을 지날 때
    sc.events.push({ t: tCross - 0.001, fn: () => decide(sc) });
    sc.events.push({ t: tCross, fn: () => (sc.after ? sfx.crack(1) : sfx.pop(1)) });   // 맞으면 '딱', 아니면 미트 '퍽'
    sc.swing = (atT) => {                                   // 스윙 시작(사람 타자는 누른 순간)
      if (sc.swingAt !== null) return;
      sc.swingAt = atT;
      cast.batter.batAim = v3(cross.x, cross.y, cross.h);          // 방망이 끝이 공이 지나는 곳으로
      cast.batter.play('Swing', { fade: 0.06 });
    };
    sc.addAfter = (after, extraEvents = []) => {            // 맞은 뒤 장면을 이어 붙임
      sc.after = after;
      sc.duration = sc.hardStop ?? Math.max(sc.duration, after.end);
      // 새 사건은 모두 지금(결정 순간)보다 뒤라서, 정렬해도 이미 실행한 사건 수(play.fired)는 그대로 맞음
      sc.events.push(...extraEvents);
      sc.events.sort((a, b) => a.t - b.t);
    };
    sc.cross = cross;
    return sc;
  }
  // 파울 공(뒤·옆으로)
  foulAfter(sc) {
    const c = sc.cross, r = this.r;
    const L = launch({ speed: 22 + r() * 10, angle: 20 + r() * 45, spray: r() < 0.5 ? 120 + r() * 60 : -40 - r() * 50, rpm: 2200, from: [c.x, c.y, c.h] });
    const tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 4 });
    return { end: sc.tCross + Math.min(2.4, tr.end.t) + 0.3, update: (t) => { const s = sampleAt(tr, t - sc.tCross); this.cast.ball.set(v3(s.x, s.y, s.h)); } };
  }
  // 포수 미트로(참거나 헛스윙)
  mittAfter(sc, call) {
    this.cast.f[2].play('CatcherSquat', { loop: true, fade: 0 });
    return { end: sc.tCross + 0.9, update: (t) => {} , call };
  }

  // 한 구의 결과를 판정 엔진에 반영
  applyResult(kind, info) {
    const g = this.game;
    const before = { balls: g.balls, strikes: g.strikes };
    const ap = R.applyPitch(R.newGame({ ...g, bases: [...g.bases] }), kind === 'whiff' ? 'strike' : kind);
    Object.assign(g, { balls: ap.state.balls, strikes: ap.state.strikes, outs: ap.state.outs, bases: ap.state.bases, score: ap.state.score, inning: ap.state.inning, half: ap.state.half });
    this.history.push({ ...info, res: kind });
    return { ap, before };
  }

  // ── 타자 모드 ────────────────────────────────────────
  // 투수(컴퓨터)가 카운트에 맞춰 던지고, 나는 공이 오는 동안 [스윙] — 안 누르면 참기
  nextPitch() {
    if (!this.active) return;
    if (this.role === 'batter') return this.batterPitch();
    if (this.role === 'pitcher' || this.role === 'catcher') return this.pitcherPrompt();
  }
  batterPitch() {
    const g = this.game, r = this.r;
    this.guess = this.nextGuess ?? null;
    const prev = this.history.at(-1) || null;
    const call = A.aiPitchCall(g, REP, prev, r);
    const [x, z] = A.execute(call.pitch, A.gridTarget(call.col, call.row), r, 1.0);
    this.drawMiniZone();
    $('#rlPanel').innerHTML = `<div class="rl-help">공이 손을 떠나면 잘 보고, 칠 공이면 <b>스윙</b>! 안 누르면 참아요(볼·스트라이크는 심판이).</div>
      <div class="rl-guess"><span>노림수</span><div class="chips" id="rlGuess"></div></div>
      <button id="rlSwing" class="big">🏏 스윙 <kbd>Space</kbd></button>
      <div class="chips" id="rlSpeed"></div>`;
    this.speedChips();
    this.guessChips();
    let pressed = null;
    const sc = this.pitchScene({ pitch: call.pitch, x, z, decide: (s) => this.batterDecide(s, call, x, z, pressed, prev) });
    const swing = () => { if (pressed === null && this.play.scene === sc && this.play.t > RELEASE * 0.6) { pressed = this.play.t; sc.swing(pressed); } };
    $('#rlSwing').onpointerdown = swing;           // 터치는 손가락을 댄 순간(뗄 때 하는 click은 늦음), 키보드는 click
    $('#rlSwing').onclick = swing;
    this.keySwing = () => $('#rlSwing')?.click();
    this.stage.setCamera('bat', { instant: true });
    this.startScene(sc, () => this.afterPitch());
    this.cur = { sc, call, x, z };
  }
  batterDecide(sc, call, x, z, _p, prev) {
    const g = this.game, zn = A.attackZone(x, z), strike = A.isStrikeLoc(x, z);
    const pressed = sc.swingAt;
    const info = { pitch: call.pitch, x, z };
    let kind, timing = null;
    if (pressed === null) kind = strike ? 'strike' : 'ball';
    else {
      timing = pressed + CONTACT_T - sc.tCross;              // 맞는 순간과 공이 홈에 오는 순간의 차이(음수 = 빠름)
      const c = A.contactResult({ state: g, pitch: call.pitch, x, z, prev, timing, r: this.r, guess: this.guess ?? null });
      kind = c.kind;
      if (c.kind === 'inplay') {
        const out = A.resolveBattedBall(g, c.hit);
        this.pending = out;
        const aft = playAfterContact(this.cast, out.plan, sc.tCross, this.cast.callMarks);
        sc.addAfter(aft, aft.events);
      } else if (c.kind === 'foul') sc.addAfter(this.foulAfter(sc));
    }
    this.cur.kind = kind; this.cur.timing = timing; this.cur.zone = zn; this.cur.info = info;
    const tm = timing === null ? '' : Math.abs(timing) < 0.03 ? '완벽!' : timing < 0 ? (timing < -0.08 ? '너무 빨라요' : '조금 빨라요') : (timing > 0.08 ? '너무 늦어요' : '조금 늦어요');
    if (tm) this.toast(`타이밍: ${tm}`, Math.abs(timing) < 0.03 ? 'good' : '');
  }
  afterPitch() {
    const c = this.cur, g = this.game;
    if (this.role === 'batter') {
      const swung = c.timing !== null;
      const rv = RV[c.zone][swung ? 0 : 1];
      const good = rv > -1;                                   // 득실이 거의 0(경계 공 참기 등)이면 괜찮은 선택으로
      this.stats.total++; if (good) this.stats.good++;
      const what = `${PITCHES[c.call.pitch].name} ${PITCHES[c.call.pitch].kmh}km/h · ${A.ZONE_KO[c.zone]}`;
      const advice = !swung ? (c.zone === 'heart' ? '한가운데 공을 그냥 보내면 손해가 커요. 이런 공은 쳐야 해요!' : c.zone === 'shadow' ? '경계 공은 참아도 괜찮아요(득실이 거의 0).' : '잘 참았어요! 유인구를 참으면 볼넷에 가까워져요.')
        : (c.zone === 'heart' ? '좋은 공을 잘 골라 쳤어요!' : c.zone === 'shadow' ? '경계 공은 쳐도 좋은 타구가 잘 안 나와요. 2스트라이크가 아니면 기다려도 돼요.' : '존 밖 공에 휘둘렀어요. 헛스윙·약한 타구가 나오기 쉬워요.');
      const gIn = A.inGuess(this.guess ?? null, c.x, c.z);
      const gNote = gIn === null ? '' : gIn ? ` <span class="g">노린 ${A.GUESS_KO[this.guess]}이 왔어요!</span>` : ` <span class="b">노린 곳(${A.GUESS_KO[this.guess]})이 아니었어요.</span>`;
      this.tally(A.ZONE_KO[c.zone].split('(')[0] + (swung ? ' 스윙' : ' 참기'), good);
      this.log(`<b>${swung ? '스윙' : '참음'}</b> · ${what}${gNote}<br><span class="${good ? 'g' : 'b'}">${good ? (rv >= 0 ? '좋은 선택' : '괜찮은 선택') : '아쉬운 선택'}(100구당 ${rv > 0 ? '+' : ''}${rv.toFixed(1)}점)</span> ${advice}`, good ? 'ok' : 'no');
    }
    this.finishPitch();
  }
  finishPitch() {
    const c = this.cur, g = this.game;
    let msg;
    if (c.kind === 'inplay') {
      const out = this.pending; this.pending = null;
      const res = out.plan.result;
      const desc = A.describe(out.plan);
      this.history.push({ ...c.info, res: 'inplay' });
      const runs = res.runs;
      Object.assign(g, { outs: res.state.outs, bases: res.state.bases, score: res.state.score, inning: res.state.inning, half: res.state.half, balls: 0, strikes: 0 });
      msg = `${desc}${runs ? ` · ${runs}점` : ''}`;
      if (/홈런/.test(desc)) setTimeout(() => sfx.call('homerun'), 300);
      this.cast.ump.play(out.plan.caught || out.plan.events.some((e) => e.type === 'out') ? 'UmpOut' : 'UmpSafe', { fade: 0.15 });
      this.endPA(msg);
      return;
    }
    const { ap } = this.applyResult(c.kind, c.info);
    const label = { strike: '스트라이크', ball: '볼', foul: '파울', whiff: '헛스윙 스트라이크' }[c.kind];
    if (c.kind === 'strike' || c.kind === 'whiff') this.cast.ump.play('UmpStrike', { fade: 0.15 });
    if (c.kind === 'ball') sfx.call('ball');
    this.toast(label, c.kind === 'ball' ? 'good' : '');
    this.renderBoard();
    this.drawMiniZone();
    if (ap.result === 'strikeout') { setTimeout(() => sfx.call('strikeout'), 700); return this.endPA('삼진 아웃'); }
    if (ap.result === 'walk') { setTimeout(() => sfx.call('walk'), 700); return this.endPA('볼넷 — 1루로'); }
    clearTimeout(this._np); this._np = setTimeout(() => this.active && this.nextPitch(), 900);
  }
  endPA(msg) {
    this.renderBoard();
    this.drawMiniZone();
    const g = this.game;
    this.log(`<b>타석 결과: ${msg}</b>`, 'pa');
    this.stats.pa.push(msg);
    let change = '';
    if (this.halfKey() !== this.half0.key) {                 // 3아웃: 공수 교대
      const h = { ...this.half0, good: this.stats.good - this.half0.good0, total: this.stats.total - this.half0.total0, runs: this.runsNow() - this.half0.runs };
      this.stats.halves.push(h);
      change = `<div class="rl-change">3아웃 — 공수 교대!<small>이번 이닝 좋은 선택 ${h.total ? `${h.good}/${h.total}` : '-'} · 점수 ${h.runs}점</small></div>`;
      this.toast('3아웃 — 공수 교대!', 'good');
      setTimeout(() => sfx.call('out'), 300);
      this.half0 = { key: this.halfKey(), good0: this.stats.good, total0: this.stats.total, runs: this.runsNow() };
    }
    $('#rlPanel').innerHTML = `${change}<div class="rl-result">${msg}</div><div class="rl-row"><button id="rlNext" class="big">다음 타자 ▶</button><button id="rlSum">결과 보기</button></div>`;
    $('#rlSum').onclick = () => this.showSummary();
    $('#rlNext').onclick = () => { this.newBatter(); this.renderBoard(); if (this.role === 'fielder' || this.role === 'runner') this.nextSituation(); else this.nextPitch(); };
    this.keySwing = () => $('#rlNext')?.click();
    if (g.outs === 0 && g.balls === 0 && g.strikes === 0 && !g.bases.some(Boolean) && msg !== '볼넷 — 1루로' && this.history.length) { /* 공수 교대 직후 */ }
  }
  // 노림수: 투구 전에 고르면 그 공이 왔을 때 더 잘 맞고, 아니면 덜 맞음(고르지 않으면 보통)
  guessChips() {
    const opts = [[null, '없음'], ['high', '높은 공'], ['mid', '가운데'], ['low', '낮은 공']];
    $('#rlGuess').innerHTML = opts.map(([k, t]) => `<button data-g="${k ?? ''}" class="${(this.nextGuess ?? '') === (k ?? '') ? 'on' : ''}">${t}</button>`).join('');
    $('#rlGuess').querySelectorAll('button').forEach((b) => (b.onclick = () => {
      this.nextGuess = b.dataset.g || null;                                       // 계속 유지되는 선택
      if (!(this.play.running && this.play.t >= RELEASE)) this.guess = this.nextGuess;   // 공이 손을 떠난 뒤 바꾸면 다음 공부터
      this.guessChips();
    }));
  }
  speedChips() {
    const el = $('#rlSpeed'); if (!el) return;
    const opts = [[1, '실제 속도'], [0.5, '½ 느리게'], [0.25, '¼ 아주 느리게']];
    el.innerHTML = opts.map(([k, l]) => `<button data-k="${k}" class="${this.play.speed === k ? 'on' : ''}">${l}</button>`).join('');
    el.querySelectorAll('button').forEach((b) => (b.onclick = () => { this.play.speed = +b.dataset.k; this.speedChips(); }));
  }

  // ── 투수·포수 모드: 구종·코스 고르기 → 던지기 ─────────────────
  pitcherPrompt() {
    const catcher = this.role === 'catcher';
    this.sel = this.sel || { pitch: 'four', cell: [0, 0] };
    const b = this.batter;
    $('#rlPanel').innerHTML = `<div class="rl-help">${catcher ? `<b>타자 분석</b>: ${b.kind}. 왼쪽 존의 <span style="color:#ff7a70">빨간 칸</span>은 잘 치는 곳, <span style="color:#7fb3ff">파란 칸</span>은 약한 곳이에요. 사인을 내 보세요.` : '구종을 고르고, 왼쪽 존에서 던질 곳을 눌러요. 볼카운트를 보며 볼배합을 짜 봐요.'}</div>
      <div class="pitchlist">${REP.map((p, i) => `<button data-p="${p}" class="${this.sel.pitch === p ? 'on' : ''}"><kbd>${KEYS[i]}</kbd><b>${SHORT[p]}</b> ${PITCHES[p].name}<small>${PITCHES[p].kmh}km/h</small></button>`).join('')}</div>
      <button id="rlThrow" class="big">${catcher ? '🧤 사인 내기' : '⚾ 던지기'} <kbd>Space</kbd></button>`;
    $('#rlPanel').querySelectorAll('.pitchlist button').forEach((el) => (el.onclick = () => { this.sel.pitch = el.dataset.p; this.pitcherPrompt(); }));
    $('#rlThrow').onclick = () => this.throwSelected();
    this.keySwing = () => this.throwSelected();
    this.keyPitch = (k) => { const i = KEYS.indexOf(k); if (i >= 0) { this.sel.pitch = REP[i]; this.pitcherPrompt(); } };
    this.drawMiniZone({ pick: true, heat: catcher ? b.hot : null, sel: this.sel.cell });
    this.stage.setCamera('bat');
  }
  onPickCell(col, row) { this.sel.cell = [col, row]; this.drawMiniZone({ pick: true, heat: this.role === 'catcher' ? this.batter.hot : null, sel: this.sel.cell }); }
  throwSelected() {
    if (this.play.running) return;
    const g = this.game, r = this.r, prev = this.history.at(-1) || null;
    const [col, row] = this.sel.cell;
    const call = { pitch: this.sel.pitch, col, row };
    this.pitches = (this.pitches || 0) + 1;
    // 체력: 투구 수가 60개를 넘으면 제구가 조금씩 흔들림(100개쯤에서 약 25% 더 빗나감)
    const tired = 1 + Math.max(0, this.pitches - 60) / 160;
    const skill = (this.role === 'catcher' ? 0.85 : 1.0) / tired;   // 포수 모드: 컴퓨터 투수가 조금 더 빗나감
    const [x, z] = A.execute(call.pitch, A.gridTarget(col, row), r, skill);
    const zone = A.attackZone(x, z);
    const tips = A.adviseSequence(g, call, prev && { ...prev, col: prev.col, row: prev.row }, A.attackZone(...A.gridTarget(col, row)));
    const profile = { ...this.batter.profile };
    // 포수 모드: 타자의 강점·약점이 맞히는 정도에 영향
    if (this.role === 'catcher' && Math.abs(col) <= 1 && Math.abs(row) <= 1) profile.contact = (profile.contact || 0) + (this.batter.hot[(1 - row) * 3 + (col + 1)] - 0.5) * 0.3;
    $('#rlPanel').innerHTML = `<div class="rl-help">${PITCHES[call.pitch].name}을(를) ${A.ZONE_KO[A.attackZone(...A.gridTarget(col, row))]} 쪽으로…</div>`;
    const sc = this.pitchScene({ pitch: call.pitch, x, z, decide: (s) => {
      const sw = A.batterSwings(g, call.pitch, x, z, profile, prev, r);
      let kind;
      if (!sw.swing) kind = A.isStrikeLoc(x, z) ? 'strike' : 'ball';
      else {
        s.swing(s.tCross - CONTACT_T - 0.01);
        const c = A.contactResult({ state: g, pitch: call.pitch, x, z, prev, r, profile });
        kind = c.kind;
        if (c.kind === 'inplay') {
          const out = A.resolveBattedBall(g, c.hit); this.pending = out;
          const aft = playAfterContact(this.cast, out.plan, s.tCross, this.cast.callMarks);
          s.addAfter(aft, aft.events);
        } else if (c.kind === 'foul') s.addAfter(this.foulAfter(s));
      }
      this.cur.kind = kind; this.cur.zone = zone; this.cur.info = { pitch: call.pitch, x, z, col, row };
    } });
    // 타자가 스윙하면 그 순간 애니메이션: 결정은 홈 직전에 하지만 스윙 동작은 미리 시작해야 하므로, 결정을 앞당겨 둠
    const decideEarly = sc.events.find((e) => e.t === sc.tCross - 0.001);
    decideEarly.t = sc.tCross - CONTACT_T - 0.02;
    this.cur = { sc, call, x, z, tips, missed: Math.hypot(x - A.gridTarget(col, row)[0], z - A.gridTarget(col, row)[1]) };
    this.startScene(sc, () => {
      const c = this.cur;
      const before = { ...g };
      this.pitchLog(c);
      this.finishPitch();
    });
  }
  pitchLog(c) {
    const miss = c.missed > 0.15 ? ` <span class="b">(노린 곳에서 ${Math.round(c.missed * 100)}cm 빗나감)</span>` : '';
    const label = { strike: '스트라이크', ball: '볼', foul: '파울', whiff: '헛스윙', inplay: '인플레이' }[c.kind];
    const good = ['strike', 'whiff', 'foul'].includes(c.kind) || (c.kind === 'inplay' && this.pending && this.pending.plan.events.some((e) => e.type === 'out'));
    this.stats.total++; if (good) this.stats.good++;
    this.tally(PITCHES[c.call.pitch].name, good);
    this.log(`<b>${SHORT[c.call.pitch]} → ${label}</b>${miss}<br>${c.tips.length ? c.tips.map((t) => `· ${t}`).join('<br>') : '· ' + (good ? '좋아요!' : '타자에게 유리한 결과예요.')}`, good ? 'ok' : 'no');
  }

  // ── 수비·주자 모드: 상황을 만들어 결정 ─────────────────────
  nextSituation() {
    const r = this.r, g = this.game;
    const role = this.role;
    // 주자 상황·타구 고르기(교육에 좋은 장면이 자주 나오도록)
    const kinds = role === 'fielder'
      ? [{ bases: [1, 0, 0], hit: { speed: 30 + r() * 8, angle: -8 + r() * 6, spray: 30 + r() * 45, rpm: -900 } },
         { bases: [1, 1, 0], hit: { speed: 30 + r() * 8, angle: -8 + r() * 6, spray: 20 + r() * 60, rpm: -900 } },
         { bases: [0, 1, 0], hit: { speed: 26 + r() * 8, angle: -8 + r() * 6, spray: 50 + r() * 35, rpm: -900 } },
         { bases: [0, 0, 1], hit: { speed: 24 + r() * 10, angle: -8 + r() * 6, spray: 20 + r() * 60, rpm: -900 } },
         { bases: [1, 0, 1], hit: { speed: 30 + r() * 8, angle: -8 + r() * 6, spray: 30 + r() * 45, rpm: -900 } }]
      : [{ bases: [1, 0, 0], hit: { speed: 35 + r() * 6, angle: 8 + r() * 10, spray: 15 + r() * 60, rpm: 1400 }, me: 1 },
         { bases: [0, 1, 0], hit: { speed: 35 + r() * 6, angle: 8 + r() * 10, spray: 15 + r() * 60, rpm: 1400 }, me: 2 },
         { bases: [0, 0, 1], hit: { speed: 34 + r() * 6, angle: 30 + r() * 10, spray: 20 + r() * 50, rpm: 2200 }, me: 3, fly: true },
         { bases: [0, 1, 0], hit: { speed: 36 + r() * 5, angle: 30 + r() * 8, spray: 15 + r() * 30, rpm: 2200 }, me: 2, fly: true }];
    const k = kinds[Math.floor(r() * kinds.length)];
    g.bases = k.bases.map(Boolean); g.outs = Math.floor(r() * 2); g.balls = 0; g.strikes = 0;
    this.renderBoard(); this.history = []; this.drawMiniZone();
    const f = A.chooseFielder(k.hit);
    const st = { outs: g.outs, bases: k.bases };
    const base = { state: st, hit: k.hit, field: { by: f.by, air: f.air } };
    this.sit = { k, f, base, st };
    if (role === 'fielder') return this.fielderSituation();
    return this.runnerSituation();
  }
  // 수비수 눈높이: (x, y)에 선 선수의 등 뒤 조금 위에서 내야 가운데를 봄
  eyeBehind(x, y, back = 7, h = 6) {
    const d = Math.hypot(x, y) || 1, ux = x / d, uy = y / d;
    const far = d > 45;                                       // 외야수: 더 높이, 더 뒤에서
    const [cx, cy] = uv(far ? 22 : 15, 0);
    Stage.eye.pos = v3(x + ux * (far ? 9 : back), y + uy * (far ? 9 : back), far ? 10 : h);
    Stage.eye.look = v3(cx * 0.75 + x * 0.25, cy * 0.75 + y * 0.25, 0);
  }
  // 수비: 공을 잡는 순간 멈추고 '어디로 던질까'
  fielderSituation() {
    const { base, k } = this.sit;
    const none = planPlay({ ...base, throws: [] });
    const options = [['던지지 않음', []], ['1루', [1]]];
    if (k.bases[0]) options.push(['2루', [2]], ['병살(2루→1루)', [2, 1]]);
    if (k.bases[1] || k.bases[0] && k.bases[1]) options.push(['3루', [3]]);
    if (k.bases[2] || k.bases[1]) options.push(['홈', [4]]);
    const results = options.map(([label, th]) => { const p = planPlay({ ...base, throws: th }); const outs = p.events.filter((e) => e.type === 'out').length; return { label, th, p, outs, runs: p.result.runs, score: outs - p.result.runs * 1.3 - th.length * 0.01 }; });
    const best = results.reduce((a, b) => (b.score > a.score ? b : a));
    this.sitRes = { results, best };
    const me = none.catch.by, POS = ['', '투수', '포수', '1루수', '2루수', '3루수', '유격수', '좌익수', '중견수', '우익수'];
    const where = k.bases.some(Boolean) ? `주자 ${k.bases.map((b, i) => (b ? i + 1 : '')).filter(Boolean).join('·')}루` : '주자 없음';
    // 1) 잡는 순간까지 재생: 내 자리 등 뒤에서 봄
    this.eyeBehind(...FIELD_POS[me]);
    const pre = this.atBatToContact(none, none.catch.t - 0.05, () => {
      this.eyeBehind(none.catch.x, none.catch.y, 6, 5);
      this.stage.setCamera('eye');
      this.labelRunners(none);
      $('#rlPanel').innerHTML = `<div class="rl-help"><b>내가 잡았어요!</b> (${where} · ${this.game.outs}아웃) 주자들이 어디쯤 왔는지 보고, 어디로 던질지 골라요.</div>
        <div class="opts">${results.map((x, i) => `<button data-i="${i}"><kbd>${i + 1}</kbd> ${x.label}</button>`).join('')}</div>`;
      $('#rlPanel').querySelectorAll('.opts button').forEach((b) => (b.onclick = () => this.fielderChoose(+b.dataset.i)));
      this.keyPitch = (key) => { const i = +key - 1; if (results[i]) this.fielderChoose(i); };
    });
    this.stage.setCamera('eye');
    this.cast.f[me].setLabel('나', '#ffe14d');
    $('#rlPanel').innerHTML = `<div class="rl-help">나는 <b>${me}번 ${POS[me]}</b>! ${where} · ${this.game.outs}아웃. 공이 오면 어디로 던질지 미리 생각해 둬요.</div>`;
    this.cur = { pre };
  }
  // 멈춘 순간 주자 머리 위 이름표(어느 주자가 어디로 뛰는지)
  labelRunners(plan) {
    const name = { B: '타자', 1: '1루 주자', 2: '2루 주자', 3: '3루 주자' };
    const P = { B: this.cast.batter, 1: this.cast.runners[0], 2: this.cast.runners[1], 3: this.cast.runners[2] };
    for (const [k, r] of Object.entries(plan.runners)) {
      if (k === 'B' && r.to === 0) continue;
      P[k]?.setLabel(r.to > r.from || k === 'B' ? `${name[k]}→${r.to === 4 ? '홈' : r.to + '루'}` : `${name[k]}(멈춤)`, r.to > r.from || k === 'B' ? '#9fd3ff' : '#d0d6dc');
    }
  }
  fielderChoose(i) {
    const { results, best } = this.sitRes;
    const ch = results[i];
    this.keyPitch = null;
    this.replayFrom(ch.p, () => {
      const g = this.game, res = ch.p.result;
      const good = ch.score >= best.score - 1e-6;
      this.stats.total++; if (good) this.stats.good++;
      this.tally(g.bases.some(Boolean) ? `주자 ${g.bases.map((b, k) => (b ? k + 1 : '')).filter(Boolean).join('·')}루 상황` : '주자 없음', good);
      Object.assign(g, { outs: res.state.outs, bases: res.state.bases, score: res.state.score, inning: res.state.inning, half: res.state.half });
      const desc = `${ch.label}: 아웃 ${ch.outs}개${ch.runs ? `, ${ch.runs}점 줌` : ''}`;
      const why = good ? '가장 좋은 선택이에요!' : `더 좋은 선택: <b>${best.label}</b>(아웃 ${best.outs}개${best.runs ? `, ${best.runs}점` : ''}).`;
      const force = ch.p.throws.map((t) => (t.kind === 'force' ? `${t.to === 4 ? '홈' : t.to + '루'}는 포스(밟기만)` : t.kind === 'tag' ? `${t.to === 4 ? '홈' : t.to + '루'}는 태그 필요` : '')).filter(Boolean).join(', ');
      this.log(`<b>${desc}</b><br>${why}${force ? `<br>· ${force}` : ''}`, good ? 'ok' : 'no');
      this.endPA(desc);
    });
  }
  // 주자: 공이 맞은 직후 멈추고 '어디까지 / 언제 출발'
  runnerSituation() {
    const { base, k } = this.sit;
    const me = k.me;
    const opts = k.fly
      ? [['잡히는 걸 보고 출발(태그업)', { to: me + 1, go: 'catch' }], ['바로 출발', { to: me + 1, go: 'early' }], ['가지 않음', { to: me }]]
      : [['멈춤(그대로)', { to: me }], ['한 베이스', { to: me + 1 }], ['두 베이스', { to: Math.min(4, me + 2) }]];
    const results = opts.map(([label, rr]) => {
      const runners = { [me]: rr };
      const spec = { ...base, runners };
      const b = A.bestThrows(spec);
      const p = b.plan;
      const meOut = p.events.some((e) => e.type === 'out' && e.who === me);
      const gain = meOut ? -1 : (rr.to - me) * (p.result.runs > 0 ? 1.2 : 1);
      return { label, rr, p, meOut, score: gain + p.result.runs * 0.5 };
    });
    const best = results.reduce((a, b) => (b.score > a.score ? b : a));
    this.sitRes = { results, best, me };
    const none = results[0].p;
    this.atBatToContact(none, 0.25, () => {
      $('#rlPanel').innerHTML = `<div class="rl-help">나는 <b>${me}루 주자</b>! ${k.fly ? '높은 뜬공이에요. 잡히면 원래 베이스를 다시 밟아야 해요.' : '공이 외야로 갔어요.'} 어떻게 할까요?</div>
        <div class="opts">${results.map((x, i) => `<button data-i="${i}"><kbd>${i + 1}</kbd> ${x.label}</button>`).join('')}</div>`;
      $('#rlPanel').querySelectorAll('.opts button').forEach((b) => (b.onclick = () => this.runnerChoose(+b.dataset.i)));
      this.keyPitch = (key) => { const i = +key - 1; if (results[i]) this.runnerChoose(i); };
    });
  }
  runnerChoose(i) {
    const { results, best, me } = this.sitRes;
    const ch = results[i];
    this.keyPitch = null;
    this.replayFrom(ch.p, () => {
      const g = this.game, res = ch.p.result;
      const good = ch.score >= best.score - 1e-6;
      this.stats.total++; if (good) this.stats.good++;
      this.tally(ch.p.caught ? '뜬공 때 주루' : '땅볼·안타 때 주루', good);
      Object.assign(g, { outs: res.state.outs, bases: res.state.bases, score: res.state.score, inning: res.state.inning, half: res.state.half });
      const desc = `${ch.label}: ${ch.meOut ? '아웃!' : ch.rr.to === 4 ? '득점!' : ch.rr.to === me ? '그대로 세이프' : `${ch.rr.to}루 세이프`}`;
      const why = good ? '좋은 판단이에요!' : `더 좋은 판단: <b>${best.label}</b>${best.meOut ? '' : best.rr.to === 4 ? '(득점)' : ''}.`;
      const note = ch.rr.go === 'early' && ch.p.caught ? '<br>· 뜬공이 잡히기 전에 떠나면 다시 돌아가야 하고, 공이 먼저 오면 아웃이에요.' : ch.rr.go === 'catch' ? '<br>· 수비가 공에 닿는 순간부터 출발할 수 있어요(태그업).' : '';
      this.log(`<b>${desc}</b><br>${why}${note}`, good ? 'ok' : 'no');
      this.endPA(desc);
    });
  }
  // 투구 → 맞는 순간(잡는 순간)까지 재생하고 멈춤
  atBatToContact(plan, stopAt, onStop) {
    const sc = this.pitchScene({ pitch: 'four', x: 0, z: 0.85, decide: (s) => {
      s.swing(s.tCross - CONTACT_T - 0.01);
      const aft = playAfterContact(this.cast, plan, s.tCross, this.cast.callMarks);
      s.addAfter(aft, aft.events);
    } });
    const ev = sc.events.find((e) => e.t === sc.tCross - 0.001); ev.t = sc.tCross - CONTACT_T - 0.02;
    this.stage.setCamera(Math.hypot(plan.catch.x, plan.catch.y) > 45 ? 'high' : 'infield');
    $('#rlPanel').innerHTML = `<div class="rl-help">상황을 잘 보세요… (${this.game.outs}아웃)</div>`;
    const stopT = sc.tCross + stopAt;
    sc.duration = stopT; sc.hardStop = stopT;
    if (this.role === 'runner') this.cast.runners[this.sit.k.me - 1].setLabel('나', '#ffe14d');
    this.startScene(sc, () => { this.pauseT = stopT; onStop(); });
    return sc;
  }
  // 고른 결과로 장면을 처음부터 다시 만들고, 멈춘 시각부터 이어서 재생
  replayFrom(plan, onEnd) {
    const sc = this.pitchScene({ pitch: 'four', x: 0, z: 0.85, decide: (s) => {
      s.swing(s.tCross - CONTACT_T - 0.01);
      const aft = playAfterContact(this.cast, plan, s.tCross, this.cast.callMarks);
      s.addAfter(aft, aft.events);
      this.lastAfter = aft;
    } });
    const ev = sc.events.find((e) => e.t === sc.tCross - 0.001); ev.t = sc.tCross - CONTACT_T - 0.02;
    if (this.role === 'fielder') this.cast.f[plan.catch.by]?.setLabel('나', '#ffe14d');
    this.startScene(sc, () => { this.lastAfter?.reveal(); onEnd(); });
    // 멈춘 곳까지 빨리 감기(사건은 순서대로 바로 실행)
    const t0 = this.pauseT || 0;
    while (this.play.fired < sc.events.length && sc.events[this.play.fired].t <= t0) sc.events[this.play.fired++].fn();
    this.play.t = t0;
    $('#rlPanel').innerHTML = `<div class="rl-help">결과를 보세요…</div>`;
  }
  // 결과 요약: 지금까지의 선택을 항목별로
  showSummary() {
    const st = this.stats, pct = st.total ? Math.round((st.good / st.total) * 100) : 0;
    const rows = Object.entries(st.by).sort((a, b) => b[1].total - a[1].total)
      .map(([k, v]) => `<tr><td>${k}</td><td>${v.good}/${v.total}</td><td><i style="width:${Math.round((v.good / v.total) * 100)}%"></i></td></tr>`).join('');
    const tip = { batter: '한가운데는 치고, 존 밖은 참는 것이 기본이에요.', pitcher: '초구 스트라이크, 2스트라이크 뒤엔 존 밖 변화구가 기본이에요.', catcher: '타자의 약한 칸(파랑)을 노리고, 같은 공을 연속으로 같은 곳에 주지 마세요.', fielder: '앞 주자를 잡을 수 있으면 앞 주자, 확실하지 않으면 1루가 안전해요.', runner: '뜬공은 잡히는 순간 출발(태그업), 땅볼은 밀려나면 꼭 뛰어요.' }[this.role];
    const el = document.createElement('div'); el.id = 'rlSummary';
    el.innerHTML = `<div class="box"><h3>${ROLES[this.role].name} 결과</h3>
      <p class="big">${st.good}/${st.total} <small>좋은 선택 ${pct}%</small></p>
      ${rows ? `<table>${rows}</table>` : '<p>아직 기록이 없어요.</p>'}
      <p class="tip">${tip}</p>
      <p class="pa">타석 결과: ${st.pa.slice(-8).join(' · ') || '-'}</p>
      <div class="rl-row"><button id="rlSumClose" class="big">계속하기</button><button id="rlSumNew">처음부터</button></div></div>`;
    document.body.appendChild(el);
    $('#rlSumClose').onclick = () => el.remove();
    $('#rlSumNew').onclick = () => { el.remove(); this.start(this.role); };
  }
  stop() {
    this.active = false; clearTimeout(this._np);
    document.getElementById('rlSummary')?.remove(); this.keySwing = null; this.keyPitch = null; this.play.running = false; this.play.speed = 1; }
}
