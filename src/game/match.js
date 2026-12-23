// 내 경기: 한 선수가 되어 3이닝을 뛴다. 내게 오는 공, 내 타석, 내 주루만 직접 하고 나머지는 중계 화면으로 빠르게 지나간다.
// step()이 다음에 일어날 일을 하나씩 돌려주고, 내가 한 플레이가 끝나면 after()가 기록에 옮겨 적는다. 그림 없이도 돌아간다.
import * as R from '../rules.js';
import { rng, stir, BASE_KO, backspin } from '../sim/base.js';
import { newPlay, HIT_AT, all, dealHitG, dealWithG, ghostG, runG } from './deal.js';
import { before, catching, bunting } from './chances.js';
import { judgeField } from './judge.js';
import { judgeBat, keepBatting, nextPitch } from './sits/batter.js';
import { keepPitching, batterEnd } from './sits/pitcher.js';
import { outWhy, errorOf, jo } from './why.js';
import { nameOf } from './roster.js';

export const INNINGS = 3;
export const POS = { 1: '투수', 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수', 6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수' };
// 타순: 선수 번호(수비 자리 − 1). 나는 1번 타자라서 3이닝 동안 두 번쯤 타석에 선다
const ORDER = [7, 3, 5, 2, 6, 4, 8, 1, 0];
export const orderFor = (pos) => [pos - 1, ...ORDER.filter((i) => i !== pos - 1)];
const LEFTY = [2, 4, 7], gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()), pick = (L, r) => L[Math.floor(r() * L.length)], clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// 규칙 엔진은 9회부터 승부가 나면 회를 넘기지 않고 '경기 끝'으로 표시함. 경기를 끝낼지는 여기서 정하므로(짧은 경기, 연장전) 세 번째 아웃이면 늘 다음 공격으로 넘김
const roll = (s) => (s.over && s.outs >= 3 ? { ...s, outs: 0, balls: 0, strikes: 0, bases: [false, false, false], half: s.half === 'top' ? 'bottom' : 'top', inning: s.inning + (s.half === 'top' ? 0 : 1) } : s);
// 플레이가 끝났을 때 그 주자가 있는 베이스(0: 아직 타석, 4: 홈)
const spot = (P, r) => (P.dead === 'foul' ? r.k : P.dead === 'home_run' ? 4 : P.dead === 'ground_rule_double' ? Math.min(4, r.k + 2) : r.done ? 4 : Math.max(r.touched, P.awarded?.[r.id] || 0));
// 삼진·볼넷의 비율과 타구 세기(m/s). 상대는 난이도에 따라 세지고, 우리 팀은 조금 더 잘 침
export const FOE = [{ k: 0.21, bb: 0.06, v: 36.6 }, { k: 0.165, bb: 0.08, v: 38.2 }, { k: 0.14, bb: 0.09, v: 39.2 }], OURS = { k: 0.13, bb: 0.09, v: 39.2 };

// 어떤 공을 칠지: 어려움에는 흰 창이 보이지 않음
export const eyeOf = (lv) => `${lv < 2 ? '흰 창에' : '존에'} 들어오는 공만 쳐요`;

// 컴퓨터 수비수가 타구 하나에 실수할 확률(한 경기 한 팀에 0.8번쯤)
export const SLIP = 0.03;

export class Match {
  // auto: 나 없이 컴퓨터끼리 하는 경기(첫 화면의 배경)
  constructor({ pos = 6, seed = (Math.random() * 1e9) | 0, level = 1, left = false, innings = INNINGS, auto = false } = {}) {
    Object.assign(this, { pos: auto ? 0 : pos, idx: auto ? -1 : pos - 1, seed, level, left, N: innings, auto, r: rng(seed), st: R.newGame(), n: 0, due: 0.35, tried: -1, wary: 0, done: false, res: null }); this.slip = SLIP; this.r();
    this.ord = { home: auto ? [...ORDER] : orderFor(pos), away: [...ORDER] }; this.at = { home: 0, away: 0 }; this.on = [null, null, null]; this.runs = { away: [0], home: [] }; this.hits = { away: 0, home: 0 };
    this.my = { pa: 0, ab: 0, h: 0, b2: 0, hr: 0, bb: 0, so: 0, rbi: 0, run: 0, sb: 0, chance: 0, outs: 0, miss: 0, k: 0 }; this.best = null; this.learn = []; this.turn = { half: 'top', inning: 1 };
  }
  get off() { return R.battingTeam(this.st); }
  get batter() { return this.ord[this.off][this.at[this.off] % 9]; }
  get mine() { return this.off === 'home'; }                                        // 우리 팀(홈)이 공격하는 중
  get myBase() { return this.mine ? this.on.indexOf(this.idx) + 1 : 0; }
  who(i) { return nameOf(this.off, i); }
  get name() { return POS[this.pos]; }
  get ab() { return (this.mine ? 1e4 : 0) + this.at[this.off]; }                     // 지금 타석의 번호. 한 타석에 도루나 견제는 한 번만
  cast() { return { B: this.batter, R1: this.on[0], R2: this.on[1], R3: this.on[2] }; }
  // 한 판에 함께 넘길 것: 상태, 투구, 누가 누구인지
  sit(x = {}) {
    const r = this.r, b = this.batter, seed = stir(this.seed + ++this.n * 101), me = this.mine && b === this.idx;
    return { key: 'match-' + seed, seed, match: true, state: { ...this.st, bases: this.st.bases.map(Boolean) }, order: b, cast: this.cast(), lefty: me ? this.left : LEFTY.includes(b), clip: pick(['Swing_A', 'Swing_B', 'Swing_C'], r), pitch: { type: pick(['four', 'four', 'slider', 'change', 'curve'], r), to: [(r() - 0.5) * 0.3, 0.55 + r() * 0.35] }, wait: 0.6, lines: [this.runs.away.map((v) => v || 0), this.runs.home.map((v) => v || 0)], hits: [this.hits.away, this.hits.home], ...x, o: { slip: this.slip, ...x.o } };
  }

  // 다음 한 걸음: { half } 공수 교대, { play, deal, text … } 컴퓨터끼리 한 타석, { sit } 내 차례, { over }
  // 여러 번 굴려 보느라 오래 걸릴 수 있어서, 화면이 멈칫하지 않게 조금씩 나누어 셈할 수 있음(stepG)
  step() { return all(this.stepG()); }
  *stepG() {
    if (this.done) return { over: true }; const r = this.r, st = this.st; if (this.turn) { this.turn = null; return { half: true, state: st, runs: this.runs, mine: this.mine }; } if (this.pass) { this.pass = false; return yield* this.show('hit'); }
    if (this.mine && this.batter === this.idx) return { sit: this.batting() }; const on = this.myBase, T = this.mine ? OURS : FOE[this.level], fresh = this.tried !== this.ab;
    if (on && fresh && this.canSteal(on) && r() < 0.4) return { sit: this.stealing(on) }; if (!this.mine && fresh && this.pos > 1) { const s = yield* before(this); if (s) { this.tried = this.ab; this.due -= 0.5; return { sit: s }; } }
    if (this.pos === 1 && !this.mine && (this.due += 0.52) >= 1) { this.due -= 1; this.wary = 0; return { sit: this.pitching() }; } if (!on && fresh && this.on[0] !== null && this.on[1] === null && r() < 0.1) return yield* this.theft();
    const k = r(), kk = on ? 0.10 : T.k; if (k < kk) return yield* this.show('strikeout'); if (k < kk + T.bb) return yield* this.show('walk'); if (on) return { sit: yield* this.running(on) };
    if (!this.mine && this.pos > 1) { this.due += 0.5; if (this.due >= 1 || r() < 0.2) { const s = yield* this.fielding(); if (s) { this.due = Math.max(-0.25, this.due - 1); return { sit: s }; } } } return yield* this.show('hit');
  }
  canSteal(k) { return k < 3 && this.on[k] === null && this.st.outs < 2; }

  // ── 컴퓨터끼리 하는 타석: 실제로 굴려서 결과를 얻고, 중계 화면으로 보여 줄 테이프를 남김 ──
  *show(kind) {
    const r = this.r, a = this.st, b = this.batter, name = this.who(b); let P = null, s = null;
    if (kind === 'hit') for (let i = 0; i < 30 && !P; i++) {
      yield; const v = this.mine ? OURS.v : FOE[this.level].v, hit = { speed: clamp(v + gauss(r) * 6, 15, 48), angle: clamp(9.5 + gauss(r) * 16, -26, 68), spray: 45 + gauss(r) * 26 }; hit.rpm = backspin(hit.angle); s = this.sit({ hit }); const q = newPlay({ ...s, user: undefined }, { tape: false }); q.hit(hit, HIT_AT); if (!this.mine && q.primary === this.pos || !q.primary && q.hitTr.events.outOfPlay) continue;
      yield; const p = yield* ghostG({ ...s, pitch: { ...s.pitch, to: [0.02, 0.7] } }, { tape: true }); if (p.dead === 'foul' || p.fair === 'foul') continue; P = p;
    }
    if (!P) { // 삼진이나 볼넷: 마지막 공만 보여 줌
      const bb = kind === 'walk'; s = this.sit(); s.state = bb ? { ...s.state, balls: 3, strikes: pick([1, 2], r) } : { ...s.state, balls: pick([0, 1, 2], r), strikes: 2 }; const look = !bb && r() < 0.25; s.pitch = bb ? { type: 'four', to: [pick([-1, 1], r) * (0.42 + r() * 0.12), 0.7 + r() * 0.3] } : look ? { type: 'four', to: [0.12, 0.72] } : { type: pick(['slider', 'split', 'change'], r), to: [0.12, 0.46], swing: { clip: s.clip, miss: true } };
      P = yield* ghostG(s, { tape: true }); this.looked = look;
    }
    const x = this.settle(P); return { play: P, deal: s, state0: a, state: this.st, by: a.half === 'top' ? 'away' : 'home', name, text: this.story(P), runs: x.runs, k: x.runs ? 'run' : P.runner('B').out ? 'out' : 'on' };
  }
  // 컴퓨터 주자가 2루를 훔침. 타석은 이어짐
  *theft() {
    const r = this.r, a = this.st, name = this.who(this.on[0]), s = this.sit({ o: { lead: { 1: 3.5 }, speed: { R1: 7.75 + r() * 0.85 } }, pitch: { type: pick(['four', 'four', 'slider', 'change'], r), to: [0.05 + r() * 0.3, 0.45 + r() * 0.6], steal: [1], jump: 0.2 + r() * 0.22 } }); this.tried = this.ab; yield; const P = yield* ghostG(s, { tape: true }), out = P.retired.includes('R1'), x = this.settle(P);
    return { play: P, deal: s, steal: true, state0: a, state: this.st, by: a.half === 'top' ? 'away' : 'home', name, text: out ? '2루를 훔치려다가 태그 아웃돼요' : '2루를 훔쳤어요!', runs: x.runs, k: out ? 'out' : 'on' };
  }
  // 한 줄 중계
  story(P) {
    const B_ = P.runner('B'), by = POS[P.touchBy || P.primary], o = P.retired.length, air = P.flyCaught; if (P.kind === 'strike') return this.looked ? '공을 지켜보다가 삼진으로 물러나요' : '헛스윙 삼진으로 물러나요'; if (P.kind === 'ball') return '볼넷을 골라 1루로 걸어 나가요';
    if (P.dead === 'home_run') return '담장을 훌쩍 넘기는 홈런이에요!'; if (P.dead === 'ground_rule_double') return '공이 튀어 담장을 넘어가서 2루타예요'; if (o >= 2) return air ? `${by}의 호수비로 두 명이 한꺼번에 아웃돼요` : `${by} 앞 땅볼로 병살타가 됐어요`; if (P.ifly) return '인필드 플라이로 아웃이에요';
    if (air) return P.result.runs ? '희생플라이로 3루 주자를 불러들여요' : P.h.angle < 18 ? `${jo(by, '이/가')} 직선타를 잡아내요` : `${by}에게 잡히는 뜬공이에요`; if (B_.out) return `${by} 땅볼로 아웃이에요`; if (o) return `${by} 땅볼이에요. 앞 주자가 아웃됐어요`;
    const E = errorOf(P); if (E) return `${POS[E.by] || by}${E.how === 'drop' ? '가 공을 떨어뜨려서' : '의 송구가 빗나가서'} ${B_.touched > 1 ? `타자가 ${Math.min(3, B_.touched)}루까지 가요` : '타자가 살아 나가요'}`;
    const way = P.primary > 6 ? { 7: '왼쪽으로', 8: '가운데로', 9: '오른쪽으로' }[P.primary] : '내야에서', n = Math.min(3, Math.max(1, B_.touched)); return n === 1 ? `${way} 안타를 쳐요` : `${way} ${n}루타를 쳐요!`;
  }

  // 플레이의 결과를 경기에 옮겨 적음: 점수, 아웃, 누가 어느 베이스에 있는지, 다음 타자
  settle(P) {
    if (this.set?.P === P) return this.set.x; const a = this.st, side = this.off, s = roll(P.result.state), C = this.cast(), on = [null, null, null], runs = Math.max(0, s.score[side] - a.score[side]), B_ = P.runner('B'), home = []; let over = false;
    for (const r of P.R) { const w = r.out ? -1 : spot(P, r); if (r.id === 'B') { over ||= w !== 0 || P.batted && P.dead !== 'foul'; if (w === 0) continue; } if (w >= 4) home.push(C[r.id]); else if (w > 0) on[w - 1] = C[r.id]; } for (const i of home.slice(0, runs)) if (side === 'home' && i === this.idx) this.my.run++;
    const stretch = B_.out && B_.touched >= 1 && !P.flyCaught && P.log.some((e) => e.k === 'out' && e.who === 'B' && e.base > 1), hit = P.batted && P.dead !== 'foul' && (!B_.out && (B_.touched > 0 || P.dead) || stretch) && over && !P.log.some((e) => e.k === 'out' && e.how === 'force') && !errorOf(P); if (hit) this.hits[side]++;
    const L = this.runs[side]; L[a.inning - 1] = (L[a.inning - 1] || 0) + runs; if (over) this.at[side]++; const flip = s.half !== a.half; this.st = { ...s, bases: [...s.bases], over: false, result: null, ...(over || flip ? { balls: 0, strikes: 0 } : {}) }; this.on = flip ? [null, null, null] : on.map((v, i) => (s.bases[i] ? v ?? this.ord[side][(this.at[side] + 6 - i) % 9] : null));
    this.close(flip); const x = { runs, hit, over, flip, home: home.slice(0, runs) }; this.set = { P, x }; return x;
  }
  // 공격이 끝났으면 다음 공격을 준비하고, 승부가 났으면 경기를 끝냄
  close(flip) {
    if (flip) { this.turn = { half: this.st.half, inning: this.st.inning }; this.due = clamp(this.due, 0.1, 0.6); const t = this.st.half === 'top' ? 'away' : 'home'; if (this.st.inning <= this.N) this.runs[t][this.st.inning - 1] ||= 0; }
    const { away, home: h } = this.st.score, n = this.st.inning; if (n === this.N && this.st.half === 'bottom' && h > away) this.finish(flip ? 'win' : 'walkoff'); else if (n > this.N) this.finish(h > away ? 'win' : h < away ? 'lose' : 'tie');
  }
  finish(k) { this.done = true; this.res = k; this.turn = null; if (k === 'win' && this.st.half === 'bottom') { this.runs.home[this.N - 1] = null; this.noLast = true; } this.runs.away.length = Math.min(this.N, this.runs.away.length); this.runs.home.length = Math.min(this.N, this.runs.home.length); }

  // ── 내 차례 ──
  now() { const b = this.st.bases, o = ['노아웃', '원아웃', '투아웃'][this.st.outs], L = [1, 2, 3].filter((k) => b[k - 1]); return `${o}, ${L.length === 3 ? '만루' : L.length ? '주자 ' + L.map((k) => k + '루').join('·') : '주자 없음'}`; }
  batting() { const s = this.sit({ user: { R: 'B', bat: true }, tag: '내 타석', goal: `${this.now()}. ${eyeOf(this.level)}`, flow: (P, g) => this.on_(P, keepBatting(P, g)) }); s.pitch = nextPitch({ seed: s.seed }, 0, s.state, this.level); return s; }
  pitching() { return this.sit({ user: { F: 1, pitch: true }, tag: '투수', goal: this.now(), pitch: { type: 'four', to: [0.02, 0.7] }, wait: 0.35, keen: 0.12, ...this.runner1(), flow: (P, g) => { if (P.pick || P.log.some((e) => e.k === 'steal')) this.wary++; const n = batterEnd(P) ? null : this.on_(P, keepPitching(P, g)); return n && { ...n, ...this.runner1() }; } }); }
  // 내가 투수일 때 1루 주자가 하는 일: 공 하나마다 뛸지 말지 다시 정함. 뛸 생각이면 베이스에서 더 멀리 나오므로 1루를 보면 알 수 있음
  runner1() {
    const r = this.r, i = this.on[0], can = i !== null && this.on[1] === null; if (!can) return { eye: false, steal: null, jump: undefined, bat: undefined, o: { slip: this.slip } }; const quick = [3, 5, 6, 7].includes(i), go = r() < [0.13, 0.2, 0.26][this.level] * (quick ? 1.3 : 0.55) * (this.wary ? 0.45 : 1);
    return { eye: true, steal: go ? [1] : null, jump: 0.2 + r() * 0.22, bat: go ? 'take' : undefined, o: { slip: this.slip, lead: { 1: go ? 3.7 : this.wary ? 2.8 : 3.2 }, speed: { R1: (quick ? 7.9 : 7.5) + r() * 0.45 }, dance: { R1: go ? { a: 1.1, far: 1.6, near: 1.1 } : { a: 0.4, far: 1.0, near: 1.5 } } } };
  }
  // 타석이 이어질 때: 그사이 바뀐 주자까지 옮겨 적고 다음 공으로
  on_(P, n) { if (!n) return null; const x = this.settle(P); if (x.flip || this.done) return null; this.kept = P; return { ...n, state: { ...this.st, bases: this.st.bases.map(Boolean) }, cast: this.cast() }; }
  // 내가 주자일 때의 타구: 뛰어서 나아갈 수 있는 공이 절반쯤, 잡히는 뜬공과 땅볼이 나머지
  *running(k) {
    const r = this.r, u = r(), want = u < 0.55 ? 'go' : u < 0.75 ? 'fly' : null; for (let i = 0; i < 40; i++) {
      yield; const hit = { speed: clamp(37 + gauss(r) * 6, 18, 46), angle: clamp(10 + gauss(r) * 18, -14, 60), spray: 45 + gauss(r) * 25 }, s = this.sit({ hit: Object.assign(hit, { rpm: backspin(hit.angle) }), user: { R: 'R' + k }, tag: `${k}루 주자` }), P = newPlay({ ...s, user: undefined }, { tape: false }); P.hit(hit, HIT_AT); if (!P.primary) continue; yield* runG(P); if (P.dead === 'foul' || P.fair === 'foul') continue; const me = P.runner('R' + k); if (want && i < 16 && (want === 'go' ? me.out || spot(P, me) <= k || P.dead : !P.flyCaught)) continue;
      const a = hit.angle; s.ask = (a < 6 ? '땅볼이에요!' : a < 18 ? '낮게 뻗는 공이에요!' : '뜬공이에요!') + ' 어떻게 할까요?'; s.goal = `${this.now()}. ${k < 3 ? '공을 보고 뛸지 정해요' : '홈으로 뛸 때를 노려요'}`; return s;
    } return this.sit({ hit: { speed: 34, angle: 9, spray: 60, rpm: 1500 }, user: { R: 'R' + k }, tag: `${k}루 주자`, ask: '어떻게 할까요?', goal: this.now() });
  }
  stealing(k) {
    const r = this.r, m = r() < 0.6 ? 'home' : 'pick'; this.tried = this.ab; return this.sit({ user: { R: 'R' + k }, tag: `${k}루 주자`, steal: true, move: m, stealTo: k + 1, wait: 1.0 + r() * 1.5, o: { lead: { [k]: k === 1 ? 3.65 : 6.7 }, speed: { ['R' + k]: 8.85 } }, pitch: { type: r() < 0.6 ? 'four' : 'slider', to: [0.05 + r() * 0.2, 0.5 + r() * 0.3] }, ask: '투수가 움직였어요! 뛸까요, 돌아갈까요?', goal: `${k + 1}루를 훔칠 기회예요. 투수를 잘 봐요`,
      start(P, g) { P.moveT = P.t; if (P.runner('R' + k).steal) return; if (g.sit.move === 'pick') P.pickoff(k); else P.pitch({ ...g.sit.pitch }); } });
  }
  // 수비: 나에게 오는 공, 또는 내가 베이스에서 공을 받아야 하는 공
  *fielding() {
    if (this.pos === 2) return yield* catching(this); if ((this.pos === 3 || this.pos === 5) && this.st.outs === 0 && (this.on[0] !== null || this.on[1] !== null) && this.on[2] === null && this.r() < 0.28) { const s = yield* bunting(this); if (s) return s; }
    const r = this.r, st = this.st, b = st.bases, p = this.pos, inf = p < 7, out = { user: { F: p }, tag: POS[p] }, dp = b[0] && st.outs < 2, w = r(); let hit = null; const base = this.sit(out), q = { ...base, pitch: null };
    const help = p === 3 && w < 0.42 ? [6, 5, 4] : p === 4 && dp && w < 0.45 ? [6, 5] : p === 6 && dp && w < 0.25 ? [4, 3] : null; if (help) hit = yield* dealWithG(q, { to: [...help].sort(() => r() - 0.5), kind: 'ground', slack: [0, 1.4], tries: 6, ok: (t) => newPlay({ ...t, user: undefined }, { tape: false }).hit(t.hit, HIT_AT).cov?.[p === 3 ? 1 : 2] === p }, r); if (hit) base.help = p === 3 ? 1 : 2;
    if (!hit) { const v = r(), kind = inf ? (v < 0.68 ? 'ground' : v < 0.84 ? 'pop' : 'liner') : v < 0.70 ? 'fly' : 'single'; hit = yield* dealHitG(q, { to: p, kind, slack: kind === 'single' ? [-9, 9] : inf ? [0.1, 1.4] : [0.15, 1.9], tries: 40, strict: true }, r); if (!hit) hit = yield* dealHitG(q, { to: p, kind: inf ? 'ground' : 'fly', slack: [-0.1, 2], tries: 60, strict: true }, r); } if (!hit) return null; base.hit = hit;
    base.goal = `${this.now()}. ${base.help === 1 ? '땅볼이면 1루를 밟고 공을 받아요' : base.help ? '2루를 밟고 받아서 1루로 던져요' : dp && inf ? '땅볼이면 병살을 노려요' : b[2] && st.outs < 2 ? '홈으로 뛰는 주자를 조심해요' : st.outs === 2 ? '하나만 더 잡으면 돼요' : b[1] || b[0] ? '주자가 어디로 뛰는지 봐요' : '공이 오면 1루로 던져요'}`; return base;
  }

  // ── 내 플레이가 끝남: 기록에 적고 할 말을 만듦 ──
  after(P, g) {
    const u = g.sit.user, J = u.pitch ? this.pitched(P) : u.F ? this.fielded(P, g) : u.bat ? this.batted(P, g) : g.sit.steal ? this.stolen(P, g) : this.ran(P, g), x = this.settle(P); this.kept = null; if (u.bat) this.my.rbi += x.runs; if (J.v > (this.best?.v || 0)) this.best = { v: J.v, title: J.title, P, order: g.sit.order, cast: g.sit.cast }; if (J.why && !J.good) this.learn.push({ title: J.title, why: J.why }); return { ...J, runs: x.runs, state: this.st, state0: P.state, over: this.done };
  }
  fielded(P, g) { const me = this.my, Q = g.sit.tell?.(P) || {}, J = Q.title ? { title: Q.title, stars: 3, why: '' } : judgeField(P, g), got = P.log.some((e) => e.k === 'catch' && e.by === this.pos), n = P.outs - P.state.outs; me.chance++; me.outs += n; if (!got && P.batted && P.primary === this.pos) me.miss++; const last = P.log.filter((e) => e.k === 'out').pop(), t = Q.title ? Q.title : n >= 3 ? '삼중살!' : n === 2 ? '병살! 한 번에 두 명' : !n ? J.title : last.how === 'fly' || last.how === 'infield_fly' ? (got ? '뜬공을 잡아서 아웃!' : '뜬공 아웃!') : last.base ? `${BASE_KO[last.base]}에서 아웃!` : '아웃!';
    return { title: t, sub: Q.sub ? Q.sub : n ? (P.outs >= 3 ? '세 번째 아웃이에요. 이제 공격할 차례예요' : `이제 ${['', '원', '투'][P.outs]}아웃이에요`) : '', why: Q.why ?? (J.stars < 2 || J.k === 'detour' ? J.why : ''), good: n > 0, v: n && Q.v ? Q.v : n >= 2 ? 3.2 : n ? 1.6 + (P.log.some((e) => e.k === 'reach' && e.by === this.pos && e.clip === 'Dive') ? 1 : 0) : 0 }; }
  batted(P, g) {
    const me = this.my, J = judgeBat(P, { ...g, sit: {}, at: 0 }), B_ = P.runner('B'); me.pa++; const safe = P.batted && P.dead !== 'foul' && !B_.out && !errorOf(P), fc = P.log.some((e) => e.k === 'out' && e.how === 'force'); if (P.dead === 'hbp' || P.kind === 'ball') me.bb++; else if (!(P.flyCaught && P.result.runs)) { me.ab++; if (safe && !fc) { me.h++; if (P.dead === 'home_run') me.hr++; else if (P.dead || B_.touched > 1) me.b2++; } else if (!P.batted) me.so++; }
    return { title: J.title, why: J.stars < 3 ? J.why : '', good: J.stars >= 2, v: P.dead === 'home_run' ? 5 : safe ? 2.6 + 0.3 * B_.touched + 0.4 * P.result.runs : 0 };
  }
  ran(P, g) {
    const r = P.runner(g.sit.user.R), o = P.log.find((e) => e.k === 'out' && e.who === r.id), k = r.k; if (P.dead === 'home_run') return { title: '홈런이에요! 천천히 홈으로 들어와요', good: true, v: 1 }; if (o && o.how === 'force' && g.decs?.[0]?.a === 'go' && !P.flyCaught) return { title: `${BASE_KO[o.base]}에서 아웃. 그래도 잘 뛰었어요`, sub: '뒤 주자에게 밀려서 꼭 뛰어야 하는 상황이었어요', good: null, v: 0 }; if (o) return { title: o.base ? `${BASE_KO[o.base]}에서 아웃` : '아웃', why: outWhy(P, o), good: false, v: 0 };
    if (P.outs >= 3) return { title: '세 번째 아웃. 공격이 끝났어요', good: null, v: 0 }; if (r.done) return { title: '홈에 들어왔어요! 한 점!', good: true, v: 2.4 }; const w = spot(P, r); return w > k ? { title: `${BASE_KO[w]}까지 갔어요`, good: true, v: 1 } : { title: `${jo(BASE_KO[k], '을/를')} 지켰어요`, good: null, v: 0 };
  }
  stolen(P, g) {
    const r = P.runner(g.sit.user.R), o = P.log.find((e) => e.k === 'out' && e.who === r.id), k = r.k, m = g.sit.move === 'pick'; if (r.touched > k && !o) { this.my.sb++; return { title: `도루 성공! ${BASE_KO[k + 1]}를 빼앗았어요`.replace('2루를', '2루를'), good: true, v: 2.2 }; }
    if (o) return P.pick ? { title: '견제에 걸렸어요', why: `투수가 ${jo(BASE_KO[k], '으로/로')} 던졌는데 돌아오기 전에 태그됐어요. <b>투수의 발이 ${jo(BASE_KO[k], '을/를')} 향하면</b> 바로 돌아가요.`, good: false, v: 0 } : { title: `${BASE_KO[k + 1]}에서 태그 아웃`, why: '포수가 던진 공이 더 빨랐어요. <b>투수가 홈으로 던지기 시작하는 순간</b> 바로 뛰어야 살 수 있어요.', good: false, v: 0 };
    return { title: m ? '견제를 피해 돌아왔어요' : `${jo(BASE_KO[k], '을/를')} 지켰어요`, good: m ? true : null, v: 0 };
  }
  pitched(P) { const n = P.outs - P.state.outs, cut = !P.batted && P.retired.includes('R1'), E = batterEnd(P) || (cut ? (P.pick ? { t: '견제로 아웃!', s: '주자가 돌아오기 전에 1루수가 태그했어요', good: true } : { t: '도루를 막았어요!', s: '포수가 던진 공이 주자보다 먼저 왔어요', good: true }) : { t: '계속', s: '' }); this.my.chance++; this.my.outs += n; if (P.kind === 'strike' && !P.d3) this.my.k++; return { title: E.t, why: '', sub: E.s, good: !!E.good, v: P.kind === 'strike' ? 2.3 : n >= 2 ? 3 : n ? 1.4 : 0 }; }

  // 경기가 끝난 뒤의 기록지
  result() {
    const m = this.my, { away, home } = this.st.score, win = this.res === 'win' || this.res === 'walkoff', good = m.h * 1.5 + m.bb + m.outs + m.sb + m.hr, stars = win ? (good >= 4 ? 3 : 2) : good >= 5 ? 2 : 1, title = { win: '이겼어요!', walkoff: '끝내기 승리!', lose: Math.abs(home - away) > 3 ? '오늘은 졌어요' : '아쉽게 졌어요', tie: '비겼어요' }[this.res];
    const why = this.res === 'walkoff' ? '마지막 공격에서 앞서는 점수를 내면 남은 아웃과 상관없이 <b>그 자리에서 경기가 끝나요.</b> 이것이 끝내기예요.' : this.noLast ? `${this.N}회초가 끝났을 때 우리 팀이 이기고 있어서 <b>${this.N}회말 공격은 하지 않아요.</b> 이미 이긴 경기이기 때문이에요.` : this.res === 'tie' ? '연습 경기라서 연장전 없이 <b>비긴 것으로</b> 마쳤어요. 진짜 경기에서는 연장전을 해요.' : this.best ? `오늘 가장 좋았던 장면은 <b>‘${this.best.title}’</b>이에요.` : '공이 오기 전에 <b>어디로 던질지 먼저</b> 생각해 두면 더 잘할 수 있어요.';
    return { match: true, ok: win, stars, res: this.res, title, score: { away, home }, line: this.runs, hits: this.hits, why, my: m, pos: POS[this.pos], learn: this.learn[this.learn.length - 1] || null, best: this.best };
  }
}
