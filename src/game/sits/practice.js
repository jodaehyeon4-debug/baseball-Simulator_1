// 연습장: 정해진 판정 없이 마음껏 치고 던져 보는 곳. 고른 조건(opts)에 따라 공과 폼이 달라진다.
import { rng } from '../../sim/base.js';
import { PITCHES, PITCH_ORDER } from '../../play/pitches.js';
import { simulate, sampleAt } from '../../play/physics.js';
import { FORM } from '../../sim/pitching.js';
import { jo } from '../why.js';
import { pitchName } from '../arms.js';

const S2 = Math.SQRT1_2, st = (o = {}) => ({ bases: [0, 0, 0], outs: 0, inning: 1, half: 'bottom', balls: 0, strikes: 0, score: { away: 0, home: 0 }, ...o });
const FAST = ['four', 'two', 'cutter'], BEND = ['slider', 'curve', 'sweeper', 'slurve', 'kcurve'], SLOW = ['change', 'split', 'fork', 'kick', 'palm', 'knuckle', 'eephus'];
const R_ = (stars, title, why, x = {}) => ({ ok: stars >= 1, stars, title, why, ...x });

// ── 타격 ──
const HIT_OPT = [
  { id: 'ball', name: '던질 공', v: 'fast', L: [['fast', '직구만'], ['mix', '섞어서'], ['bend', '변화구만']] },
  { id: 'kmh', name: '빠르기', v: 0.88, L: [[0.72, '느리게'], [0.88, '보통'], [1, '프로처럼']] },
  { id: 'left', name: '타석', v: 0, L: [[0, '오른손 타자'], [1, '왼손 타자']] },
];
const throwBP = (s, i) => { const o = s.opt || {}, r = rng(s.seed * 17 + i * 101 + 3); r(); const T = o.ball === 'bend' ? [...BEND, ...SLOW.slice(0, 3)] : o.ball === 'mix' ? [...FAST, ...FAST, ...BEND, ...SLOW] : ['four', 'four', 'two', 'cutter'], type = T[Math.floor(r() * T.length)], w = s.derby ? 0.09 : 0.17; return { type, to: [(r() - 0.5) * 2 * w, (s.derby ? 0.66 : 0.6) + r() * (s.derby ? 0.2 : 0.34)], kmh: Math.round(PITCHES[type].kmh * (s.derby ? 0.8 : o.kmh || 0.88)), form: ['Pitch_C', 'Pitch_B', 'Pitch_Over'][s.seed % 3] }; };
const EASE = { early: ['조금 빨랐어요', '공이 오기를 조금 더 기다려요'], late: ['조금 늦었어요', '공이 손을 떠나면 바로 준비해요'], aim: ['방망이가 비켜 갔어요', '공이 오는 자리를 끝까지 봐요'], under: ['공 아래를 휘둘렀어요', '방망이를 조금 더 높게 대요'], over: ['공 위를 휘둘렀어요', '방망이를 조금 더 낮게 대요'] };
// 공 하나의 결과: 홈런·안타성·파울·헛스윙·지켜봄
function swingOf(P) {
  const D = P.drive, v = Math.round((P.h?.speed || 0) * 3.6); if (D?.hr) return { k: 'hr', d: D.d, v, say: [D.far ? '장외 홈런!' : '홈런!', `${D.sign ? '전광판을 맞혔어요! ' : ''}${Math.round(D.d)}m, 시속 ${v}km`], good: true };
  if (D && D.fair === 'fair') return { k: 'fair', d: D.d, v, say: [`${Math.round(D.d)}m`, D.d > 85 ? `담장 앞까지 날아갔어요 · 시속 ${v}km` : P.h.angle < 6 ? `땅볼이에요. 공의 아래쪽을 맞혀 봐요` : P.h.angle > 42 ? `높이 떴어요. 공의 가운데를 맞혀 봐요` : `잘 맞은 타구예요 · 시속 ${v}km`], good: D.d > 60 };
  if (D) return { k: 'foul', d: 0, v, say: ['파울', (EASE[P.contact?.why] || ['', '라인 밖으로 나갔어요'])[1]] }; if (P.truth?.swung) return { k: 'miss', d: 0, v: 0, say: EASE[P.contact?.why] || ['헛스윙', '공을 끝까지 봐요'], bad: true }; return { k: 'take', d: 0, v: 0, say: P.truth?.zone ? ['지켜봤어요', '칠 수 있는 공이었어요'] : ['잘 참았어요', '존을 벗어난 공이에요'], good: !P.truth?.zone };
}
const keepHitting = (P, g) => { const x = swingOf(P), n = g.at + 1; (g.bag ||= []).push(x); if (n >= g.top.balls) return null; return { state: st(), pitch: throwBP(g.top, n), say: x.say, good: x.good, bad: x.bad, pause: x.k === 'take' || x.k === 'miss' ? 1.25 : 1.5, tv: x.k === 'miss' || x.k === 'take' ? undefined : false }; };
function judgeHits(P, g) {
  const L = [...(g.bag || [])]; g.bag = []; const hr = L.filter((x) => x.k === 'hr'), fair = L.filter((x) => x.d > 0), far = Math.max(0, ...L.map((x) => x.d)), v = Math.max(0, ...L.map((x) => x.v)), n = g.top.balls, tot = Math.round(L.reduce((s, x) => s + (x.k === 'hr' ? x.d : 0), 0));
  const table = [{ name: '홈런', text: `${hr.length}개`, me: true }, { name: '앞으로 보낸 공', text: `${fair.length} / ${n}` }, { name: '가장 먼 타구', text: `${Math.round(far)}m` }, { name: '가장 빠른 타구', text: `시속 ${v}km` }]; const tip = L.filter((x) => x.k === 'miss' || x.k === 'foul').length > n / 2 ? '공이 투수의 손을 떠난 다음 <b>흰 고리가 좁아질 때</b> 맞춰 휘둘러 봐요.' : '방망이의 가운데로 <b>공의 조금 아래쪽</b>을 맞히면 공이 멀리 떠가요.';
  if (g.top.derby) return R_(hr.length >= 5 ? 3 : hr.length >= 2 ? 2 : hr.length ? 1 : 0, hr.length ? `홈런 ${hr.length}개, 모두 ${tot}m` : '아직 홈런이 없어요', tip, { table, best: hr.length, ok: true }); return R_(fair.length >= n * 0.6 ? 3 : fair.length >= n * 0.35 ? 2 : fair.length ? 1 : 0, `공 ${n}개 가운데 ${fair.length}개를 앞으로 보냈어요`, tip, { table, best: Math.round(far), ok: true });
}

// ── 투구 ──
export const ARMS = PITCH_ORDER;
const FORMS = ['Pitch_C', 'Pitch_B', 'Pitch_Over', 'Pitch_Side', 'Pitch_Sub'];
const THROW_OPT = [
  { id: 'form', name: '투구 폼', v: 'Pitch_C', L: FORMS.map((k) => [k, FORM[k].name]), info: (v) => FORM[v].say },
  { id: 'left', name: '던지는 손', v: 0, L: [[0, '오른손'], [1, '왼손']] },
  { id: 'bat', name: '타자', v: 0, L: [[0, '오른손 타자'], [1, '왼손 타자'], [2, '없음']] },
];
const cross = (tr, u = 0.3) => { let a = 0.05, b = Math.min(tr.end.t, 2); for (let i = 0; i < 26; i++) { const m = (a + b) / 2, q = sampleAt(tr, m); if ((q.x + q.y) * S2 - u > 0) a = m; else b = m; } const q = sampleAt(tr, b); return [(q.x - q.y) * S2, q.h]; };
// 회전이 없는 공과 견주어 얼마나 휘었나(cm). [투수가 볼 때 오른쪽 +, 위 +]
export function breakOf(P) { const c = cross(P.pitchTr), n = cross(simulate(P.pt.from, P.pt.v0, { maxT: 3.2 })); return [Math.round((n[0] - c[0]) * 100), Math.round((c[1] - n[1]) * 100)]; }
const SPOT = [[-0.17, 0.62], [0.17, 0.62], [0, 0.6], [-0.17, 0.94], [0.17, 0.94], [0, 0.98], [0, 0.78]], spotOf = (s, i) => { const r = rng(s.seed * 13 + i * 77 + 5); r(); const p = SPOT[Math.floor(r() * SPOT.length)]; return p; };
const where = ([x, h], left) => (h > 0.86 ? '높은 ' : h < 0.7 ? '낮은 ' : '가운데 ') + (Math.abs(x) < 0.08 ? '공' : (x > 0) !== !!left ? '바깥쪽' : '몸쪽');
function threwOf(P, g) { const c = [P.truth.x, P.truth.z], t = g.sit.spot, e = Math.hypot(c[0] - t[0], c[1] - t[1]) * 100, b = breakOf(P); return { type: P.p.type, kmh: P.pt.kmh, e, b, zone: P.truth.zone }; }
const bend = ([x, h]) => { const L = []; if (Math.abs(x) >= 6) L.push(`${x > 0 ? '오른쪽' : '왼쪽'}으로 ${Math.abs(x)}cm 휘고`); L.push(h >= 6 ? `회전 덕분에 ${h}cm 덜 떨어졌어요` : h <= -6 ? `${-h}cm 더 떨어졌어요` : '위아래로는 거의 그대로예요'); return L.join(', '); };
const keepThrowing = (P, g) => { const x = threwOf(P, g), n = g.at + 1; (g.bag ||= []).push(x); if (n >= g.top.balls) return null; const near = x.e < 9 ? '미트에 쏙!' : x.e < 20 ? '미트 가까이' : `미트에서 ${Math.round(x.e)}cm`; return { state: st(), spot: spotOf(g.top, n), say: [`${near} · ${x.kmh}km`, bend(x.b)], good: x.e < 20, bad: x.e > 34, pause: 2.6 }; };
function judgeThrows(P, g) {
  const L = [...(g.bag || [])]; g.bag = []; const e = L.reduce((s, x) => s + x.e, 0) / Math.max(1, L.length), hit = L.filter((x) => x.e < 20).length, T = {}; for (const x of L) (T[x.type] ||= []).push(x); const fast = Math.max(...L.map((x) => x.kmh));
  const table = [{ name: '제구', text: `미트에서 평균 ${Math.round(e)}cm`, me: true }, { name: '가장 빠른 공', text: `시속 ${fast}km` }, ...Object.entries(T).slice(0, 5).map(([k, v]) => ({ name: pitchName(k), text: `${v.length}개 · ${bend(v[0].b)}` }))];
  return R_(hit >= L.length * 0.7 ? 3 : hit >= L.length * 0.45 ? 2 : hit ? 1 : 0, `${L.length}개 가운데 ${hit}개를 미트 가까이 던졌어요`, '포수가 미트를 댄 곳에 던지는 힘을 <b>제구력</b>이라고 해요. 고리가 겹치는 순간에 손을 떼면 공이 겨눈 곳으로 가요.', { table, best: hit, ok: true });
}
export { bend, where };

export const PRACTICE = [
  { id: 'x-bat', role: 'X', level: 1, tag: '타격', who: '타격 연습장', title: '공 열 개를 쳐 봐요', state: st(), user: { R: 'B', bat: true }, o: { derby: true }, balls: 10, wait: 0.55, opts: HIT_OPT,
    text: '투수가 공을 열 개 던져요. <b>흰 창 안으로 들어오는 공</b>을 때맞춰 휘둘러요. 수비는 하지 않으니 마음껏 쳐도 돼요.', goal: '공이 오면 때맞춰 휘둘러요',
    deal: (s) => ({ pitch: throwBP(s, 0), lefty: !!s.opt?.left }), flow: keepHitting, judge: judgeHits },
  { id: 'x-derby', role: 'X', level: 2, tag: '홈런', who: '홈런 더비', title: '담장 너머로!', state: st(), user: { R: 'B', bat: true }, o: { derby: true }, balls: 10, wait: 0.55, derby: true, power: 5, lift: 9, opts: HIT_OPT.slice(2),
    text: '가운데로 오는 치기 좋은 공이 열 개 와요. 공의 <b>조금 아래쪽을 맞혀</b> 높이 띄우면 담장을 넘어가요. 몇 개나 넘길 수 있을까요?', goal: '담장을 넘겨 봐요',
    deal: (s) => ({ pitch: throwBP(s, 0), lefty: !!s.opt?.left }), flow: keepHitting, judge: judgeHits },
  { id: 'x-pitch', role: 'X', level: 1, tag: '투구', who: '투구 연습장', title: '구종 열여섯 가지', state: st({ half: 'top' }), user: { F: 1, pitch: true }, balls: 12, wait: 0.3, bat: 'take', arms: ARMS, free: true, opts: THROW_OPT,
    text: '포수가 미트를 대면 그곳을 겨누고 던져요. <b>구종마다 공이 어떻게 휘는지</b> 하나씩 던져 보세요. 던지고 나면 공이 지나온 길을 다시 보여 줘요.', goal: '던질 공을 고르고 미트를 겨눠요',
    deal: (s) => { const o = s.opt || {}; return { spot: spotOf(s, 0), form: o.form || 'Pitch_C', leftP: !!o.left, batter: o.bat !== 2, lefty: o.bat === 1, o: { form: o.form || 'Pitch_C', lefty: o.left ? { 1: true } : undefined } }; }, flow: keepThrowing, judge: judgeThrows },
];
