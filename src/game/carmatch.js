// 커리어 모드의 한 경기: 아홉 이닝 가운데 내 타석, 내가 주자일 때, 내게 오는 공만 직접 하고 나머지는 한꺼번에 셈해서 짧은 중계로 보여 준다.
// 투수라면 맡은 이닝을 던진다. 선수의 능력(career.js의 powers)이 방망이, 발, 어깨, 공에 그대로 옮겨진다.
import { rng, stir } from '../sim/base.js';
import { before } from './chances.js';
import { faceOff, has, jobKo, orderOf, powers } from './career.js';
import { gradeOf, headline, honors, mark, titleOf } from './honor.js';
import { CLUBS } from './league.js';
import { avgOf, eraOf, fipOf, lineOf as blank, obpOf, opsOf, plus, slgOf, warOf, whipOf, wrcOf } from './stats.js';
import { landOf } from './world.js';
import { Match, POS } from './match.js';
import { nameOf } from './roster.js';
import { PEN, PLAN } from './squad.js';
import { KEEP, SoloMatch } from './solo.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), pick = (L, r) => L[Math.floor(r() * L.length)];
const FIELD = { 2: 0.09, 3: 0.11, 4: 0.14, 5: 0.12, 6: 0.15, 7: 0.10, 8: 0.12, 9: 0.10 };        // 상대 타자 한 명마다 내게 공이 올 확률(한 경기에 네댓 번)
const line = (i) => ({ i, n: 0, o: 0, k: 0, bb: 0, h: 0, hr: 0, r: 0 });

export class CareerMatch extends SoloMatch {
  constructor(C, o = {}) {
    super({ innings: 9, me: C.pos, left: C.left, level: 1, seed: stir(C.seed + C.year * 1009 + C.stop * 97 + (C.post ? 7 + C.post.r : 0)), club: C.club, foe: C.foe || undefined, turn: faceOff(C).turn, homeTurn: C.pos === 1 ? 0 : faceOff(C).turn, ...o }); this.guest = faceOff(C).guest; this.career = true; this.C = C; this.pos = C.pos; this.idx = C.pos - 1; this.P = powers(C); this.max = C.post ? 30 : C.land ? landOf(C).max : 11; this.hard = landOf(C).hard[C.lvl]; if (this.hard) this.smart = this.hard > 0.5 ? 2 : Math.max(1, this.level); this.log = []; this.from = null; this.late = 0; this.feat = {}; this.told_ = [];
    const A = C.A, u = (k) => clamp(((A[k] ?? 50) - 60) / 32, -1.2, 1.2); this.own = C.pos === 1 ? null : { pow: u('pow'), eye: u('con'), spd: u('spd'), weak: 'drop', left: C.left }; this.role = C.pos === 1 ? C.role || 'mid' : null;
    const L = this.squad('home').order.filter((i) => i !== this.idx); if (C.pos > 1) L.splice(orderOf(C) - 1, 0, this.idx); this.ord.home = L; this.box.home = L.map((i) => ({ i, pa: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, bb: 0, so: 0, rbi: 0, r: 0, sb: 0, log: [] }));
    if (this.role && this.role !== 'start') { this.staff.home = [line(11)]; this.lead_in(); }
  }
  get name() { return POS[this.pos]; }
  bat(t, i) { return t === 'home' && i === this.idx && this.own ? this.own : t === 'away' && this.guest?.bat && i === this.guest.i ? this.guest.bat : super.bat(t, i); }
  arm(t) { const A = super.arm(t); if (t === 'away' && this.guest?.arm && A.i === this.guest.i) Object.assign(A, this.guest.arm); if (t === 'away') return { ...A, kmh: A.kmh + (this.P.kmh && !this.role ? this.P.kmh : 0) }; if (A.i || !this.role) return A; const lim = this.role === 'start' ? 88 * this.P.sta : 34 * this.P.sta; return { ...A, form: 'Pitch_A', left: this.C.left || undefined, kmh: this.P.kmh, lim, tired: clamp((A.line.n - 0.7 * lim) / (0.5 * lim), 0, 1), fuel: clamp(1 - A.line.n / (1.2 * lim), 0, 1) }; }
  thief() { return null; }                                                             // 다른 주자의 도루는 감독이 정함
  gear(o = {}) { const me = this.on.indexOf(this.idx), sp = {}; if (this.own && this.off === 'home') { if (me >= 0) sp['R' + (me + 1)] = this.P.run + 0.35; if (this.batter === this.idx) sp.B = this.P.run; } return super.gear({ ...(this.own && this.off === 'away' ? { gear: { [this.pos]: { v: this.P.v, arm: this.P.arm } } } : {}), ...o, speed: { ...sp, ...o.speed } }); }

  // ── 다음에 내가 할 일을 찾을 때까지 남의 타석을 빠르게 넘김 ──
  *stepG() {
    if (this.done) { if (!this.shown) { this.shown = true; if (this.log.length) return this.recap(null); } return { over: true }; }
    if (this.hand) this.hold = null;
    if (this.hold) { const k = this.hold; this.hold = null; const s = yield* this.make(k); if (s) return { sit: s }; this.quick(); }
    for (let i = 0; i < 400 && !this.done; i++) { if (this.turn) this.begin(); const k = this.hand ? null : this.want(); if (k) { if (this.role && this.hot_ && !this.log.length) return { sit: yield* this.make(k) }; this.hold = k; return this.recap(k); } this.quick(); yield; }
    this.shown = true; return this.recap(null);
  }
  // 새 공격이 시작됨: 투수를 바꿀 때인지 봄
  begin() {
    const st = this.st, t = st.half === 'top' ? 'home' : 'away'; this.turn = null; this.hand = false; this.heat = 0; this.wary = 0; this.log = []; this.hot_ = false; this.ghost();
    if (t === 'away') { const w = PLAN[9][Math.min(st.inning, 9) - 1]; if (w) this.swap('away', w); return; }
    const S = this.staff.home, me = S.find((p) => p.i === 0), on = S.at(-1); if (!this.role) { if (st.inning > 6 && this.spare('home').length) this.swap('home', this.spare('home')[0]); return; }
    if (this.role === 'start') { if (on === me && (st.inning > 7 || this.arm('home').tired > 0.55 || me.r > 5)) this.swap('home', PEN[2]); else if (on !== me && st.inning > 8 && this.spare('home').length) this.swap('home', this.spare('home')[0]); }
    else if (!me && st.inning >= this.enter) { S.push(line(0)); const s = st.score; this.from = s.home - s.away; } else if (me && on === me) this.swap('home', this.spare('home').at(-1));
  }
  // 메이저리그 정규시즌의 연장전: 앞 이닝의 마지막 타자가 2루 주자로 나가서 시작함
  ghost() { const st = this.st; if (this.C.land !== 'mlb' || this.C.post || st.inning < 10 || st.outs || this.on.some((x) => x !== null)) return; const t = this.off, i = this.box[t][(this.at[t] + 8) % 9].i; this.on = [null, i, null]; this.st = { ...st, bases: [false, true, false] }; this.log.push({ name: nameOf(t, i), t: '2루에서 시작', runs: 0, by: t, me: t === 'home' && i === this.idx, k: 'on' }); }
  // 중간 투수와 마무리는 나갈 만한 경기가 될 때까지 앞 이닝을 다시 셈함(마무리는 한 점에서 세 점 앞선 9회)
  lead_in() {
    const close = this.role === 'close', keep = JSON.stringify([this.st, this.at, this.on, this.runs, this.hits, this.box, this.staff, this.turn]); this.enter = close ? 9 : 7 + Math.floor(this.r() * 2);
    for (let t = 0; t < 400; t++) { [this.st, this.at, this.on, this.runs, this.hits, this.box, this.staff, this.turn] = JSON.parse(keep); this.duty = {}; this.done = false; for (let i = 0; i < 300 && !this.done && !(this.turn && this.st.inning === this.enter); i++) { if (this.turn) this.begin(); this.quick(); } const d = this.st.score.home - this.st.score.away; if (!this.done && (close ? d > 0 && d < 4 : Math.abs(d) < 4)) break; } this.log = [];
  }
  want() {
    const r = this.r, fresh = this.tried !== this.ab; if (this.mine) { if (this.role) return null; if (this.batter === this.idx) return 'bat'; const on = this.myBase; if (!on || !fresh || this.C.only) return null; this.tried = this.ab; const u = r(); return this.canSteal(on) && u < clamp(0.12 + (this.C.A.spd - 45) * 0.008, 0.08, 0.45) ? 'steal' : u > 0.66 ? 'run' : null; }
    if (this.role) { const me = this.staff.home.at(-1).i === 0; if (!me) return null; if (this.role !== 'start') return 'pitch'; const n = this.st.inning; return n === 1 || n === 6 || this.on[1] !== null || this.on[2] !== null || this.hot_ ? 'pitch' : null; }
    if (this.C.only || !fresh) return null; this.tried = this.ab; return r() < FIELD[this.pos] ? 'field' : null;
  }
  *make(k) {
    if (k === 'bat') return this.batting(); if (k === 'pitch') { this.hot_ = this.role !== 'start' || this.st.inning === 1 || this.st.inning === 6 || this.on[1] !== null || this.on[2] !== null; return this.pitching(); } if (k === 'steal') { const s = this.stealing(this.myBase); s.o.speed['R' + this.myBase] = 8.35 + (this.C.A.spd - 50) * 0.018 + (has(this.C, 'base') ? 0.3 : 0); return s; } if (k === 'run') return yield* this.running(this.myBase);
    return (this.r() < 0.5 && (yield* before(this))) || (yield* this.fielding());
  }
  recap(k) { const L = this.log; this.log = []; return { half: true, recap: true, kind: k, L, state: this.st, runs: this.runs, mine: this.mine }; }

  // ── 내 타석과 내 투구 ──
  hit_(st, first) { const P = this.P, C = this.C, rs = this.on[1] !== null || this.on[2] !== null; return { wide: P.wide * (has(C, 'risp') && rs ? 1.08 : 1) * (has(C, 'two') && st.strikes === 2 ? 1.1 : 1), power: P.power + (has(C, 'first') && first ? 2 : 0) + (has(C, 'late') && this.st.inning > 6 ? 1.4 : 0) + (has(C, 'slug') ? 1.1 : 0), lift: has(C, 'slug') ? 3 : 0, see: P.see }; }
  // 승부처: 7회부터, 두 점 안쪽의 경기에서 주자가 2루나 3루에 있을 때
  get clutch() { const st = this.st, d = st.score.home - st.score.away; return this.mine && st.inning > 6 && d > -4 && d < 2 && (this.on[1] !== null || this.on[2] !== null); }
  // 스위치히터는 투수가 던지는 손의 반대쪽 타석에 섬
  side() { if (!this.C.sw || !this.own) return; this.left = !this.arm('away').left; this.own.left = this.left; }
  batting() { this.side(); const s = super.batting(), hot = (this.hot_ab = this.clutch); return Object.assign(s, this.hit_(s.state, true), { luck: this.level < 2 && !this.hard ? 1.6 : 1, tag: hot ? '승부처' : '내 타석', intro: { no: this.no, name: nameOf('home', this.idx), title: titleOf(this.C), clutch: hot, say: this.intro_(hot) } }); }
  intro_(hot) { const b = this.box.home.find((q) => q.i === this.idx), S = this.live().S, st = this.st, d = st.score.away - st.score.home, on = this.on.filter((x) => x !== null).length; if (hot) return d === 0 ? '안타 하나면 앞서 나가요' : d > 0 ? (on >= d ? '안타 하나로 따라잡을 수 있어요' : `${d}점 뒤져 있어요. 불씨를 살려요`) : '한 점 더 달아날 기회예요'; if (this.on.every((x) => x !== null)) return '만루예요'; if (this.C.streak >= 5 && !b.h && this.C.lvl) return `${this.C.streak}경기 연속 안타 중이에요`; if (b.h === 3) return '오늘 벌써 3안타예요'; if (b.hr) return '오늘 홈런을 친 타자예요'; return S.ab ? `시즌 타율 ${avgOf(S).toFixed(3).replace(/^0/, '')}, 홈런 ${S.hr}개` : '시즌 첫 타석이에요'; }
  batFlow(P, g) { const n = super.batFlow(P, g); return n && { ...n, ...this.hit_(n.state, false), tag: this.hot_ab ? '승부처' : '내 타석' }; }
  duel() {
    const D = super.duel(), P = this.P, C = this.C, rs = this.on[1] !== null || this.on[2] !== null, A = this.arm('home'); return { ...D, might: D.might + (P.might || 0), arm: { form: A.form, kmh: P.kmh - 7 * A.tired, loose: (P.loose + 0.8 * A.tired) * (rs ? 1 - P.hrt * 0.5 : 1) * (rs && has(C, 'calm') ? 0.82 : 1) }, skill: clamp(D.skill + P.skill + P.foe - (has(C, 'out') && this.st.strikes === 2 ? 0.14 : 0), 0, 1) };
  }

  // ── 남의 타석: 확률로 끝내고 기록만 남김 ──
  quick() {
    const r = this.r, side = this.off, i = this.batter, T = this.bat(side, i), st = this.st, on = [...this.on], home = side === 'home', edge = (home ? 1 : -1) * 0.004, mind = !home && this.role && this.staff.home.at(-1).i === 0 ? (this.C.A.brk + this.C.A.vel - 110) * 0.0016 : 0, k0 = 0.19 - 0.02 * T.eye + mind, L = { t: '', ab: 1, h: 0, b2: 0, b3: 0, hr: 0, bb: 0, so: 0, rbi: 0 }, in_ = []; let outs = st.outs, u = r();
    const score = (x) => { in_.push(x); }, adv = (n) => { for (let b = 2; b >= 0; b--) { const x = on[b]; if (x === null) continue; on[b] = null; let to = b + n; if (n === 1 && b === 1 && r() < 0.6) to++; else if (n === 1 && b === 0 && on[2] === null && r() < 0.27) to++; else if (n === 2 && b === 0 && r() < 0.42) to++; if (to < 3 && on[to] !== null) to = b + n; if (to >= 3) score(x); else on[to] = x; } };
    if ((u -= k0) < 0) { L.t = '삼진'; L.so = 1; outs++; } else if ((u -= 0.088 + 0.012 * T.eye) < 0) { L.t = '볼넷'; L.bb = 1; L.ab = 0; if (on[0] !== null) { if (on[1] !== null) { if (on[2] !== null) score(on[2]); on[2] = on[1]; } on[1] = on[0]; } on[0] = i; }
    else if ((u -= Math.max(0.004, 0.021 + 0.013 * T.pow + edge * 0.5)) < 0) { L.t = '홈런'; L.h = L.hr = 1; adv(4); score(i); } else if ((u -= 0.004) < 0) { L.t = '3루타'; L.h = L.b3 = 1; adv(3); on[2] = i; } else if ((u -= 0.044 + 0.006 * T.pow + edge) < 0) { L.t = '2루타'; L.h = L.b2 = 1; adv(2); on[1] = i; } else if ((u -= 0.158 + 0.012 * T.eye + edge * 2) < 0) { L.t = '안타'; L.h = 1; adv(1); on[0] = i; }
    else if ((u -= 0.012) < 0) { L.t = '실책 출루'; adv(1); on[0] = i; } else if (r() < 0.47) { // 땅볼
      if (on[0] !== null && outs < 2 && r() < 0.42) { L.t = '병살'; outs += 2; on[0] = null; if (outs < 3) { if (on[2] !== null) { score(on[2]); on[2] = null; } if (on[1] !== null) { on[2] = on[1]; on[1] = null; } } }
      else { L.t = '땅볼'; outs++; if (outs < 3) { if (on[0] !== null && r() < 0.45) { on[0] = i; } else { if (on[2] !== null && r() < 0.5) { score(on[2]); on[2] = null; } if (on[1] !== null && on[2] === null) { on[2] = on[1]; on[1] = null; } if (on[0] !== null && on[1] === null) { on[1] = on[0]; on[0] = null; } } } }
    } else { L.t = '뜬공'; outs++; if (outs < 3 && on[2] !== null && r() < 0.5) { L.t = '희생플라이'; L.ab = 0; score(on[2]); on[2] = null; } }
    const runs = in_.length, box = this.box[side], b = box[this.at[side] % 9], A = this.staff[this.def].at(-1); L.rbi = ['실책 출루', '병살'].includes(L.t) ? 0 : runs; b.pa++; b.log.push(L.t); for (const k of ['ab', 'h', 'b2', 'b3', 'hr', 'bb', 'so', 'rbi']) b[k] += L[k]; A.n += L.so ? 5 : L.bb ? 6 : 3; A.o += outs - st.outs; for (const [k, v] of [['k', 'so'], ['bb', 'bb'], ['h', 'h'], ['hr', 'hr']]) A[k] += L[v];
    for (const j of in_) { const x = box.find((q) => q.i === j); if (x) x.r++; (this.staff[this.def].find((q) => q.i === (this.duty[j] ?? A.i)) || A).r++; } if (L.h) this.hits[side]++; if (on.includes(i)) this.duty[i] = A.i; this.heat += runs; if (i === this.idx && home && L.h && st.inning > 6) this.late++;
    this.log.push({ name: nameOf(side, i), t: L.t, runs, by: side, me: home && in_.includes(this.idx), k: runs ? 'run' : L.h || L.bb ? 'on' : 'out' }); const R = this.runs[side]; R[st.inning - 1] = (R[st.inning - 1] || 0) + runs; this.at[side]++;
    const flip = outs >= 3, score_ = { ...st.score, [side]: st.score[side] + runs }; this.on = flip ? [null, null, null] : on; this.st = { ...st, score: score_, balls: 0, strikes: 0, outs: flip ? 0 : outs, bases: this.on.map((x) => x !== null), ...(flip ? { half: st.half === 'top' ? 'bottom' : 'top', inning: st.inning + (st.half === 'top' ? 0 : 1) } : {}) }; if (flip) { this.duty = {}; this.hand = false; } this.close(flip); this.onSave?.(this);
  }

  // ── 내 플레이가 끝남 ──
  settle(P) { if (this.set?.P === P) return this.set.x; const bat = this.mine && this.batter === this.idx, n = this.st.inning, rs = this.role && !this.mine && (this.on[1] !== null || this.on[2] !== null), me = this.role && !this.mine && this.staff.home.at(-1).i === 0, k0 = me ? this.staff.home.at(-1).k : 0, x = super.settle(P), F = this.feat;
    if (bat && x.line?.h && n > 6) this.late++; if (bat && x.over) { if (x.line.h && this.hot_ab) F.clu = (F.clu || 0) + 1; if (x.line.hr && x.runs === 4) F.slam = (F.slam || 0) + 1; if (this.res === 'walkoff' && x.line.rbi) F.walk = 1; if (x.line.hr) F.far = Math.max(F.far || 0, Math.round(P.hitTr?.past?.carry || 0)); }
    if (me) { const k = this.staff.home.at(-1).k - k0; if (k && rs) F.fire = (F.fire || 0) + 1; F.ks = (F.ks || 0) + k; if (x.flip) { if (F.ks >= 3) F.kkk = (F.kkk || 0) + 1; F.ks = 0; } } return x; }
  // ── 오늘까지 더한 내 기록 ──
  live() {
    const C = this.C, m = this.mine_(), arm = !!this.role, day = { ...blank(arm), ...Object.fromEntries(Object.keys(blank(arm)).map((k) => [k, m[k] || 0])), g: 1 }, base = C.post ? blank(arm) : C.S[C.lvl], S = plus(base, day), lvl = C.lvl; return { arm, day, S, base, T: C.lvl && !C.post ? plus(plus(this.past(arm), C.S[1]), day) : plus(this.past(arm), C.S[1]), lvl, war: this.war_(S) };
  }
  past(arm) { const C = this.C; return C.land ? C.Z?.[C.land] || blank(arm) : C.T[1]; }                    // 지금 리그에서 쌓아 온 기록
  war_(S) { const C = this.C; return warOf(S, { pos: C.pos, glv: C.A.glv, lvl: C.lvl, start: C.role === 'start' }); }
  // 화면에 적을 네 숫자. 지금 플레이로 바뀐 것은 앞 숫자도 함께
  nums(L = this.live()) { const f = (S, war) => (L.arm ? [['평균자책점', eraOf(S).toFixed(2)], ['WHIP', whipOf(S).toFixed(2)], ['FIP', fipOf(S).toFixed(2)], ['WAR', war.toFixed(1)]] : [['타율', S.ab ? avgOf(S).toFixed(3).replace(/^0/, '') : '-'], ['OPS', S.pa ? opsOf(S).toFixed(3).replace(/^0/, '') : '-'], ['wRC+', S.pa ? wrcOf(S, L.lvl) : '-'], ['WAR', war.toFixed(1)]]); return f(L.S, L.war).map(([t, v]) => [t, String(v).replace(/^-0\.0$/, '0.0')]); }
  sheet() { const L = this.live(); return { ...L, obp: obpOf(L.S), slg: slgOf(L.S) }; }
  // 이번 플레이로 새로 이룬 업적(경기 도중에 알 수 있는 것만)
  fresh() { const C = this.C, L = this.live(), V = { ...C, S: C.lvl && !C.post ? [C.S[0], L.S] : C.S, F: mark({ ...C.F }, this.mine_(), L.arm, this.feat), X: { ...C.X } }, N = honors(V, (a) => a.live || ['f1', 'fh', 'fk'].includes(a.id)).filter((a) => !this.told_.includes(a.id)); for (const a of N) this.told_.push(a.id); return N; }
  after(P, g) {
    const u = g.sit.user, was = this.was || this.nums(), hot = this.hot_ab, J = u.bat || u.pitch ? super.after(P, g) : Match.prototype.after.call(this, P, g), now = this.nums(); this.was = now; const D = now.map(([t, v], i) => [t, v, was[i]?.[1]]).filter(([, v, w]) => v !== w); J.nums = now; if (D.length && (u.bat || u.pitch)) J.stat = D.slice(0, 3); J.ach = this.fresh(); if (hot && u.bat && J.good && this.set?.x.line?.h) J.clutch = true; if (J.ach.length) J.vt = Math.max(J.vt || 1.9, 3.2); return J;
  }
  plate(s) { const p = super.plate(s); p.job = jobKo(this.C); p.title = titleOf(this.C); p.nums = this.nums(); p.live = this.C.post ? '가을야구' : '시즌'; if (!p.me && !this.role) p.mineName = nameOf('home', this.idx); return p; }
  // 오늘 내 기록
  mine_() {
    if (this.role) { const p = this.staff.home.find((q) => q.i === 0) || line(0), win = this.res === 'win' || this.res === 'walkoff', lose = this.res === 'lose', d = this.from; return { o: p.o, h: p.h, hr: p.hr, bb: p.bb, k: p.k, r: p.r, w: +(win && (this.role === 'start' ? p.o >= 15 && p.r <= 4 : d <= 0)), l: +(lose && (this.role === 'start' ? p.r >= 3 : d >= 0 && p.r > 0)), sv: +(win && this.role === 'close' && d > 0 && d < 4) }; }
    const b = this.box.home.find((q) => q.i === this.idx); return { pa: b.pa, ab: b.ab, h: b.h, b2: b.b2, b3: b.b3, hr: b.hr, rbi: b.rbi, r: b.r, bb: b.bb, so: b.so, sb: b.sb, outs: this.my.outs, late: this.late };
  }
  result() { const me = this.mine_(), r = super.result(); r.career = true; r.me = me; r.nums = this.nums(this.live()); r.was = this.nums({ ...this.live(), S: this.live().base, war: this.war_(this.live().base) }); r.grade = gradeOf(me, !!this.role, this.res === 'win' || this.res === 'walkoff'); r.head = headline(this.C, me, this.feat, this.res === 'win' || this.res === 'walkoff', CLUBS[this.C.foe].short); r.x = { ...this.feat, start: this.role === 'start' }; r.win = this.res === 'tie' ? null : this.res === 'win' || this.res === 'walkoff'; r.arm = !!this.role; r.stars = r.win ? 3 : r.win === null ? 2 : 1; if (this.res === 'tie') r.why = this.C.land ? '12회까지 승부가 나지 않아서 <b>비긴 것으로</b> 마쳤어요. 일본 프로야구 정규시즌은 연장전을 12회까지만 해요.' : '11회까지 승부가 나지 않아서 <b>비긴 것으로</b> 마쳤어요. KBO 정규시즌은 연장전을 11회까지만 해요.'; return r; }

  save() { const o = { v: 1 }; for (const k of [...KEEP, ...MORE]) o[k] = this[k]; return JSON.parse(JSON.stringify(o)); }
  static load(d, C) { try { if (d?.v !== 1 || !d.ord || d.idx !== C.pos - 1) return null; const M = new CareerMatch(C, { seed: d.seed, level: d.level }); for (const k of [...KEEP, ...MORE]) if (d[k] !== undefined) M[k] = JSON.parse(JSON.stringify(d[k])); M.r = rng(d.seed + d.n * 7919 + d.at.home * 131 + d.at.away * 17 + 13); M.r(); M.hold = null; return M.done ? null : M; } catch { return null; } }
}
const MORE = ['feat', 'told_', 'enter', 'from', 'late', 'log', 'tried', 'due', 'done'];
