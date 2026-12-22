// 외야수가 되어: 뜬공 잡기, 태그업 주자와 겨루기, 안타 뒤에 어디로 던질지, 돌아가지 못한 주자 잡기
import { dealWith, trial, outsOf, isOut, shuffle } from '../deal.js';
import { NAME, BASE_KO } from '../../sim/base.js';
import { jo } from '../why.js';

const st = (bases, outs, o = {}) => ({ bases, outs, inning: 7, half: 'top', balls: 2, strikes: 1, score: { away: 2, home: 3 }, ...o });
export const O_RULE = {
  fly: { name: '뜬공 아웃', text: '타자가 친 공을 땅에 닿기 전에 잡으면 타자는 바로 아웃이에요. 한 번이라도 땅에 튀면 안타가 될 수 있어요.' },
  tagup: { name: '태그업', text: '뜬공이 잡히면 주자는 원래 있던 베이스를 밟고 있다가 공이 잡힌 뒤에 다음 베이스로 뛸 수 있어요. 밀려서 가는 것이 아니라서 태그해야 아웃이에요.' },
  back: { name: '돌아가야 하는 주자', text: '뜬공이 잡혔는데 주자가 이미 뛰어 나갔다면 원래 베이스로 돌아가야 해요. 돌아오기 전에 그 베이스를 밟고 공을 받으면 주자도 아웃이에요.' },
  hold: { name: '한 베이스를 막기', text: '외야수가 어디로 던지느냐에 따라 주자가 몇 베이스를 가는지가 달라져요. 잡을 수 없는 앞 주자보다 다음 주자를 묶는 것이 나을 때도 있어요.' },
};
const R_ = (stars, title, why, x = {}) => ({ ok: stars >= 2, stars, title, why, ...x }), race = (P, id, b) => (P.races.some((r) => r.who === id && r.base === b && r.ballT) ? { race: { who: id, base: b } } : {});
export const OUTFIELD = [
  { id: 'cf-fly', role: 'CF', level: 1, tag: '중견수', who: '중견수가 되어', title: '땅에 닿기 전에 잡아요', state: st([0, 0, 0], 0), user: { F: 8 }, rule: O_RULE.fly, order: 6,
    text: '멀리 뜬 공이 와요. <b>떨어질 곳으로 먼저 달려가</b> 기다려요. 땅에 닿기 전에 잡으면 타자는 바로 아웃이에요.', goal: '공이 뜨면 떨어질 곳으로 달려가요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [8], kind: 'fly', slack: [0.5, 9], ok: (t) => trial({ ...t, user: undefined }).flyCaught }, r) }),
    judge(P) { const c = P.log.find((e) => e.k === 'catch' && e.air), first = P.log.find((e) => e.k === 'catch'); return c?.by === 8 ? R_(3, '뜬공 아웃!', '공이 땅에 닿기 전에 잡았어요. <b>타자는 1루에 갔더라도 아웃</b>이에요. 뜬공은 소리가 나자마자 떨어질 곳으로 먼저 가는 것이 비결이에요.') : c ? R_(2, '동료가 잡았어요', '다른 외야수가 대신 잡았어요. 뜬공은 땅에 닿기 전에 누가 잡아도 아웃이에요.') : R_(0, '공이 땅에 떨어졌어요', `공이 땅에 먼저 닿아서 ${first ? '' : '아직 '}<b>안타</b>가 되었어요. 바닥의 동그라미가 떨어질 곳이에요. 동그라미 안에 먼저 들어가서 기다려요.`); } },
  { id: 'cf-tagup', role: 'CF', level: 3, tag: '중견수', who: '중견수가 되어', title: '홈으로 뛰는 주자를 막아라', state: st([0, 0, 1], 1), user: { F: 8 }, rule: O_RULE.tagup, o: { brave: { R3: true } }, order: 2,
    text: '3루에 주자가 있고 원아웃이에요. 뜬공을 잡으면 타자는 아웃이지만, 3루 주자가 <b>베이스를 밟고 기다렸다가 홈으로</b> 뛰어요. 잡고 나서 바로 던져요!', goal: '뜬공을 잡고 바로 홈으로 던져요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [8], kind: 'shallow', slack: [0.4, 9], ok: (t) => { return [0, 9].every((w) => { const p = trial({ ...t, user: undefined, o: { ...t.o, delay: 0.42, delayBy: 8 } }, [], 1, w); return p.flyCaught && isOut(p, 'R3'); }); } }, r) }),
    judge(P) { const x = race(P, 'R3', 4), c = P.log.find((e) => e.k === 'catch' && e.air); if (isOut(P, 'R3') && !c) return R_(2, '홈에서 아웃!', '공이 먼저 땅에 닿아서 타자는 살았지만, 홈으로 던져 3루 주자를 잡았어요. 땅에 닿기 전에 잡았다면 <b>두 명</b>을 잡을 수 있었어요.', x); if (isOut(P, 'R3')) return R_(3, '홈에서 아웃! 병살이에요', '뜬공을 잡아서 하나, 홈으로 던져서 또 하나! 3루 주자는 공이 잡힌 뒤에 스스로 뛴 것이라서 <b>포수가 몸에 태그</b>해야 아웃이에요.', x); if (!c) return R_(0, '공을 놓쳤어요', '공이 땅에 닿으면 안타가 되고 3루 주자도 그냥 들어와요. 먼저 <b>확실하게 잡는 것</b>이 가장 중요해요.', x); return R_(1, '3루 주자가 들어왔어요', '타자는 아웃이지만 3루 주자가 홈을 밟아서 한 점을 주었어요. 이것을 <b>희생플라이</b>라고 해요. 잡자마자 바로 홈을 고르면 잡을 수 있어요.', x); } },
  { id: 'lf-home', role: 'LF', level: 2, tag: '좌익수', who: '좌익수가 되어', title: '안타! 2루 주자가 홈으로', state: st([0, 1, 0], 1), user: { F: 7 }, rule: O_RULE.hold, o: { send: { R2: 4 } }, order: 4,
    text: '2루에 주자가 있는데 내 앞으로 안타가 와요. 주자는 <b>홈까지 달릴 거예요.</b> 공을 잡으면 어디로 던질까요?', goal: '앞으로 달려 나가서 공을 잡아요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [7], kind: 'single', slack: [-0.4, 9], ok: (t) => { const p = trial({ ...t, user: undefined, o: { ...t.o, prefer: { R2: 3 }, delay: 0.3, delayBy: 7 } }); return isOut(p, 'R2'); } }, r) }),
    judge(P) { const x = race(P, 'R2', 4), k = P.lastPick?.k; if (isOut(P, 'R2')) return R_(3, '홈에서 아웃!', '공이 주자보다 먼저 홈에 왔어요. 2루 주자는 밀려서 온 것이 아니라서 <b>포수가 태그</b>해서 잡았어요. 빨리 달려 나가 잡을수록 던질 시간이 생겨요.', x); if (outsOf(P)) return R_(2, '타자를 잡았어요', '2루 주자는 들어왔지만 더 가려던 타자를 잡았어요.', x); return R_(1, k === 4 ? '한 발 늦었어요' : '2루 주자가 들어왔어요', k === 4 ? '홈으로 잘 골랐지만 주자가 먼저 들어왔어요. 공을 기다리지 말고 <b>앞으로 달려 나가며</b> 잡으면 더 빨라요.' : `${k ? jo(BASE_KO[k], '으로/로') + ' 던지는 동안' : '망설이는 동안'} 2루 주자가 홈에 들어왔어요. <b>점수를 막는 것이 먼저</b>라면 홈으로 던져요.`, x); } },
  { id: 'rf-back', role: 'RF', level: 3, tag: '우익수', who: '우익수가 되어', title: '너무 일찍 뛴 주자', state: st([1, 0, 0], 1), user: { F: 9 }, rule: O_RULE.back, order: 1, o: { dash: 'R1' },
    text: '1루 주자가 안타인 줄 알고 <b>공이 잡히기도 전에</b> 2루로 뛰었어요. 뜬공을 잡으면 이 주자는 어떻게 될까요? 어디로 던질지 생각해요.', goal: '뜬공을 잡고 주자가 어디에 있는지 봐요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [9], kind: 'shallow', slack: [0.3, 9], ok: (t) => { return [0, 9].every((w) => { const p = trial({ ...t, user: undefined, o: { ...t.o, delay: 0.3, delayBy: 9 } }, [], 1, w); return p.flyCaught && isOut(p, 'R1'); }); } }, r) }),
    judge(P) { const x = race(P, 'R1', 1), c = P.log.find((e) => e.k === 'catch' && e.air), k = P.lastPick?.k; if (isOut(P, 'R1')) return R_(3, '돌아오지 못한 주자도 아웃!', '뜬공이 잡히면 주자는 <b>원래 있던 1루로 돌아가야</b> 해요. 돌아오기 전에 1루를 밟고 공을 받았으니 태그하지 않아도 아웃이에요.', x); if (!c) return R_(0, '공을 놓쳤어요', '공을 놓치면 안타가 되고 1루 주자는 돌아올 필요가 없어요. 먼저 <b>공을 잡아야</b> 두 번째 아웃도 생겨요.', x); return R_(1, k === 1 ? '주자가 먼저 돌아왔어요' : '1루로 던졌다면', k === 1 ? '1루를 잘 골랐지만 주자가 먼저 돌아왔어요. 잡자마자 던지면 잡을 수 있어요.' : '타자는 아웃이에요. 그런데 1루 주자는 <b>1루로 돌아가야</b> 해서, 그 전에 1루로 던졌다면 두 명을 잡을 수 있었어요.', x); } },
];
export { NAME, shuffle };
