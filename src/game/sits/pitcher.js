// 투수가 되어: 볼카운트를 앞서 가며 타자를 잡고, 주자를 묶어 두고, 1루를 커버한다.
import { BASE_KO, NAME } from '../../sim/base.js';
import { dealWith, trial, isOut, shuffle } from '../deal.js';
import { judgeField, onlyB, firstCatch } from '../judge.js';
import { RULE } from './infield.js';
import { jo, errorOf } from '../why.js';

const st = (bases, outs, o = {}) => ({ bases, outs, inning: 8, half: 'top', balls: 0, strikes: 0, score: { away: 2, home: 3 }, ...o });
export const P_RULE = {
  inning: { name: '이닝과 아웃', text: '수비하는 팀이 아웃을 세 개 잡으면 공격과 수비를 바꿔요. 삼진, 땅볼을 잡아 1루로 던지기, 뜬공을 잡기처럼 아웃을 만드는 방법은 여러 가지예요.' },
  pick: { name: '견제와 보크', text: '투수는 주자가 멀리 나와 있으면 베이스로 공을 던져 잡을 수 있어요. 이것이 견제예요. 하지만 1루나 3루로 던지는 척만 하고 던지지 않으면 보크가 되어 주자가 한 베이스씩 나아가요.' },
  cover: { name: '1루 커버', text: '1루수가 공을 잡으러 나가면 1루가 비어요. 그때는 투수가 달려가 1루를 밟고 공을 받아야 해요. 오른쪽으로 땅볼이 가면 투수는 무조건 1루로 뛰어요.' },
};
const wayOf = (P) => { const a = P.h.angle, B = P.runner('B'); return a > 20 ? '뜬공' : P.flyCaught || a > 6 && !B?.out ? '직선타' : '땅볼'; };          // 낮은 공이라도 땅에 닿기 전에 잡으면 직선타, 떠서 갔어도 땅에 닿은 뒤 잡아 1루로 던지면 땅볼
// 타자 하나하나가 어떻게 끝났는지. 끝나지 않았으면 null
export function batterEnd(P) {
  const a = P.state, B = P.runner('B'), n = P.outs - a.outs; if (P.dead === 'home_run') return { t: '홈런', s: '공이 담장을 넘어갔어요', bad: true }; if (P.dead === 'ground_rule_double') return { t: '인정 2루타', s: '공이 튀어서 담장을 넘었어요', bad: true }; if (P.dead === 'hbp') return { t: '몸에 맞는 공', s: '타자가 1루로 걸어 나가요', bad: true }; if (P.kind === 'ball' && a.balls === 3) return { t: '볼넷', s: '볼 네 개라서 1루로 걸어 나가요', bad: true };
  if (P.kind === 'strike' && a.strikes === 2 && !P.d3) return { t: '삼진!', s: P.truth.swung ? '헛스윙으로 스트라이크 세 개' : '지켜보다가 스트라이크 세 개', good: true }; if (P.d3) return B.out ? { t: '낫아웃, 1루에서 아웃', s: '떨어뜨린 공을 주워 1루로 던졌어요', good: true } : { t: '낫아웃으로 출루', s: '포수가 공을 놓쳐서 타자가 살았어요', bad: true }; if (!P.batted || P.dead === 'foul') return null;
  if (n >= 2) return { t: '병살!', s: '한 번에 두 명을 잡았어요', good: true }; if (B.out) return { t: wayOf(P) + ' 아웃', s: `${jo(NAME[P.touchBy] || '수비수', '이/가')} 잡았어요`, good: true }; if (n) return { t: '앞 주자 아웃', s: '타자는 1루에 살았어요', good: true }; const E = errorOf(P); if (E) return { t: '실책', s: E.how === 'drop' ? '수비수가 공을 떨어뜨렸어요' : '송구가 빗나갔어요', bad: true }; return { t: ['', '안타', '2루타', '3루타'][Math.min(3, Math.max(1, B.touched))], s: jo(wayOf(P), '이/가') + ' 빠져나갔어요', bad: true };
}
export function keepPitching(P, g) {
  const a = P.state, b = P.result?.state; if (!b) return null; const E = batterEnd(P), T = (g.log_ ||= []), th = !P.batted && P.log.find((e) => e.k === 'steal'), o = P.retired.includes('R1'), same = { state: { ...b }, order: g.sit.order ?? 0, lefty: g.sit.lefty };
  if (b.half !== a.half && !E) return null; if (P.pick) return { ...same, tv: false, say: o ? ['견제 아웃!', '주자가 돌아오기 전에 태그했어요'] : ['세이프', '주자가 놀라서 1루로 돌아갔어요'], good: o, pause: 1.3 };                    // 견제: 타석은 그대로 이어짐
  if (th && !E && P.kind) { const s = P.runner('R1'), w = P.kind === 'strike' ? '스트라이크' : '볼'; return { ...same, tv: false, say: o ? ['도루를 막았어요!', `공은 ${w}. 포수가 2루로 던져 잡았어요`] : s?.touched > 1 ? ['도루를 내줬어요', `공은 ${w}. 주자가 2루로 갔어요`] : [w, '주자가 뛰다가 돌아갔어요'], good: o, bad: !o && s?.touched > 1, pause: 1.6 }; }
  if (P.dead === 'balk') return { state: { ...b }, order: g.sit.order ?? 0, lefty: g.sit.lefty, say: ['보크', '던지다가 멈추면 주자가 한 베이스씩 가요'], bad: true, pause: 1.6 };
  if (E) { T.push({ n: T.length + 1, t: E.t, good: !!E.good, runs: P.result.runs || 0 }); g.seen = []; if (b.half !== a.half || T.length >= (g.top.batters || 7)) return null; const o = ((g.sit.order ?? 0) + 1) % 9; return { state: { ...b, balls: 0, strikes: 0 }, order: o, lefty: [2, 4, 7].includes(o), say: [E.t, E.s], good: E.good, bad: E.bad, pause: 1.7 }; }
  const c = P.p.swing, s = P.dead === 'foul' ? ['파울', a.strikes === 2 ? '투 스트라이크에서는 그대로예요' : '스트라이크 하나로 세요'] : P.kind === 'strike' ? (P.truth.swung ? ['헛스윙!', '타자가 속았어요'] : ['스트라이크', '존을 지났어요']) : ['볼', '존에서 벗어났어요']; return { state: { ...b }, order: g.sit.order ?? 0, lefty: g.sit.lefty, say: s, good: P.kind === 'strike', bad: P.kind === 'ball', pause: 1.15, c };
}
const R_ = (stars, title, why, x = {}) => ({ ok: stars >= 2, stars, title, why, ...x });
export function judgeInning(P, g) {
  const T = g.log_ || [], b = P.result.state, runs = T.reduce((s, x) => s + x.runs, 0), done = b.half !== P.state.half, table = T.map((x) => ({ name: x.n + '번째 타자', text: x.t + (x.runs ? ` · ${x.runs}점` : ''), ok: x.good })); g.log_ = [];
  if (!done) return R_(runs ? 0 : 1, '투수를 바꿔 줄 때가 됐어요', '타자를 많이 내보냈어요. 존의 <b>구석을 노리고 빠르기를 섞어서</b> 던지면 타자가 맞히기 어려워요.', { table }); return R_(runs === 0 ? 3 : runs === 1 ? 2 : 1, runs ? `${runs}점을 주고 막았어요` : '무실점! 이닝 끝', runs ? '아웃 세 개를 잡아서 수비가 끝났어요. 볼넷이나 가운데로 몰린 공을 줄이면 점수를 덜 줘요.' : '아웃 세 개를 잡아서 공격과 수비를 바꿔요. <b>한 점도 주지 않고</b> 막아 냈어요.', { table });
}
export const PITCHER = [
  { id: 'p-inning', role: 'P', level: 1, tag: '투수', who: '투수가 되어', title: '한 이닝을 막아요', state: st([0, 0, 0], 0), user: { F: 1, pitch: true }, rule: P_RULE.inning, order: 0, batters: 7, wait: 0.35,
    text: '존을 겨누고 <b>누르면 와인드업, 고리가 겹칠 때 떼면</b> 공이 날아가요. 아웃 세 개를 잡으면 이닝이 끝나요. 구석을 노리고 공을 섞어 던져 보세요.', goal: '던질 공을 고르고 존을 겨눠요', flow: keepPitching, judge: judgeInning },
  { id: 'p-pick', role: 'P', level: 2, tag: '투수', who: '투수가 되어', title: '주자가 멀리 나왔어요', state: st([1, 0, 0], 1), user: { F: 1, pitch: true }, rule: P_RULE.pick, pick: true, order: 5, wait: 0.35, steal: [1], jump: 0.12, bat: 'take', arms: ['four', 'slider'], o: { lead: { 1: 4.1 }, speed: { R1: 8.2 }, dance: { R1: { a: 0.9, far: 1.6, near: 1.1 } } },
    text: '1루 주자가 도루하려고 <b>베이스에서 몇 걸음씩 나왔다 들어갔다</b> 해요. 타자에게 던질지, 1루로 던져 잡을지, 던지는 척만 할지 골라 보세요.', goal: '주자가 베이스에서 멀어진 순간을 노려요',
    judge(P, g) { const o = isOut(P, 'R1'), x = { race: P.races.find((r) => r.who === 'R1' && r.ballT) ? { who: 'R1', base: 1 } : null }; if (P.dead === 'balk') return R_(0, '보크!', P.balkWhy === 'fake' ? '1루로 <b>던지는 척만</b> 하면 주자를 속인 것이라서 보크예요. 주자가 공짜로 2루에 갔어요. 견제할 때는 진짜로 던져야 해요.' : '던지기를 <b>시작했다가 멈춰서</b> 보크예요. 주자가 공짜로 2루에 갔어요.'); if (P.pick) return o ? R_(3, '견제로 아웃!', '주자가 돌아오기 전에 1루수가 <b>공을 쥔 글러브로 태그</b>했어요. 주자가 멀리 나와 있으면 견제가 아주 무서워요.', x) : R_(2, '주자를 묶어 두었어요', '아웃은 아니지만 주자가 깜짝 놀라 돌아갔어요. 주자가 <b>가장 멀리 나온 순간</b>에 던지면 잡을 수도 있어요.', x); return P.runner('R1').touched >= 2 ? R_(1, '2루를 빼앗겼어요', '주자가 멀리 나와 있을 때 타자에게 던지면 <b>도루하기가 쉬워져요.</b> 먼저 1루로 던져 묶어 두면 좋아요.') : R_(2, '포수가 도루를 막았어요', '포수가 던진 공이 먼저 와서 주자를 잡았어요. 그래도 <b>멀리 나온 주자는 견제로</b> 먼저 묶어 두는 것이 안전해요.'); } },
  { id: 'p-cover', role: 'P', level: 2, tag: '투수', who: '투수가 되어', title: '1루가 비었어요!', state: st([0, 0, 0], 1), user: { F: 1 }, rule: P_RULE.cover, o: { toss: true },
    text: '타자가 1루 쪽으로 땅볼을 쳐요. 1루수가 공을 잡으러 나가면 <b>1루를 지킬 사람이 없어요.</b> 투수가 달려가 1루를 밟고 공을 받아야 해요.', goal: '공이 1루 쪽으로 가면 1루로 달려요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [3], kind: 'ground', spray: [9, 26], slack: [-0.1, 2], ok: (t) => { const p = trial({ ...t, user: undefined }); return isOut(p, 'B') && p.log.some((e) => e.k === 'throw' && e.by === 3 && e.base === 1); } }, r) }),
    judge(P) { const o = P.log.find((e) => e.k === 'out' && e.who === 'B'), got = P.log.some((e) => e.k === 'catch' && e.by === 1 && e.thrown), x = { race: P.races.find((r) => r.who === 'B' && r.base === 1 && r.ballT) ? { who: 'B', base: 1 } : null }; return o ? R_(3, '1루 커버 성공!', '1루수가 자리를 비운 사이 <b>투수가 1루를 밟고 공을 받아서</b> 타자를 잡았어요. 투수도 공을 던지고 나면 수비수예요.', x) : got ? R_(1, '조금 늦었어요', '공은 받았지만 타자의 발이 먼저였어요. 공이 오른쪽으로 가는 것을 보면 <b>망설이지 말고 바로</b> 뛰어요.', x) : R_(0, '1루에 아무도 없었어요', '1루수가 공을 잡았지만 던질 곳이 없었어요. 오른쪽 땅볼이면 <b>투수가 1루로</b> 달려가야 해요.', x); } },
  { id: 'p-come', role: 'P', level: 2, tag: '투수', who: '투수가 되어', title: '나에게 온 땅볼', state: st([1, 0, 0], 1), user: { F: 1 }, rule: RULE.force,
    text: '던진 공을 타자가 받아쳐서 <b>나에게 바로 굴러와요.</b> 1루에 주자가 있고 원아웃이에요. 어디로 던지면 가장 좋을까요?', goal: '공을 잡으면 어디로 던질지 미리 생각해요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [1], kind: 'ground', slack: [0, 2], ok: (t) => [0, 7, 10].every((w) => { const p = trial({ ...t, user: undefined }, [], 1, w); return p.outs - p.state.outs >= 2 && firstCatch(p) === 1; }) }, r) }), judge: (P, g) => judgeField(P, g, { say: { dp: { title: '투수가 시작한 병살!' }, ok: { title: (p) => (onlyB(p) ? '타자는 잡았지만 주자가 2루에 갔어요' : '앞 주자를 잡았어요'), why: (p) => (onlyB(p) ? '타자는 1루에서 아웃이에요. 하지만 <b>2루로 먼저 던지면</b> 1루 주자를 잡고 타자까지 노릴 수 있어요.' : null) } } }) },
  { id: 'p-bunt', role: 'P', level: 3, tag: '투수', who: '투수가 되어', title: '번트를 막아라', state: st([1, 1, 0], 0), user: { F: 1 }, rule: RULE.force,
    text: '노아웃에 1·2루예요. 타자가 <b>번트로 주자를 보내려고</b> 해요. 공을 잡으면 3루로 던져 앞 주자를 잡을지, 1루로 던져 확실한 아웃을 잡을지 정해요.', goal: '번트가 나오면 앞으로 달려 나가요', clip: 'Swing_A', swing: 'Bunt', bunt: true,
    deal: (s, r) => ({ hit: dealWith(s, { to: [1], kind: 'bunt', slack: [-0.4, 3], ok: (t) => [0, 7].every((w) => { const p = trial({ ...t, user: undefined }, [], 1, w); return isOut(p, 'R2') && firstCatch(p) === 1; }) }, r) }),
    judge(P, g) { const r = judgeField(P, g, {}); if (isOut(P, 'R2') || P.retired.length > 1) return { ...r, ok: true, stars: 3, title: '번트를 막아 냈어요!', why: '주자가 1·2루라서 2루 주자는 <b>3루로 꼭 가야</b> 했어요. 3루를 밟고 공을 받기만 해도 포스 아웃이에요. 앞 주자가 잡혀서 번트는 실패예요.' }; if (isOut(P, 'R1')) return { ...r, ok: true, stars: 2, title: '1루 주자를 잡았어요', why: '2루에서 포스 아웃을 잡았지만 <b>앞 주자는 3루까지</b> 갔어요. 시간이 되면 3루로 던지는 것이 가장 좋아요.' }; if (isOut(P, 'B')) return { ...r, ok: true, stars: 2, title: '확실한 아웃 하나', why: '타자는 잡았지만 주자들이 2루와 3루로 갔어요. 공격 팀이 바라던 <b>희생번트</b>가 된 셈이에요. 공을 빨리 잡았다면 3루에서 앞 주자를 잡을 수 있어요.' }; return { ...r, ok: false }; } },
];
export { shuffle, BASE_KO };
