// 나 홀로 경기: 우리 팀의 공은 모두 내가 던지고, 우리 팀 타석에도 모두 내가 선다. 다른 수비수와 먼저 나간 주자는 컴퓨터가 맡는다.
// 공 하나가 끝날 때마다 onSave로 적어 두므로, 끄고 나가도 그 자리에서 이어서 할 수 있다. 그림 없이도 돌아간다.
import { BASE_KO, rng, VB, VR } from '../sim/base.js';
import { catcherSign } from '../sim/aibat.js';
import { FORM } from '../sim/pitching.js';
import { BEND, KIND, PITCHES } from '../play/pitches.js';
import { eyeOf, FOE, Match, OURS } from './match.js';
import { KIND_KO, pitchName } from './arms.js';
import { nameOf } from './roster.js';
import { squadOf, swingOf } from './players.js';
import { EASE, judgeBat, keepBatting } from './sits/batter.js';
import { batterEnd, keepPitching } from './sits/pitcher.js';
import { PEN, PLAN, STARTER } from './squad.js';
import { jo } from './why.js';

export const LENGTHS = [3, 5, 9], EXTRA = 2;                                        // 고를 수 있는 길이, 비겼을 때 더 하는 이닝(9이닝이면 KBO 정규시즌처럼 11회까지)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), other = (t) => (t === 'home' ? 'away' : 'home');
const HW = 0.2525, TIRED = [0.7, 0.5];                                              // 스트라이크 존의 반쪽 너비(공 반지름까지), 지치기 시작하는 때와 다 지칠 때까지(한계의 몇 배)
const batLine = (i) => ({ i, pa: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, bb: 0, so: 0, rbi: 0, r: 0, sb: 0, log: [] }), armLine = (i) => ({ i, n: 0, o: 0, k: 0, bb: 0, h: 0, hr: 0, r: 0 });

// 타석이 끝났나(인플레이, 볼넷, 몸에 맞는 공, 삼진, 낫아웃, 쓰리번트)
export const over = (P) => !!(P.batted && P.dead !== 'foul' || P.dead === 'hbp' || P.d3 || P.kind === 'ball' && P.state.balls === 3 || P.kind === 'strike' && P.state.strikes === 2 || P.bunt && P.dead === 'foul' && P.state.strikes === 2);
// 끝난 타석을 기록지의 한 칸으로. hit: 안타로 적을 것인가(match.js의 settle이 정함)
export function lineOf(P, hit) {
  const a = P.state, B = P.runner('B'), n = P.outs - a.outs, runs = P.result?.runs || 0; if (P.dead === 'home_run') return { t: '홈런', ab: 1, h: 1, hr: 1, rbi: runs }; if (P.dead === 'hbp') return { t: '사구', bb: 1, rbi: runs }; if (P.kind === 'ball') return { t: '볼넷', bb: 1, rbi: runs };
  if (P.d3) return { t: B.out ? '낫아웃' : '낫아웃 출루', ab: 1, so: 1, rbi: 0 }; if (!P.batted || P.dead === 'foul') return { t: '삼진', ab: 1, so: 1, rbi: 0 };
  if (hit) { const k = P.dead === 'ground_rule_double' ? 2 : clamp(B.touched, 1, 3); return { t: ['', '안타', '2루타', '3루타'][k], ab: 1, h: 1, b2: +(k === 2), b3: +(k === 3), rbi: runs }; }
  if (n >= 2) return { t: '병살', ab: 1, rbi: 0 }; if (P.flyCaught || P.ifly) return P.result?.runs ? { t: '희생플라이', ab: 0, rbi: runs } : { t: P.h.angle < 18 ? '직선타' : '뜬공', ab: 1, rbi: 0 };
  if (B.out) return P.bunt && P.R.some((r) => r.k && !r.out && (r.done || r.touched > r.k)) ? { t: '희생번트', ab: 0, rbi: runs } : { t: '땅볼', ab: 1, rbi: runs }; return n ? { t: '땅볼', ab: 1, rbi: runs } : { t: '실책 출루', ab: 1, rbi: 0 };
}

// 도루가 되거나 안 된 까닭: 출발, 공의 빠르기, 발 가운데 가장 컸던 것
const stealWhy = (P, ok) => { const j = P.p.jump ?? 0.3, v = P.pt?.kmh || 0; return ok ? (j < 0.16 ? '출발이 빨랐어요' : v && v < 130 ? '공이 느려서 시간이 넉넉했어요' : '송구보다 발이 빨랐어요') : j > 0.4 ? '출발이 늦었어요' : v >= 140 ? '포수가 빠른 공을 받아 일찍 던졌어요' : '포수의 송구가 더 빨랐어요'; };

export class SoloMatch extends Match {
  // me: 내 선수의 자리(1~9). 내 선수도 아홉 명 가운데 한 명으로 나옴
  // club: 우리 구단, foe: 상대 구단, turn: 몇 번째 선발이 나오나
  constructor({ innings = 9, me = 6, club = 'waves', foe = 'wolves', turn = 0, homeTurn = 0, ...o } = {}) {
    super({ ...o, pos: 1, innings }); const r = this.r; this.solo = true; this.teams = { home: [club, homeTurn], away: [foe, turn] }; this.idx = me - 1; this.first = innings; this.max = innings + EXTRA; this.kit = Math.floor(r() * STARTER.length);
    this.ord = { home: this.squad('home').order.map((i) => (i === 9 && !this.idx ? 0 : i)), away: [...this.squad('away').order] };                                                // 내 선수가 투수면 지명타자까지 겸함
    this.staff = { home: [armLine(0)], away: [armLine(0)] }; this.box = { home: this.ord.home.map(batLine), away: this.ord.away.map(batLine) }; this.duty = {}; this.mix = []; this.told = []; this.seen = []; this.heat = 0; this.hand = false; this.new = null;
  }
  get name() { return '나 홀로'; }
  squad(t) { return squadOf(...this.teams[t]); }
  bat(t, i) { return this.squad(t).bats[i]; }                                                  // 그 타자의 특징
  get def() { return other(this.off); }
  // 지금 마운드에 선 투수
  arm(t) { const S = this.staff[t], L = S[S.length - 1], A = this.squad(t).staff[L.i]; return { ...A, i: L.i, line: L, arms: t === 'away' ? A.arms || STARTER[this.kit] : null, tired: clamp((L.n - TIRED[0] * A.lim) / (TIRED[1] * A.lim), 0, 1), fuel: clamp(1 - L.n / ((TIRED[0] + TIRED[1]) * A.lim), 0, 1) }; }
  spare(t) { return PEN.filter((i) => !this.staff[t].some((p) => p.i === i)); }     // 아직 나오지 않은 투수. 한 번 내려간 투수는 다시 나올 수 없음
  swap(t, i) { if (!this.spare(t).includes(i)) return false; this.staff[t].push(armLine(i)); this.new = { t, i }; this.onSave?.(this); return true; }
  cast() { return { ...super.cast(), P: this.staff[this.def].at(-1).i }; }
  // 두 팀 선수의 발과 투수의 폼을 한 플레이에 옮김
  gear(o = {}) {
    const t = this.off, A = this.arm(this.def), sp = {}; sp.B = VB + 0.45 * this.bat(t, this.batter).spd; this.on.forEach((i, k) => { if (i !== null) sp['R' + (k + 1)] = VR + 0.5 * this.bat(t, i).spd; }); return { form: A.form, lefty: A.left ? { 1: true } : undefined, brisk: true, slip: this.slip, ...o, lead: { 2: 5.3, ...o.lead }, speed: { ...sp, ...o.speed } };
  }
  sit(x = {}) { const s = super.sit(x), b = this.batter; s.lefty = this.mine && b === this.idx ? this.left : this.bat(this.off, b).left; if (!(this.mine && b === this.idx)) s.clip = swingOf(this.squad(this.off).list[b].name); s.leftP = !!this.arm(this.def).left; s.o = this.gear(x.o); return s; }

  *stepG() {
    if (this.done) return { over: true }; if (this.turn) return this.change(); if (this.pass || this.hand) { this.pass = false; const T = this.mine ? OURS : FOE[this.level], k = this.r(); return yield* this.show(k < T.k ? 'strikeout' : k < T.k + T.bb ? 'walk' : 'hit'); }
    return { sit: this.mine ? this.batting() : this.pitching() };
  }
  // 공수 교대. 상대는 정해 둔 회가 되면 투수를 바꾸고, 우리 투수가 지쳤으면 바꿀지 물어봄
  change() {
    const back = !!this.turn.back, st = this.st; this.turn = null; if (!back) { this.hand = false; this.heat = 0; this.wary = 0; } if (this.mine) { const L = PLAN[this.first], w = L[Math.min(st.inning, L.length) - 1]; if (w && !back) this.swap('away', w); }
    const A = this.arm('home'), ask = !this.mine && A.tired > 0.25 && this.spare('home').length > 0 && this.asked !== A.i; if (ask) this.asked = A.i; const x = { half: true, back, state: st, runs: this.runs, mine: this.mine, ask, fresh: this.new?.t === this.def ? this.new.i : null }; if (this.mine) this.new = null; return x;
  }

  // ── 내 타석 ──
  // 도루를 시킬 수 있는 주자(앞 베이스가 비어 있음). 없으면 null
  thief() { const [a, b, c] = this.on, k = a !== null && b === null ? 1 : b !== null && c === null && a === null ? 2 : 0; if (!k) return null; const i = this.on[k - 1], spd = this.bat('home', i).spd; return { k, i, spd, name: nameOf('home', i), run: spd >= 0.45 ? '발이 빨라요' : spd <= -0.45 ? '발이 느려요' : '발은 보통이에요' }; }
  // 발 빠른 주자가 처음 나갔을 때 도루를 알려 줌
  tip(t) { const T = this.thief(); if (!T || T.spd < 0.45 || this.told.includes('thief')) return t; this.told.push('thief'); return `${T.k}루 주자 ${jo(T.name, '은/는')} 발이 빨라요. 도루를 시킬 수 있어요`; }
  batting() {
    if (this.heat >= 4 && this.hot !== this.st.inning && this.spare('away').length > 1) { this.hot = this.st.inning; this.swap('away', this.spare('away')[0]); } const T = this.bat('home', this.batter), news = this.new?.t === 'away' ? this.new.i : null; this.seen = []; this.new = null;
    const s = this.sit({ user: { R: 'B', bat: true }, tag: `${this.no}번 타자`, goal: this.tip(this.now() + (this.at.home < 3 ? `. ${eyeOf(this.level)}` : '')), wait: 0.6, power: T.pow * 2.2, wide: 1 + 0.12 * T.eye, luck: this.level < 2 && !this.heat ? 2 : 1, canRun: this.thief(), news, flow: (P, g) => this.batFlow(P, g) }); s.pitch = this.ball(s.state); return s;
  }
  get no() { return this.at[this.off] % 9 + 1; }
  // 상대 투수가 던질 공: 볼카운트와 앞서 던진 공, 타자가 약한 갈래를 보고 구종을 고르고, 존 안이나 유인하는 자리로 던짐
  ball(st) {
    const r = this.r, lv = this.smart ?? this.level, A = this.arm('away'), T = this.bat('home', this.batter), left = this.batter === this.idx ? this.left : T.left, arms = A.arms.slice(0, lv ? 4 : 3), type = catcherSign(st, { arms, seen: this.seen, left, weak: T.weak, r }).type, kmh = Math.round(PITCHES[type].kmh + (FORM[A.form]?.kmh || 0) + A.kmh + (r() - 0.5) * 4 - 6 * A.tired);
    if (this.seen.length && r() < 0.01) return { type: 'four', to: [0.4, 0.9], hbp: true }; const zone = r() < [0.68, 0.58, 0.52][lv] + st.balls * 0.08 - st.strikes * 0.12, to = zone ? [(r() - 0.5) * 2 * (HW - 0.04), 0.54 + r() * 0.47] : this.lure(type, A.left); this.seen.push({ type, kmh, to }); return { type, to, kmh, jump: 0.04 + r() * 0.52 };        // jump: 도루 사인을 냈을 때 투수가 움직인 뒤 주자가 뛰기 시작할 때까지(초). 늘 같지 않으므로 발이 빨라도 잡힐 수 있고 느려도 살 수 있음
  }
  // 존 밖으로 빼는 공: 떨어지는 공은 아래로, 옆으로 휘는 공은 휘는 쪽으로, 빠른 공은 높게
  lure(type, left) {
    const r = this.r, k = 0.09 + 0.15 * r(), u = r(), K = KIND[type], s = Math.sign((BEND[type]?.[0] || 0) * (left ? 1 : -1)) || (r() < 0.5 ? -1 : 1), low = [(r() - 0.5) * 0.36, 0.46 - k], side = [s * (HW + k), 0.52 + r() * 0.36];
    return K === 'fast' ? (u < 0.42 ? [(r() - 0.5) * 0.36, 1.09 + k] : u < 0.55 ? low : [(u < 0.78 ? 1 : -1) * (HW + k), 0.6 + r() * 0.36]) : K === 'side' ? (u < 0.68 ? side : low) : u < 0.76 ? low : side;
  }
  // 공 하나가 끝났을 때의 작은 글: 처음 나온 일은 뜻을 풀어 주고, 그다음부터는 구종과 빠르기를 적음(내 스윙이 어땠는지는 늘 알려 줌)
  word(P, n, bat) {
    if (!n?.say || P.pick || !P.pt || !P.kind && P.dead !== 'foul') return n; const foul = P.dead === 'foul', k = (bat ? 'b:' : 'p:') + (foul ? '파울' : n.say[0]), w = `${pitchName(P.p.type)} ${Math.round(P.pt.kmh)}km`; if (!this.told.includes(k)) { this.told.push(k); return { ...n, pause: foul ? 1.3 : 1.5 }; }
    const e = bat && P.contact?.why && EASE[P.contact.why]; return { ...n, say: [foul ? '파울' : n.say[0], e ? `${w}. ${e}` : w], pause: foul ? 0.85 : 1.05 };
  }
  batFlow(P, g) {
    const run = P.log.filter((e) => e.k === 'steal').map((e) => P.runner(e.who)), out = run.find((r) => r.out), b = P.result?.state; let n = keepBatting(P, g); if (!n && !over(P) && P.outs < 3 && b && b.half === P.state.half) n = { state: { ...b }, pause: 1.35 };                                                                                   // 뛰던 주자만 아웃되고 타석은 이어짐
    if (!n) return null; n = this.word(P, n, true); if (run.length && P.dead !== 'foul') { const r = out || run[0], to = BASE_KO[r.k + 1], ok = !r.out && r.touched > r.k, w = P.kind === 'strike' ? (P.truth?.swung ? '헛스윙' : '스트라이크') : '볼'; Object.assign(n, r.out ? { say: [`${to} 도루 실패`, `공은 ${w}. ${stealWhy(P, false)}`], good: false, bad: true } : ok ? { say: [`${to} 도루 성공!`, `공은 ${w}. ${stealWhy(P, true)}`], good: true, bad: false } : {}, { pause: 1.8, tv: false }); }
    const m = this.on_(P, n); return m && { ...m, tag: `${this.no}번 타자`, pitch: this.ball(m.state), canRun: this.thief(), goal: this.tip(this.now()), o: this.gear() };
  }

  // ── 내 투구 ──
  pitching() { return this.sit({ user: { F: 1, pitch: true }, tag: '투수', goal: this.now(), pitch: { type: 'four', to: [0.02, 0.7] }, wait: 0.25, ...this.duel(), ...this.runner1(), flow: (P, g) => this.armFlow(P, g) }); }
  // 지금 투수와 타자의 힘겨루기: 지치면 느려지고 빗나가며, 점수를 많이 준 회에는 타자가 조금 순해짐
  duel() {
    const A = this.arm('home'), T = this.bat('away', this.batter); return { arm: { form: A.form, kmh: A.kmh - 7 * A.tired, loose: 1 + 0.9 * A.tired }, weak: T.weak, might: T.pow * 2.2 + [3.5, 2.6, 1.5][this.level], keen: [0.1, 0.22, 0.22][this.smart ?? this.level], skill: clamp([0.2, 0.5, 0.8][this.level] + 0.1 * T.eye + 0.2 * A.tired - 0.07 * this.heat, 0, 1), read: (t) => this.read(t), threw: (t) => { this.mix.push(t); if (this.mix.length > 20) this.mix.shift(); } };
  }
  // 한 구종만 자꾸 던지면 타자들이 그 공을 기다림(0~1)
  read(t) { const L = this.mix; return L.length < 8 ? 0 : clamp((L.filter((x) => x === t).length / L.length - 0.35) / 0.4, 0, 1); }
  runner1() {
    const r = this.r, i = this.on[0], L = this.arm('home').left; if (i === null || this.on[1] !== null) return { eye: false, steal: null, jump: undefined, bat: undefined, o: this.gear() }; const sp = this.bat('away', i).spd, go = sp > -0.5 && r() < [0.12, 0.18, 0.24][this.level] * (1 + 0.6 * sp) * (this.wary ? 0.45 : 1) * (L ? 0.6 : 1);
    return { eye: true, steal: go ? [1] : null, jump: 0.2 + r() * 0.22, bat: go ? 'take' : undefined, o: this.gear({ lead: { 1: go ? 3.7 : this.wary ? 2.8 : 3.2 }, speed: { R1: 7.65 + 0.45 * sp + r() * 0.45 }, dance: { R1: go ? { a: 1.1, far: 1.6, near: 1.1 } : { a: 0.4, far: 1.0, near: 1.5 } } }) };
  }
  armFlow(P, g) {
    if (P.pick || P.log.some((e) => e.k === 'steal')) this.wary++; if (over(P)) return null; const thief = P.log.some((e) => e.k === 'steal'), q = this.on_(P, keepPitching(P, g)), n = thief ? q : this.word(P, q, false); if (!n) return null; const t = P.p?.type, tip = !P.pick && this.read(t) > 0.45 && !this.told.includes('mix') ? (this.told.push('mix'), `타자들이 ${jo(pitchName(t), '을/를')} 기다려요. 다른 공을 섞어요`) : null; return { ...n, ...(tip ? { say: [n.say[0], tip], pause: 2.2 } : {}), ...this.duel(), ...this.runner1() };
  }

  // ── 기록 ──
  settle(P) {
    if (this.set?.P === P) return this.set.x; const side = this.off, foe = this.def, i = this.batter, spot = this.at[side] % 9, A = this.staff[foe].at(-1), n = P.outs - P.state.outs, on = [...this.on], many = this.hand ? 4 : 1, x = super.settle(P), box = this.box[side], who = (j) => box.find((b) => b.i === j);
    if (!P.pick) A.n += many; A.o += n; for (const j of x.home) { who(j).r++; const p = this.staff[foe].find((q) => q.i === (this.duty[j] ?? A.i)) || A; p.r++; } this.heat += x.runs; for (const e of P.log) if (e.k === 'steal' && !P.batted) { const r = P.runner(e.who), b = r && !r.out && r.touched > r.k && !P.awarded && who(on[r.k - 1]); if (b) b.sb++; }
    if (x.over) { const L = lineOf(P, x.hit), b = box[spot]; b.pa++; b.log.push(L.t); for (const k of ['ab', 'h', 'b2', 'b3', 'hr', 'bb', 'so', 'rbi']) b[k] += L[k] || 0; for (const [k, v] of [['k', 'so'], ['bb', 'bb'], ['h', 'h'], ['hr', 'hr']]) A[k] += L[v] || 0; x.line = L; for (const j of this.on) if (j === i) this.duty[j] = A.i; }
    if (x.flip) { this.duty = {}; this.hand = false; } this.onSave?.(this); return x;
  }
  // 비기면 정해진 회까지 연장전
  finish(k) { if (k === 'tie' && this.N < this.max) { this.N++; this.runs.away[this.N - 1] ||= 0; return; } super.finish(k); }

  // ── 내 플레이가 끝남 ──
  after(P, g) {
    const bat = !!g.sit.user.bat, end = over(P), x = this.settle(P), n = P.outs - P.state.outs, safe = !!x.line?.h, run = P.log.filter((e) => e.k === 'steal').map((e) => P.runner(e.who))[0]; this.kept = null; let J;
    if (!end) J = this.cut(P, x, bat, run);
    else if (bat) { const Q = judgeBat(P, { ...g, sit: {}, at: 0 }), far = P.dead === 'home_run' && P.hitTr?.past?.carry; J = { title: Q.title, sub: run && !P.batted ? (run.out ? '뛰던 주자까지 잡혔어요' : run.touched > run.k ? `그 사이에 주자는 ${BASE_KO[run.touched]}로 갔어요` : '') : far ? `${Math.round(far)}m를 날아갔어요. 타구 시속 ${Math.round(P.h.speed * 3.6)}km` : safe ? `타구 시속 ${Math.round(P.h.speed * 3.6)}km` : '', why: Q.stars < 3 ? Q.why : '', good: Q.stars >= 2, v: P.dead === 'home_run' ? 5 + x.runs * 0.2 : safe ? 2.4 + 0.4 * P.runner('B').touched + 0.5 * x.runs : 0 }; }
    else { const E = batterEnd(P) || { t: '계속', s: '' }; J = { title: E.t, sub: E.s, good: !!E.good, v: P.kind === 'strike' ? 2.2 + 0.1 * this.st.inning : n >= 2 ? 3 : n ? 1.4 : 0 }; }
    if (J.why) { const k = J.title; if (this.told.includes(k)) J.why = ''; else { this.told.push(k); this.learn.push({ title: J.title, why: J.why }); } } if (J.v > (this.best?.v || 0)) this.best = { v: J.v, title: J.title, P, order: g.sit.order, cast: g.sit.cast };
    const loud = safe || !P.batted && end && P.kind === 'strike' || P.dead === 'home_run' || x.runs || !bat && (n >= 2 || x.flip); return { ...J, calm: !loud, vt: J.why ? 4.2 : x.runs || P.dead === 'home_run' ? 2.0 : loud ? 1.6 : 1.3, runs: x.runs, state: this.st, state0: P.state, over: this.done };
  }
  // 타석이 끝나기 전에 주자 때문에 공격이나 경기가 끝남: 도루 실패, 견제, 뒤로 빠진 공
  cut(P, x, bat, run) {
    if (this.done && x.runs) return { title: '끝내기!', sub: '공이 뒤로 빠진 사이에 3루 주자가 홈에 들어왔어요', good: bat, v: 3 }; if (!bat) return { title: P.pick ? '견제로 이닝 끝!' : run ? '도루를 막고 이닝 끝!' : '주자를 잡고 이닝 끝!', sub: P.pick ? '주자가 돌아오기 전에 1루수가 태그했어요' : '포수가 던진 공이 주자보다 먼저 왔어요', good: true, v: 2 };
    return { title: run ? '도루 실패. 공격이 끝났어요' : '주자가 아웃됐어요. 공격이 끝났어요', sub: '이 타자는 다음 공격에서 다시 처음부터 쳐요', good: false };
  }
  // 타자 이름표에 적을 것
  plate(s) {
    const t = this.off, i = this.batter, b = this.bat(t, i), A = this.arm(this.def); return { t, i, no: this.no, b, me: t === 'home' && i === this.idx, log: this.box[t][this.no - 1].log, weak: t === 'away' ? KIND_KO[b.weak] : null, arm: A, arms: A.arms?.slice(0, this.level ? 4 : 3) || null, mine: this.mine, canRun: s?.canRun };
  }
  // 이번에 칠 타자 n명
  up(n) { const t = this.off; return Array.from({ length: n }, (_, k) => { const no = (this.at[t] + k) % 9, i = this.ord[t][no]; return { t, i, no: no + 1, b: this.bat(t, i) }; }); }
  sum() { const m = { pa: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, bb: 0, so: 0, rbi: 0, r: 0, sb: 0 }, p = { n: 0, o: 0, k: 0, bb: 0, h: 0, hr: 0, r: 0 }; for (const b of this.box.home) for (const k in m) m[k] += b[k]; for (const a of this.staff.home) for (const k in p) p[k] += a[k]; return { bat: m, arm: p }; }
  // 오늘의 선수: 우리 팀에서 가장 잘한 한 명
  hero() {
    const L = [...this.box.home.map((b) => ({ v: b.h + b.b2 * 0.5 + b.b3 + b.hr * 2.2 + b.rbi * 0.8 + b.bb * 0.5 + b.r * 0.4 + b.sb * 0.5 - b.so * 0.1, i: b.i, text: [`${b.ab}타수 ${b.h}안타`, b.hr && `홈런 ${b.hr}개`, b.rbi && `타점 ${b.rbi}점`, b.sb && `도루 ${b.sb}개`] })), ...this.staff.home.map((p) => ({ v: p.o * 0.27 + p.k * 0.25 - p.r * 0.7 - p.bb * 0.15, i: p.i, text: [`${outsKo(p.o)} ${p.r}실점`, p.k && `삼진 ${p.k}개`] }))].sort((a, b) => b.v - a.v)[0]; return { ...L, name: nameOf('home', L.i), text: L.text.filter(Boolean).join(', ') };
  }
  result() {
    const S = this.sum(), { away, home } = this.st.score, win = home > away; this.my = { ...this.my, ...S.bat, run: S.bat.r, outs: S.arm.o, k: S.arm.k }; const r = super.result(); r.solo = true; r.stars = win ? (away <= 2 || home - away >= 3 ? 3 : 2) : home === away ? 2 : 1; r.box = this.box; r.staff = this.staff; r.sum = S; r.hero = this.hero(); r.innings = this.first; r.last = this.N; r.pos = '투수';
    if (this.res === 'tie') r.why = this.first === 9 ? '11회까지 승부가 나지 않아서 <b>비긴 것으로</b> 마쳤어요. KBO 정규시즌도 연장전은 11회까지예요.' : `${this.max}회까지 승부가 나지 않아서 <b>비긴 것으로</b> 마쳤어요.`; else if (this.N > this.first && this.res !== 'walkoff' && !this.noLast) r.why = `${this.first}회까지 비겨서 <b>연장전</b>을 했어요. 연장전에서는 한 회가 끝났을 때 앞선 팀이 이겨요.`; return r;
  }

  // ── 저장하고 이어서 하기 ──
  save() { const o = { v: 1 }; for (const k of KEEP) o[k] = this[k]; return JSON.parse(JSON.stringify(o)); }
  static load(d) {
    try { if (d?.v !== 1 || !LENGTHS.includes(d.first) || d.ord.home.length !== 9 || !d.st.score) return null; const M = new SoloMatch({ innings: d.first, foe: d.teams?.away[0], turn: d.teams?.away[1], me: d.idx + 1, seed: d.seed, level: d.level, left: d.left }); for (const k of KEEP) if (d[k] !== undefined) M[k] = JSON.parse(JSON.stringify(d[k])); M.r = rng(d.seed + d.n * 7919 + 13); M.r(); M.turn = d.turn || { half: d.st.half, inning: d.st.inning, back: true }; M.arm('home'); M.arm('away'); return M; } catch { return null; }
  }
}
export const KEEP = ['teams', 'seed', 'n', 'level', 'left', 'idx', 'first', 'N', 'max', 'kit', 'st', 'ord', 'at', 'on', 'runs', 'hits', 'my', 'turn', 'staff', 'box', 'duty', 'mix', 'told', 'heat', 'hot', 'hand', 'wary', 'asked', 'new'];
// 아웃의 수를 던진 이닝으로: 19 → '6⅓이닝'
export const outsKo = (o) => `${Math.floor(o / 3) || (o % 3 ? '' : 0)}${['', '⅓', '⅔'][o % 3]}이닝`;
