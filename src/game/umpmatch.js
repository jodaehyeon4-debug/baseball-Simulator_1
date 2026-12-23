// 심판으로 뛰는 경기: 주심이 되어 한 타석의 공을 판정하고, 아슬아슬한 플레이가 나오면 그 베이스의 심판이 되어 부른다.
// 판정이 틀려도 경기는 실제 결과대로 이어진다(비디오 판독이 바로잡은 것으로 봄). 그림 없이도 돌아간다.
import { Match } from './match.js';
import { backspin } from '../sim/base.js';
import { foulHit } from '../sim/pitching.js';
import { newPlay, HIT_AT, dealHitG, dealRaceG, dealLineG, ghostG, shuffle } from './deal.js';
import { UMPIRE, LINE, WIDE, GAP, KO, TYPES, judgeCall, baseTruth, zoneSpot } from './sits/umpire.js';
import { batterEnd } from './sits/pitcher.js';

const by = (id) => UMPIRE.find((s) => s.id === id), ZONE_ = by('u0-zone'), IFF = by('u0-iff'), BALK = by('u1-balk');
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), pick = (L, r) => L[Math.floor(r() * L.length)];
const P0 = { type: 'four', to: [0.02, 0.7] }, EDGE = [[0.09, 0.17], [0.045, 0.09], [0.018, 0.045]];   // 타구를 미리 골라 둘 때의 투구, 난이도마다 존의 가장자리에서 떨어진 거리(m)
export const RULED = { zone: '볼과 스트라이크', base: '아웃과 세이프', line: '페어와 파울', rule: '보크와 인필드 플라이' };

export class UmpMatch extends Match {
  constructor(o = {}) { super({ ...o, auto: true }); this.ump = true; this.slip = 0; this.auto = false; this.my = { n: 0, ok: 0, zone: [0, 0], base: [0, 0], line: [0, 0], rule: [0, 0] }; this.due = 0.7; this.last = null; this.balked = false; }
  get name() { return '심판'; }
  *stepG() {
    if (this.done) return { over: true }; const st = this.st; if (this.turn) { this.turn = null; return { half: true, state: st, runs: this.runs, mine: this.mine }; } if (this.pass) { this.pass = false; return yield* this.show('hit'); }
    this.due += 0.6; if (this.due >= 1) { const s = yield* this.ruling(); if (s) { this.due -= 1; return { sit: s }; } } const k = this.r(); return yield* this.show(k < 0.15 ? 'strikeout' : k < 0.22 ? 'walk' : 'hit');
  }
  // 지금 주자와 아웃 수에서 나올 수 있는 판정 가운데 하나를 고름. 방금 한 것은 덜 나오게 함
  *ruling() {
    const r = this.r, b = this.st.bases, o = this.st.outs, L = [], add = (k, f, w) => L.push([k, f, w * (this.last === k ? 0.22 : 1)]);
    add('zone', this.zone, 1.7); add('first', this.first, 1.4); add('line', this.line, 0.4); if (b[0] && !b[1]) add('steal', this.steal, 1.3); if (b[2] && o < 2 || b[1]) add('home', this.home, 1.8); if (o < 2) add('fly', this.iff, b[0] && b[1] ? 1.3 : b[0] ? 0.22 : 0); if (b[0] && !this.balked && !b[2]) add('balk', this.balk, 0.55);
    while (L.length) { let w = r() * L.reduce((s, x) => s + x[2], 0), i = 0; while (i < L.length - 1 && (w -= L[i][2]) > 0) i++; const [k, f] = L.splice(i, 1)[0], s = yield* f.call(this); if (s) { this.last = k; return s; } } return null;
  }
  // 판정 하나를 기록함
  note(kind, res) { const m = this.my; m.n++; m[kind][1]++; if (res.ok) { m.ok++; m[kind][0]++; } else this.learn.push({ title: res.line, why: res.why }); return res; }

  // ── 주심: 한 타석의 공을 모두 판정함 ──
  *zone() {
    const hit = yield* this.fairHit(), s = this.sit({ user: { U: 0 }, tag: '주심', kind: 'zone', calls: ZONE_.calls, quick: 1.5, wait: 1.0, goal: `${this.now()}. 공이 스트라이크 존을 지나는지 봐요`, o: { askFor: ['pitch'] }, look: (P, g) => (P.batted ? null : ZONE_.look(P, g)), fov: (P, g) => (P.batted ? null : ZONE_.fov(P, g)), guides: ZONE_.guides, show: (P, g) => { if (P.truth && !P.batted) ZONE_.show(P, g); } });
    s.hit_ = hit; s.pitch = this.ball(s, s.state, 0); s.flow = (P, g) => this.called(P, g); return s;
  }
  // 다음 공: 존의 가장자리로 오는 어려운 공과 알아보기 쉬운 공을 섞고, 타자가 참을지 휘두를지도 정함
  ball(s, st, k) {
    const r = this.r, two = st.strikes === 2, S = st.balls === 3 ? r() < 0.58 : two ? r() < 0.5 : r() < 0.54, to = zoneSpot(S, r() < 0.68 ? EDGE[this.level] : [0.1, 0.17], r), u = r(), take = two ? 0.46 : 0.66, miss = two ? 0.14 : 0.1, foul = k > 5 ? 0 : 0.12; let swing;
    if (S ? u >= take : u > (two ? 0.74 : 0.87)) swing = !S || u < take + miss ? { miss: true } : u < take + miss + foul || !s.hit_ ? { hit: foulHit(r), foul: true } : { hit: s.hit_ }; return { type: pick(TYPES, r), to, ...(swing ? { swing: { clip: s.clip, ...swing } } : {}) };
  }
  // 공 하나가 끝남: 내 판정을 채점하고, 타석이 이어지면 다음 공을 던지게 함
  called(P, g) {
    const res = !P.batted && P.kind ? this.note('zone', ZONE_.judge(P, g)) : null; this.res0 = res; if (batterEnd(P) || !P.result?.state) return null; const n = this.on_(P, {}); if (!n) return null;
    const k = (g.top.k_ = (g.top.k_ || 0) + 1); return { ...n, pitch: this.ball(g.top, n.state, k), short: `${k + 1}구`, res, say: res ? null : ['파울', P.state.strikes === 2 ? '투 스트라이크에서는 그대로예요' : '스트라이크 하나로 세요'], tv: false, pause: res ? 1.55 : 1.2, wait: 0.75 };
  }
  // 내야나 외야로 나가는 페어 타구(홈에서 아슬아슬한 일은 생기지 않는 것으로)
  *fairHit() {
    const r = this.r; for (let i = 0; i < 20; i++) { yield; const hit = { speed: clamp(38 + gauss(r) * 6, 18, 47), angle: clamp(9 + gauss(r) * 15, -20, 60), spray: 45 + gauss(r) * 22 }; hit.rpm = backspin(hit.angle); const s = this.sit({ hit, pitch: P0 }), q = newPlay({ ...s, user: undefined }, { tape: false }); q.hit(hit, HIT_AT); if (!q.primary) continue; yield; const p = yield* ghostG(s); if (p.dead === 'foul' || p.fair === 'foul' || p.races.some((e) => e.base === 4 && e.ballT && Math.abs(e.ballT - e.footT) < 0.7)) continue; return hit; } return null;
  }

  // ── 베이스 심판 ──
  gap() { const r = this.r, G = GAP[this.level]; return (r() < 0.5 ? -1 : 1) * (G[0] + (G[1] - G[0]) * r()); }
  base(u, k, x) { return this.sit({ user: { U: u }, kind: 'base', tag: ['주심', '1루심', '2루심', '3루심'][u], calls: ['out', 'safe'], pitch: P0, ...x, o: { askFor: ['base' + k], ...x.o } }); }
  // 1루: 땅볼을 친 타자. 앞 주자가 있으면 병살을 노리는 공이 2루를 거쳐 오기도 함
  *first() {
    const r = this.r, b = this.st.bases, dp = b[0] && this.st.outs < 2 && r() < 0.5, x = !dp && r() < 0.18 ? pick(['drop', 'off'], r) : null, s = this.base(1, 1, { goal: dp ? `${this.now()}. 2루를 거쳐 오는 공도 끝까지 봐요` : `${this.now()}. 공과 발 가운데 무엇이 먼저인지 봐요`, trick: x, o: { askWho: 'B', prefer: dp ? { R1: 3, B: 1 } : { B: 4 } } });
    const d = yield* dealRaceG(s, { base: 1, gap: x ? -0.22 : this.gap(), tries: dp ? 5 : 8, ...(dp ? { kind: 'ground', to: [6, 4, 5] } : {}) }, r); if (!d) return null; Object.assign(s, { hit: d.hit, o: { ...d.o, ...(x === 'drop' ? { drop: { by: 3, thrown: true } } : x === 'off' ? { offBag: 3 } : {}) } }); s.judge = (P, g) => judgeCall(P, g, baseTruth('B', 1)(P, g)); return s;
  }
  // 2루: 도루. 가끔은 공이 먼저 오고도 태그를 하지 않음
  *steal() {
    const r = this.r, x = r() < 0.2, s = this.base(2, 2, { goal: `${this.now()}. 글러브가 몸에 닿는지, 발이 베이스에 닿는지 봐요`, trick: x ? 'notag' : null, o: { askWho: 'R1', noTag: x } }), d = yield* dealRaceG(s, { base: 2, who: 'R1', gap: x ? -0.12 : this.gap(), tol: 0.05, tries: 6, pitch: { type: 'four', to: [(r() - 0.5) * 0.6, 0.6 + r() * 0.5], steal: [1], jump: 0.1 + r() * 0.1 } }, r);
    if (!d) return null; Object.assign(s, { pitch: d.pitch, o: d.o, hit: undefined }); s.judge = (P, g) => judgeCall(P, g, baseTruth('R1', 2)(P, g)); return s;
  }
  // 홈: 만루의 땅볼은 밟기만 해도 아웃, 그 밖에는 태그. 안타에 2루 주자가, 뜬공에 3루 주자가 들어오기도 함
  *home() {
    const r = this.r, b = this.st.bases, o = this.st.outs, all = b[0] && b[1] && b[2], K = shuffle([...(b[2] && o < 2 ? ['ground', 'fly'] : []), ...(b[1] ? ['single'] : [])], r);
    for (const k of K) {
      const id = k === 'single' ? 'R2' : 'R3', force = k === 'ground' && all, x = k === 'ground' && !force && r() < 0.35, s = this.base(0, 4, { base: 4, goal: `${this.now()}. ${force ? '만루에서는 홈을 밟고 공만 받아도 아웃이에요' : k === 'single' ? '2루 주자가 홈까지 올 수 있어요' : k === 'fly' ? '뜬공이 잡히면 3루 주자가 홈으로 뛸 수 있어요' : '홈에서 태그를 하는지 끝까지 봐요'}`, trick: x ? 'notag' : null, o: { askWho: id, noTag: x, prefer: { [id]: 4 }, ...(k === 'single' ? { send: { R2: 4 } } : { brave: { R3: true } }) } });
      const d = yield* dealRaceG(s, { base: 4, who: id, gap: x ? -0.2 : this.gap(), tol: 0.06, tries: 5, ...(force ? { kind: 'slow', to: [6, 4, 5, 3] } : k === 'ground' ? { kind: 'ground', to: [5, 3, 6, 4] } : { kind: k === 'fly' ? 'shallow' : 'single', to: [7, 8, 9], slack: k === 'fly' ? [0, 4] : [-0.6, 9] }) }, r); if (!d) continue; Object.assign(s, { hit: d.hit, o: d.o });
      s.judge = (P, g) => { const T = baseTruth(id, 4)(P, g); if (force && T.truth === 'out') T.why = '만루였어요. 3루 주자는 <b>밀려서 꼭 홈으로 와야 하니까</b> 포수가 홈을 밟고 공을 잡기만 해도 아웃이에요.'; if (x) T.why = '3루 주자는 밀려서 뛴 것이 아니에요. 포수가 홈만 밟고 <b>태그를 하지 않아서</b> 세이프예요.'; return judgeCall(P, g, T); }; return s;
    } return null;
  }
  // 파울 라인
  *line() {
    const r = this.r, side = r() < 0.5 ? 3 : 1, u = r(), kind = u < 0.46 ? 'ground' : u < 0.88 ? 'fly' : 'bag', fair = kind === 'bag' || r() < 0.5, s = this.sit({ user: { U: side }, kind: 'line', tag: side + '루심', calls: ['foul', 'fair'], pitch: P0, goal: `${this.now()}. 공이 흰 선 안쪽인지 바깥쪽인지 봐요`, o: { askFor: ['line'], ...LINE.o(side) }, look: LINE.look, fov: LINE.fov, slow: LINE.slow, judge: LINE.judge, show: LINE.show, shots: LINE.shots }), d = yield* dealLineG(s, { side, kind, fair, d: WIDE[this.level], tries: 10 }, r); if (!d) return null; return Object.assign(s, d);
  }
  // 인필드 플라이: 1·2루나 만루이고 투아웃이 아닐 때
  *iff() {
    const r = this.r, b = this.st.bases, can = b[0] && b[1], far = can && r() < 0.32, yes = can && !far, s = this.sit({ user: { U: 0 }, kind: 'rule', tag: '주심', calls: IFF.calls, free: true, after: 1.6, pitch: P0, goal: `${this.now()}. 인필드 플라이인지 봐요`, o: { askFor: ['infieldfly'] }, look: IFF.look, up: IFF.up, fov: IFF.fov, slow: IFF.slow, judge: IFF.judge, still: true });
    s.c = { why: far ? '외야로 가는 공이에요' : yes ? `${this.now()}, 내야 뜬공` : '1루와 2루에 모두 주자가 있어야 해요' }; s.hit = yield* dealHitG({ ...s, pitch: null }, { to: far ? pick([7, 8, 9], r) : pick([6, 4, 5, 3], r), kind: far ? 'fly' : 'pop', test: (p) => !!p.ifly === !!yes, tries: 24, strict: true }, r); return s.hit ? s : null;
  }
  // 보크: 한 경기에 한 번까지
  *balk() {
    const r = this.r, two = !!this.st.bases[1], a = pick(two ? ['stop', 'fake2', 'pitch'] : ['fake1', 'fake1', 'stop', 'pick', 'pitch'], r), W = { fake1: '1루로 던지는 시늉만 했어요', stop: '던지기를 시작했다가 멈췄어요', pick: '1루로 진짜 던졌어요', pitch: '타자에게 끝까지 던졌어요', fake2: '2루로는 시늉만 해도 괜찮아요' }; this.balked = true; yield;
    const s = this.sit({ user: { U: 1 }, kind: 'rule', tag: '1루심', calls: BALK.calls, free: true, after: 1.5, wait: 1.0 + r() * 1.2, goal: `${this.now()}. 투수가 주자를 속이는지 끝까지 봐요`, o: { askFor: ['balk'], ...BALK.o }, look: BALK.look, fov: BALK.fov, slow: BALK.slow, shots: BALK.shots, start: BALK.start, judge: BALK.judge }); s.c = { a, yes: a === 'fake1' || a === 'stop', why: W[a] }; s.pitch = { type: 'four', to: [0.1, 0.72], form: pick(['Pitch_A', 'Pitch_B', 'Pitch_C'], r) }; return s;
  }

  // ── 판정이 끝남 ──
  after(P, g) {
    const s = g.sit, z = s.kind === 'zone', res = z ? this.res0 : this.note(s.kind, s.judge(P, g)); this.res0 = null; const x = this.settle(P); this.kept = null; let J;
    if (!res) J = { title: `${this.story(P)}`.replace(/[!.]?$/, ''), good: null }; // 주심이 보는 앞에서 타자가 침
    else { const end = z ? (P.kind === 'ball' ? '볼넷' : '삼진') : ''; J = res.ok ? { title: end ? `${end}. 정확한 판정이에요` : res.title, sub: res.line, good: true } : { title: res.answer ? res.title : '판정이 늦었어요', sub: res.line, why: res.why, good: false, res: z || s.still ? null : { ...res, series: false } }; if (z && !res.ok) J.show = s.show; }
    if (res?.ok && !z) { const e = res.race && P.races.find((q) => q.who === res.race.who && q.base === res.race.base), v = e?.ballT ? 2 - Math.min(1.6, Math.abs(e.ballT - e.footT) * 6) : 1; if (v > (this.best?.v || 0)) this.best = { v, title: res.title, P, order: s.order, cast: s.cast }; } return { ...J, runs: 0, state: this.st, state0: P.state, over: this.done };
  }
  result() {
    const m = this.my, a = m.n ? m.ok / m.n : 1, stars = a >= 0.9 ? 3 : a >= 0.75 ? 2 : a >= 0.5 ? 1 : 0, T = ['zone', 'base', 'line', 'rule'].filter((k) => m[k][1]), low = [...T].sort((x, y) => m[x][0] / m[x][1] - m[y][0] / m[y][1])[0], why = a >= 0.9 ? '두 팀이 모두 믿고 맡길 수 있는 심판이었어요.' : `<b>${RULED[low]}</b> 판정을 조금 더 연습하면 더 정확해질 거예요. 틀린 판정은 비디오 판독으로 바로잡았어요.`;
    return { match: true, ump: true, ok: a >= 0.6, stars, res: this.res, title: `판정 ${m.n}개 가운데 ${m.ok}개가 맞았어요`, score: { ...this.st.score }, line: this.runs, hits: this.hits, why, my: m, acc: Math.round(a * 100), rows: T.map((k) => ({ name: RULED[k], ok: m[k][0], n: m[k][1] })), learn: this.learn[this.learn.length - 1] || null, best: this.best };
  }
}
export { KO };
