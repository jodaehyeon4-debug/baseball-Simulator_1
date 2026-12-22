// 내야수가 되어: 포스 아웃과 태그 아웃을 몸으로 가르는 상황들
import { dealHit, ghost, outsOf } from '../deal.js';
import { judgeField } from '../judge.js';

const RULE = {
  force: { name: '포스 아웃', text: '뒤 주자에게 밀려서 꼭 다음 베이스로 가야 하는 주자는, 공을 가진 수비수가 그 베이스를 먼저 밟기만 해도 아웃이에요.' },
  first: { name: '타자는 꼭 1루로', text: '공을 치고 나면 타자는 1루로 달려야 해요. 타자보다 먼저 공이 1루에 오고 1루수가 베이스를 밟고 있으면 아웃이에요.' },
  tag: { name: '태그 아웃', text: '꼭 뛰지 않아도 되는 주자는 베이스를 밟는 것만으로는 아웃이 되지 않아요. 공을 쥔 손이나 글러브로 주자의 몸에 대야 해요.' },
  third: { name: '아웃 하나면 끝', text: '아웃이 이미 두 개라면 하나만 더 잡으면 공격이 끝나요. 이때는 가장 가깝고 확실한 곳에서 잡는 것이 좋아요.' },
};
const st = (bases, outs, o = {}) => ({ bases, outs, inning: 3, half: 'top', balls: 1, strikes: 1, score: { away: 1, home: 2 }, ...o });

export const INFIELD = [
  { id: 'ss-1b', role: 'SS', level: 1, tag: '유격수', title: '땅볼을 잡아 1루로', state: st([0, 0, 0], 0), user: { F: 6 }, rule: RULE.first,
    text: '주자가 아무도 없어요. 땅볼이 오면 잡아서 <b>타자보다 먼저</b> 1루로 공을 보내세요.', goal: '땅볼을 잡아서 1루로 던져요',
    deal: (s, r) => ({ hit: dealHit(s, { to: 6, kind: 'ground', test: (p) => outsOf(p) >= 1 }, r) }), judge: (P, g) => judgeField(P, g, { say: { best: { title: '1루에서 아웃!' } } }) },
  { id: 'ss-dp', role: 'SS', level: 1, tag: '유격수', title: '1루에 주자가 있을 때', state: st([1, 0, 0], 0), user: { F: 6 }, rule: RULE.force,
    text: '1루에 주자가 있어요. 타자가 땅볼을 치면 1루 주자는 <b>자리를 비워 주려고 반드시 2루로</b> 뛰어야 해요. 어디로 던지면 가장 좋을까요?', goal: '땅볼을 잡으면 어디로 던질지 미리 생각해요',
    deal: (s, r) => ({ hit: dealHit(s, { to: 6, kind: 'ground', test: (p) => outsOf(p) >= 2 }, r) }), judge: (P, g) => judgeField(P, g, { say: { dp: { title: '병살! 한 번에 두 명' }, ok: { title: (p, x) => (x.pick?.k === 1 ? '타자는 잡았지만 주자가 2루에 갔어요' : '앞 주자를 잡았어요'), why: (p, x) => (x.pick?.k === 1 ? '1루로 던져도 아웃이지만, 그사이 1루 주자가 2루까지 갔어요. 2루로 먼저 던지면 <b>1루 주자를 잡고, 이어서 타자까지</b> 노릴 수 있어요.' : null) } } }) },
  { id: 'ss-2out', role: 'SS', level: 1, tag: '유격수', title: '투아웃, 가장 확실한 곳', state: st([1, 0, 0], 2), user: { F: 6 }, rule: RULE.third,
    text: '아웃이 두 개, 주자는 1루예요. <b>하나만 더 잡으면</b> 공격이 끝나요. 가장 확실한 베이스를 골라 보세요.', goal: '하나만 더 잡으면 끝이에요',
    deal: (s, r) => ({ hit: dealHit(s, { to: 6, kind: 'ground', test: (p) => outsOf(p) >= 1 }, r) }), judge: (P, g) => judgeField(P, g, { say: { best: { title: '세 번째 아웃! 수비 끝' } } }) },
  { id: 'ss-2b', role: 'SS', level: 2, tag: '유격수', title: '2루 주자는 밀리지 않아요', state: st([0, 1, 0], 1), user: { F: 6 }, rule: RULE.tag,
    text: '주자가 2루에만 있어요. 1루가 비어 있어서 2루 주자는 <b>꼭 뛰지 않아도 돼요.</b> 이 주자를 3루에서 잡으려면 어떻게 해야 할까요?', goal: '2루 주자가 뛰는지 보고 던질 곳을 정해요',
    deal: (s, r) => ({ hit: dealHit(s, { to: 6, kind: 'ground', test: (p) => outsOf(p) >= 1 }, r) }), judge: (P, g) => judgeField(P, g, { say: { best: { title: '확실한 아웃을 골랐어요' } } }) },
];
for (const s of INFIELD) s.who = s.role === 'SS' ? '유격수가 되어' : s.who;
export { RULE, ghost };
