// 심판이 되어: 규칙을 '아는 것'이 아니라 '보고 부르는 것'으로 익힌다.
import { BAG, B, uv, ZONE, BASE_KO } from '../../sim/base.js';
import { dealRace, dealHit, dealLine, shuffle, outsOf } from '../deal.js';
import { jo } from '../why.js';
import { sampleAt } from '../../play/physics.js';

const st = (bases, outs, o = {}) => ({ bases, outs, inning: 5, half: 'top', balls: 1, strikes: 1, score: { away: 2, home: 2 }, ...o });
export const KO = { out: '아웃', safe: '세이프', strike: '스트라이크', ball: '볼', fair: '페어', foul: '파울', infieldfly: '인필드 플라이', balk: '보크', none: '문제없음' };
const sec = (r) => Math.abs(r.footT - r.ballT).toFixed(2) + '초';
// 부른 판정과 실제가 같은지. T: { truth, line: 짧은 까닭, why: 풀이, race }
export function judgeCall(P, g, T) { const a = g.call?.what || (g.sit.free ? 'none' : null), ok = a === T.truth; return { ok, stars: ok ? 3 : 0, video: !ok, head: ok ? '정확해요' : a ? `${KO[T.truth]}예요`.replace('볼예요', '볼이에요').replace('아웃예요', '아웃이에요').replace('파울예요', '파울이에요').replace('문제없음예요', '문제없어요') : '판정이 늦었어요', line: T.line, title: ok ? `${KO[T.truth]}. 정확해요` : `${jo(KO[T.truth], '이/가')} 맞아요`, why: T.why, race: T.race, answer: a, truth: T.truth }; }

export const GAP = [[0.15, 0.26], [0.075, 0.14], [0.035, 0.07]];                               // 난이도마다 공과 발의 차이(초)
const race = (P, who, base) => P.races.find((r) => r.who === who && r.base === base && r.footT);
export const baseTruth = (who, base) => (P, g) => {
  const out = P.retired.includes(who), r = race(P, who, base), d = r?.ballT ? r.ballT - r.footT : null, s = P.sit?.trick || g.sit.trick, T = { truth: out ? 'out' : 'safe', race: r && r.ballT ? { who, base } : null }, nm = who === 'B' ? '타자' : BASE_KO[+who[1]] + ' 주자';
  if (s === 'drop') return { ...T, line: '공을 떨어뜨렸어요', why: '공이 먼저 왔지만 수비수가 <b>공을 떨어뜨렸어요.</b> 공을 확실하게 잡고 있어야 아웃이에요.' };
  if (s === 'off') return { ...T, line: '발이 베이스에서 떨어졌어요', why: '공은 먼저 왔지만 1루수의 발이 <b>베이스에서 떨어져 있었어요.</b> 베이스를 밟은 채 공을 잡아야 아웃이에요.' };
  if (s === 'notag') return { ...T, line: '태그를 하지 않았어요', why: `공이 먼저 왔지만 수비수가 베이스만 밟고 <b>주자를 태그하지 않았어요.</b> 밀려서 뛴 주자가 아니라서 태그를 해야 아웃이에요.` };
  if (out) return { ...T, line: d !== null ? `${r.tag ? '태그가' : '공이'} ${sec(r)} 먼저` : '아웃', why: r?.tag ? `주자의 발이 베이스에 닿기 <b>${sec(r)} 전에</b> 글러브가 몸에 닿았어요.` : `${nm}의 발보다 공이 <b>${sec(r)} 먼저</b> 글러브에 들어왔어요.` };
  return { ...T, line: d !== null && d > 0 ? `발이 ${sec(r)} 먼저` : '세이프', why: d !== null && d > 0 ? `${r.tag ? '태그' : '공'}보다 ${nm}의 발이 <b>${sec(r)} 먼저</b> 베이스에 닿았어요.` : '주자가 먼저 베이스에 들어갔어요.' };
};
const deals = (n, f) => { const L = []; for (let i = 0, k = 0; L.length < n && k < n * 6; k++) { const d = f(i, k); if (d) { L.push(d); i++; } } return L; };

// 볼·스트라이크: 존에서 떨어진 거리로 어려움을 정함
export const zoneSpot = (strike, m, r) => { const hw = 0.2159 + 0.0366, lo = ZONE.bottom - 0.0366, hi = ZONE.top + 0.0366, side = Math.floor(r() * 4), k = m[0] + (m[1] - m[0]) * r(), t = strike ? -k : k; const a = (r() - 0.5) * 0.24, b = (lo + hi) / 2 + (r() - 0.5) * 0.3; return side === 0 ? [hw + t, b] : side === 1 ? [-hw - t, b] : side === 2 ? [a, hi + t] : [a, lo - t]; };
export const TYPES = ['four', 'four', 'slider', 'curve', 'change', 'two'];

export const WIDE = [[0.22, 0.5], [0.1, 0.24], [0.05, 0.12]];                           // 난이도마다 공이 선에서 떨어진 거리(m)
// 파울 라인 옆에 선 1루심·3루심. side: 1(1루 쪽)·3(3루 쪽)
export const LINE = {
  o: (side) => (side === 3 ? { umpAt: { 3: [-0.95, 32.2] }, pos: { 5: [12.2, 29.6] } } : { umpAt: { 1: [32.2, -0.95] }, pos: { 3: [29.6, 12.2] } }),
  look: (P, g, ball) => (P.phase !== 'live' ? [0.4, 0.4, 1.0] : g.fix ? g.fix : ball), fov: (P) => (P.phase !== 'live' ? 46 : 60),
  slow: (P, g) => { const i = g.sit.line.side === 3 ? 1 : 0, p = P.ballAt(), L = P.ball.tr?.events, f = L?.firstLand; return P.ball.mode === 'live' && (Math.abs(p[i] - B) < 5 || (f && [f.x, f.y][i] > 30 && Math.abs(P.t - P.ball.t0 - f.t) < 0.3)); },
  judge: (P, g) => { const L = g.sit.line, f = L.v >= 0, cm = Math.max(1, Math.round((Math.abs(L.v) + (f ? 0 : 0)) * 100)), how = L.how === 'pass' ? '베이스를 지날 때' : '땅에 떨어질 때'; if (L.how === 'bag') return judgeCall(P, g, { truth: 'fair', line: '베이스에 맞았어요', why: `공이 <b>${L.side}루 베이스에 맞았어요.</b> 베이스는 페어 지역 안에 있어서, 베이스에 맞은 공은 어디로 튀든 <b>페어</b>예요.` }); return judgeCall(P, g, { truth: f ? 'fair' : 'foul', line: `선 ${f ? '안쪽' : '바깥쪽'} ${cm}cm`, why: `공이 <b>${how}</b> 흰 선에서 ${f ? '안쪽' : '바깥쪽'}으로 ${cm}cm 떨어져 있었어요. 그래서 <b>${f ? '페어' : '파울'}</b>예요.`.replace('파울</b>예요', '파울</b>이에요') }); },
  show(P, g) { const L = g.sit.line; g.marks.spot(L.at, 0.34, L.v >= 0 ? '#7dffb0' : '#ff8d7a'); },
  shots(P, { hit, end }) { const L = this.line, E = P.hitTr.events, k = P.hitT + (L.how === 'pass' ? E.passedBase.t : L.how === 'bag' ? E.hitBase.t : E.firstLand.t), s3 = L.side === 3, eye = s3 ? [0.02, L.at[1] - 5.5, 0.95] : [L.at[0] - 5.5, 0.02, 0.95], look = [L.at[0], L.at[1], 0.05]; return [{ t0: Math.max(hit, k - 1.1), t1: k - 0.4, v: 1, cam: 'home' }, { t0: k - 0.4, t1: k, v: 0.3, cam: 'free', p: eye, l: look, f: 34 }, { t0: k, t1: k, hold: 2.0, freeze: true, cam: 'free', p: eye, l: look, f: 26 }]; }
};

export const UMPIRE = [
  { id: 'u1-force', role: 'U', level: 1, tag: '1루심', who: '1루 심판이 되어', title: '공이 먼저일까, 발이 먼저일까', state: st([0, 0, 0], 1), user: { U: 1 }, calls: ['out', 'safe'],
    rule: { name: '1루에서 아웃과 세이프', text: '타자의 발이 1루에 닿기 전에 1루수가 베이스를 밟은 채 공을 잡으면 아웃이에요. 발이 먼저이거나 똑같이 닿으면 세이프예요.' },
    text: '땅볼을 친 타자가 1루로 달려와요. <b>눈은 베이스와 발</b>을 보고, <b>귀는 공이 글러브에 들어가는 소리</b>를 들어요. 다섯 번 판정해 보세요.', goal: '공과 발 가운데 무엇이 먼저인지 봐요', askFor: ['base1'],
    rounds(s, r, lv) { const G = GAP[lv], tr = 2 + Math.floor(r() * 3), odd = r() < 0.5 ? 'drop' : 'off'; const want = shuffle([-1, 1, -1, 1], r); return deals(5, (i, k) => { const x = i === tr ? odd : null, d = dealRace({ ...s, seed: s.seed + k * 77 + 1, state: st([0, 0, 0], (i * 2 + 1) % 3) }, { base: 1, gap: x ? -0.22 : want[(i > tr ? i - 1 : i) % 4] * (G[0] + (G[1] - G[0]) * r()) }, r); return d && { ...d, state: st([0, 0, 0], (i * 2 + 1) % 3), o: { ...d.o, ...(x === 'drop' ? { drop: { by: 3, thrown: true } } : x === 'off' ? { offBag: 3 } : {}) }, trick: x }; }); },
    judge: (P, g) => judgeCall(P, g, baseTruth('B', 1)(P, g)) },
  { id: 'u2-steal', role: 'U', level: 2, tag: '2루심', who: '2루 심판이 되어', title: '도루, 태그가 빨랐을까', state: st([1, 0, 0], 1), user: { U: 2 }, calls: ['out', 'safe'],
    rule: { name: '도루는 태그 싸움', text: '도루하는 주자는 뒤에서 밀려서 뛰는 것이 아니에요. 그래서 베이스를 밟는 것만으로는 안 되고, 공을 쥔 글러브로 주자를 태그해야 아웃이에요.' },
    text: '1루 주자가 2루를 훔치려고 달려요. 포수가 던진 공을 받아 <b>주자의 발이 베이스에 닿기 전에 태그</b>하는지 보세요.', goal: '글러브가 몸에 닿는지, 발이 베이스에 닿는지 봐요', askFor: ['base2'],
    rounds(s, r, lv) { const G = GAP[lv], tr = 1 + Math.floor(r() * 3), want = shuffle([-1, 1, 1], r); return deals(4, (i, k) => { const x = i === tr, d = dealRace({ ...s, seed: s.seed + k * 91 + 3, state: st([1, 0, 0], i % 3) }, { base: 2, who: 'R1', gap: x ? -0.12 : want[(i > tr ? i - 1 : i) % 3] * (G[0] + (G[1] - G[0]) * r()), tol: 0.05, tries: 3, pitch: { type: 'four', to: [(r() - 0.5) * 0.6, 0.6 + r() * 0.5], steal: [1], jump: 0.1 + r() * 0.1 } }, r); return d && { ...d, state: st([1, 0, 0], i % 3), o: { ...d.o, noTag: x }, trick: x ? 'notag' : null }; }); },
    judge: (P, g) => judgeCall(P, g, baseTruth('R1', 2)(P, g)) },
  { id: 'u3-line', role: 'U', kind: 'line', level: 1, tag: '3루심', who: '3루 심판이 되어', title: '선 안쪽일까, 바깥쪽일까', state: st([0, 0, 0], 0), user: { U: 3 }, calls: ['foul', 'fair'],
    rule: { name: '페어와 파울', text: '흰 선도 페어 지역이에요. 땅볼은 베이스를 지나는 순간의 자리로, 베이스를 넘어간 공은 처음 땅에 떨어진 자리로 정해요. 그 뒤에 어디로 굴러가든 상관없어요.' },
    text: '3루 쪽 흰 선을 따라 공이 날아와요. <b>땅볼은 베이스를 지날 때, 뜬 공은 땅에 떨어질 때</b>의 자리를 보세요. 선에 닿으면 페어예요.', goal: '공이 흰 선 안쪽인지 바깥쪽인지 봐요', askFor: ['line'], o: LINE.o(3),
    look: LINE.look, fov: LINE.fov, slow: LINE.slow, judge: LINE.judge, show: LINE.show, shots: LINE.shots,
    rounds(s, r, lv) { const D = WIDE[lv], K = shuffle([['ground', true], ['ground', false], ['fly', true], ['fly', false], r() < 0.5 ? ['bag', true] : [r() < 0.5 ? 'ground' : 'fly', r() < 0.5]], r); return deals(5, (i, k) => { const [kind, fair] = K[i], d = dealLine({ ...s, seed: s.seed + k * 53 + 5 }, { kind, fair, d: D }, r); return d && { ...d, key: s.key + i }; }); } },
  { id: 'u0-zone', role: 'U', kind: 'zone', level: 1, tag: '주심', who: '주심이 되어', title: '스트라이크일까, 볼일까', state: st([0, 0, 0], 0, { balls: 0, strikes: 0 }), user: { U: 0 }, calls: ['strike', 'ball'], quick: 1.5, wait: 0.7,
    rule: { name: '스트라이크 존', text: '홈플레이트 위, 타자의 무릎부터 가슴 가운데까지를 지나면 스트라이크예요. 공이 조금이라도 스치면 스트라이크이고, 타자가 헛스윙하면 어디로 왔든 스트라이크예요. KBO 리그에서는 2024년부터 기계(ABS)가 공이 지나간 자리를 재서 주심에게 알려 줘요.' },
    text: '투수가 던진 공이 <b>홈플레이트 위, 무릎과 가슴 사이</b>를 지났는지 보세요. 볼 네 개면 볼넷, 스트라이크 세 개면 삼진이에요.', goal: '공이 홈플레이트 위를 지나는지 봐요', askFor: ['pitch'],
    look: (P) => [...uv(P.phase === 'set' || P.phase === 'windup' ? 9 : 2.4, 0), P.phase === 'set' || P.phase === 'windup' ? 1.15 : 0.92], fov: () => 42,
    guides(g, M) { if (g.level === 0 || g.call) M.zone(ZONE, g.call ? 0.95 : 0.5); else M.zone(null); },
    rounds(s, r, lv) { const M = [[0.09, 0.17], [0.045, 0.09], [0.018, 0.045]][lv], L = []; let b = 0, k = 0, miss = 0; for (let i = 0; i < 7 && b < 4 && k < 3; i++) { const sw = i > 0 && !miss && r() < 0.3 ? 1 : 0, S = sw ? true : k === 2 ? r() < 0.45 : b === 3 ? r() < 0.5 : r() < 0.52; if (sw) miss = 1; const spot = sw ? zoneSpot(false, [0.05, 0.16], r) : zoneSpot(S, M, r); L.push({ state: st([0, 0, 0], 0, { balls: b, strikes: k }), pitch: { type: TYPES[Math.floor(r() * 6)], to: spot, ...(sw ? { swing: { clip: 'Swing_A', miss: true } } : {}) }, miss: !!sw, short: `${i + 1}구` }); if (S) k++; else b++; } return L; },
    judge(P, g) { const t = P.truth, S = t.swung || t.zone, x = t.x, z = t.z, hw = 0.2159 + 0.0366, side = Math.abs(x) - hw, up = z - ZONE.top - 0.0366, dn = ZONE.bottom - 0.0366 - z, off = Math.max(side, up, dn), cm = Math.max(1, Math.round(Math.abs(off) * 100)), w = side >= up && side >= dn ? '옆으로' : up > dn ? '위로' : '아래로', st_ = P.state, line = t.swung ? '헛스윙은 무조건 스트라이크' : S ? (cm <= 4 ? '존을 스쳤어요' : `존 안쪽으로 ${cm}cm`) : `존에서 ${w} ${cm}cm`; const end = S && st_.strikes === 2 ? ' 스트라이크 세 개라서 <b>삼진</b>이에요.' : !S && st_.balls === 3 ? ' 볼이 네 개라서 타자가 <b>1루로 걸어가요.</b>' : ''; return judgeCall(P, g, { truth: S ? 'strike' : 'ball', line, why: (t.swung ? '공이 존을 벗어났지만 타자가 <b>방망이를 휘둘렀다가 못 맞혔어요.</b> 헛스윙은 어디로 온 공이든 스트라이크예요.' : S ? '공이 홈플레이트 위, 무릎과 가슴 사이를 지났어요. 조금이라도 스치면 <b>스트라이크</b>예요.' : `공이 존에서 ${w} ${cm}cm 벗어났어요. 그래서 <b>볼</b>이에요.`) + end }); },
    show(P, g) { const b = P.pt, S = P.truth.swung || P.truth.zone, n = 30, L = []; const tr = P.pitchTr; if (tr) for (let i = 0; i <= n; i++) { const s = sampleAt(tr, (P.contactT - P.pitchT0) * (0.35 + 0.65 * (i / n))); L.push([s.x, s.y, s.h]); } g.marks.zone(ZONE, 1); g.marks.trail(L, '#ffffff', S ? '#ff8b2c' : '#4fc3ff'); },
    sum: (G, g) => ({ rule: null }) },
  { id: 'u0-iff', role: 'U', level: 2, tag: '주심', who: '주심이 되어', title: '인필드 플라이를 선언해요', state: st([1, 1, 0], 0), user: { U: 0 }, calls: ['infieldfly', 'none'], free: true, after: 1.6,
    rule: { name: '인필드 플라이', text: '노아웃이나 원아웃에 1·2루나 만루일 때, 내야수가 쉽게 잡을 수 있는 뜬공이 뜨면 심판이 선언해요. 그러면 공을 잡든 놓치든 타자는 아웃이에요. 일부러 공을 떨어뜨려 주자를 한꺼번에 잡는 속임수를 막으려는 규칙이에요.' },
    text: '뜬공이 떴어요. <b>① 노아웃이나 원아웃 ② 주자가 1·2루나 만루 ③ 내야수가 쉽게 잡을 공</b>, 이 셋이 모두 맞을 때만 인필드 플라이예요.', goal: '아웃 수와 주자를 먼저 확인해요', askFor: ['infieldfly'],
    look: (P, g, ball) => (P.phase !== 'live' ? [...uv(14, 0), 1.1] : ball), up: () => 0.52, fov: (P) => (P.phase !== 'live' ? 58 : 76), slow: (P) => P.batted && !P.landed && P.vel()[2] < 6,
    rounds(s, r, lv) { const C = shuffle([{ b: [1, 0, 0], o: 1, why: '주자가 1루에만 있어요' }, { b: [1, 1, 0], o: 2, why: '이미 투아웃이에요' }, { b: [1, 1, 0], o: 1, far: true, why: '외야로 가는 공이에요' }, { b: [1, 1, 1], o: 1, yes: true, why: '만루, 원아웃, 내야 뜬공' }], r); C.splice(Math.floor(r() * 2), 0, { b: [1, 1, 0], o: 0, yes: true, why: '1·2루, 노아웃, 내야 뜬공' }); return deals(5, (i, k) => { const c = C[i], q = { ...s, seed: s.seed + k * 31 + 7, state: st(c.b, c.o) }, h = dealHit(q, { to: c.far ? [7, 8, 9][Math.floor(r() * 3)] : [6, 4, 5, 3][Math.floor(r() * 4)], kind: c.far ? 'fly' : 'pop', test: (p) => !!p.ifly === !!c.yes, tries: 40, strict: true }, r); return h && { state: q.state, hit: h, c, short: `${c.o === 0 ? '노' : c.o === 1 ? '원' : '투'}아웃` }; }); },
    judge(P, g) { const c = g.sit.c, yes = !!P.ifly; return judgeCall(P, g, { truth: yes ? 'infieldfly' : 'none', line: c.why, why: yes ? `${c.why}, 세 가지가 모두 맞아요. 선언하지 않으면 수비가 <b>일부러 공을 떨어뜨려</b> 못 뛰고 있던 주자들을 한꺼번에 잡을 수 있어요.` : `${c.why}. 그래서 인필드 플라이가 아니에요.` }); } },
  { id: 'u1-balk', role: 'U', level: 2, tag: '1루심', who: '1루 심판이 되어', title: '투수의 반칙, 보크를 찾아요', state: st([1, 0, 0], 0), user: { U: 1 }, calls: ['balk', 'none'], free: true, after: 1.5,
    rule: { name: '보크', text: '주자가 있을 때 투수가 주자를 속이는 동작을 하면 반칙이에요. 던지기를 시작했다가 멈추거나, 1루·3루로 던지는 시늉만 하면 보크예요. 주자는 모두 한 베이스씩 나아가요.' },
    text: '투수가 주자를 속이는지 지켜보세요. <b>던지다가 멈추거나, 1루로 던지는 척만 하면 보크</b>예요. 진짜로 던지면 괜찮아요.', goal: '투수의 발과 팔을 끝까지 봐요', askFor: ['balk'], o: { umpAt: { 1: [30.4, -5.2] } },
    look: (P) => [P.F[1].x, P.F[1].y, 1.25], fov: (P) => (P.ball.thrown && P.ball.k === 1 ? 40 : 15), slow: () => false,
    shots(P, { end }) { const s = P.log.find((e) => ['pitch', 'pickoff', 'fake', 'balk'].includes(e.k))?.t ?? 0, c = { cam: 'free', p: [...uv(12.2, 5.6), 1.45], l: [...uv(18.0, 0.2), 1.15], f: 30 }, m = Math.min(end, s + (this.c.a === 'pitch' ? 1.9 : 1.15)); return [{ ...c, t0: Math.max(0, s - 0.15), t1: m, v: 0.55 }, { ...c, t0: m, t1: m, hold: 0.9 }]; },
    rounds(s, r) { const C = shuffle([{ a: 'fake1', yes: true, why: '1루로 던지는 시늉만 했어요' }, { a: 'stop', yes: true, why: '던지기를 시작했다가 멈췄어요' }, { a: 'pick', why: '1루로 진짜 던졌어요' }, { a: 'pitch', why: '타자에게 끝까지 던졌어요' }, { a: 'fake2', why: '2루로는 시늉만 해도 괜찮아요' }], r); return C.map((c, i) => ({ c, state: st(c.a === 'fake2' ? [1, 1, 0] : [1, 0, 0], i % 3), pitch: { type: 'four', to: [0.1, 0.7], form: ['Pitch_A', 'Pitch_B', 'Pitch_C'][Math.floor(r() * 3)] }, short: `${i + 1}번째` })); },
    start(P, g) { const c = g.sit.c; P.hold = P.t + 4.4; if (c.a === 'fake1') P.pickoff(1, { fake: true }); else if (c.a === 'fake2') P.pickoff(2, { fake: true }); else if (c.a === 'pick') P.pickoff(1); else { P.pitch(g.sit.pitch); if (c.a === 'stop') P.later(0.62, () => P.balk('start')); } },
    judge(P, g) { const c = g.sit.c; return judgeCall(P, g, { truth: c.yes ? 'balk' : 'none', line: c.why, why: { fake1: '투수판을 밟은 채 <b>1루로 던지는 척만</b> 하고 던지지 않았어요. 주자를 속인 것이라 보크예요.', stop: '공을 던지려고 <b>움직이기 시작했다가 멈췄어요.</b> 한번 시작하면 끝까지 던져야 해요.', pick: '1루로 <b>진짜 공을 던졌어요.</b> 주자를 묶어 두는 견제는 반칙이 아니에요.', pitch: '멈추지 않고 타자에게 끝까지 던졌어요. 아무 문제가 없어요.', fake2: '1루와 3루는 시늉만 하면 보크지만, <b>2루로는 던지는 척만 해도 괜찮아요.</b>' }[c.a] }); } },
  { id: 'u0-home', role: 'U', level: 3, tag: '주심', who: '주심이 되어', title: '홈에서, 밟기만 해도 될까', state: st([1, 1, 1], 1), user: { U: 0 }, calls: ['out', 'safe'], base: 4,
    rule: { name: '포스와 태그 가려내기', text: '만루라면 3루 주자는 밀려서 꼭 홈으로 와야 해요. 이때는 포수가 홈을 밟고 공만 받으면 아웃이에요. 1루나 2루가 비어 있으면 밀리는 주자가 아니라서 반드시 태그해야 해요.' },
    text: '3루 주자가 홈으로 달려와요. <b>만루인지 먼저 확인</b>하세요. 만루면 홈을 밟기만 해도 아웃, 아니면 <b>태그</b>를 해야 아웃이에요.', goal: '주자가 어디에 있었는지 먼저 봐요', askFor: ['base4'],
    look: (P, g, ball) => (P.phase !== 'live' ? [...uv(9, 0), 1.0] : P.ball.thrown || P.races.length ? [0.25, 0.25, 0.4] : ball), fov: (P) => (P.phase !== 'live' ? 60 : 62),
    rounds(s, r) { const C = shuffle([{ b: [1, 1, 1], t: 'force' }, { b: [0, 1, 1], t: 'notag' }, { b: [0, 0, 1], t: 'tag' }, { b: [1, 0, 1], t: 'notag' }], r); return deals(4, (i, k) => { const c = C[i], o = { brave: { R3: true }, prefer: { R3: 3 }, noTag: c.t === 'notag' }, q = { ...s, seed: s.seed + k * 37 + 9, state: st(c.b, 1), o }, h = dealHit(q, { to: [1, 5, 3, 6, 4][Math.floor(r() * 5)], kind: 'ground', tries: 14, strict: true, test: (p) => { const x = p.races.find((e) => e.who === 'R3' && e.base === 4); return c.t === 'notag' ? x && !x.out && p.log.some((e) => e.k === 'bag' && e.base === 4 && e.t < x.footT - 0.12) : x?.out && x.footT - x.ballT < 1.2; } }, r); const p = h && dealTest(q, h, c); return p && { state: q.state, hit: h, o, c, trick: c.t === 'notag' ? 'notag' : null, short: c.b.every(Boolean) ? '만루' : '만루 아님' }; }); },
    judge: (P, g) => { const T = baseTruth('R3', 4)(P, g), c = g.sit.c; if (c.t === 'force') T.why = '만루였어요. 3루 주자는 <b>밀려서 꼭 홈으로 와야 하니까</b> 포수가 홈을 밟고 공을 잡기만 해도 아웃이에요.'; if (c.t === 'notag') T.why = `${where_(c.b)}라서 3루 주자는 꼭 뛰지 않아도 됐어요. 포수가 홈만 밟고 <b>태그를 하지 않아서</b> 세이프예요.`; if (c.t === 'tag') T.why = `${where_(c.b)}라서 태그가 필요했는데, 포수가 <b>발이 닿기 전에 태그</b>했어요.`; return judgeCall(P, g, T); } },
];
const where_ = (b) => { const L = [1, 2, 3].filter((k) => b[k - 1]); return '주자가 ' + L.map((k) => k + '루').join('·') + (L.length > 1 ? '에 있었던 상황이' : '에만 있었던 상황이'); };
import { ghost } from '../deal.js';
const dealTest = (q, h, c) => { const p = ghost({ ...q, hit: h }), x = p.races.find((e) => e.who === 'R3' && e.base === 4); return !!x && (c.t === 'notag' ? !x.out : x.out); };
export { outsOf, BAG, B };
