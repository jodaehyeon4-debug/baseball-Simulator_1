// 내야수가 되어: 포스 아웃과 태그 아웃을 몸으로 가르는 상황들
import { dealHit, dealWith, trial, ghost, outsOf, isOut, margin, shuffle } from '../deal.js';
import { judgeField, onlyB, firstCatch } from '../judge.js';
import { jo } from '../why.js';

const RULE = {
  force: { name: '포스 아웃', text: '뒤 주자에게 밀려서 꼭 다음 베이스로 가야 하는 주자는, 공을 가진 수비수가 그 베이스를 먼저 밟기만 해도 아웃이에요.' },
  first: { name: '타자는 꼭 1루로', text: '공을 치고 나면 타자는 1루로 달려야 해요. 타자보다 먼저 공이 1루에 오고 1루수가 베이스를 밟고 있으면 아웃이에요.' },
  tag: { name: '태그 아웃', text: '꼭 뛰지 않아도 되는 주자는 베이스를 밟는 것만으로는 아웃이 되지 않아요. 공을 쥔 손이나 글러브로 주자의 몸에 대야 해요.' },
  both: { name: '포스 아웃과 태그 아웃', text: '뒤에서 오는 주자나 타자에게 밀려서 꼭 다음 베이스로 가야 하는 주자는 베이스만 밟아도 아웃이에요. 스스로 더 가려는 주자는 공을 쥔 글러브로 몸에 태그해야 아웃이에요.' },
  ifly: { name: '인필드 플라이', text: '노아웃이나 원아웃에 주자가 1·2루 또는 만루일 때, 내야수가 쉽게 잡을 수 있는 뜬공이 나오면 심판이 인필드 플라이를 선언해요. 공을 잡든 놓치든 타자는 바로 아웃이에요.' },
  third: { name: '아웃 하나면 끝', text: '아웃이 이미 두 개라면 하나만 더 잡으면 공격이 끝나요. 이때는 가장 가깝고 확실한 곳에서 잡는 것이 좋아요.' },
};
const st = (bases, outs, o = {}) => ({ bases, outs, inning: 3, half: 'top', balls: 1, strikes: 1, score: { away: 1, home: 2 }, ...o });

export const INFIELD = [
  { id: 'ss-1b', role: 'SS', level: 1, tag: '유격수', title: '땅볼을 잡아 1루로', state: st([0, 0, 0], 0), user: { F: 6 }, rule: RULE.first,
    text: '주자가 아무도 없어요. 땅볼이 오면 잡아서 <b>타자보다 먼저</b> 1루로 공을 보내세요.', goal: '땅볼을 잡아서 1루로 던져요',
    deal: (s, r) => ({ hit: dealHit(s, { to: 6, kind: 'ground', test: (p) => outsOf(p) >= 1 }, r) }), judge: (P, g) => judgeField(P, g, { say: { best: { title: '1루에서 아웃!' } } }) },
  { id: 'ss-dp', role: 'SS', level: 1, tag: '유격수', title: '1루에 주자가 있을 때', state: st([1, 0, 0], 0), user: { F: 6 }, rule: RULE.force,
    text: '1루에 주자가 있어요. 타자가 땅볼을 치면 1루 주자는 <b>자리를 비워 주려고 반드시 2루로</b> 뛰어야 해요. 어디로 던지면 가장 좋을까요?', goal: '땅볼을 잡으면 어디로 던질지 미리 생각해요',
    deal: (s, r) => ({ hit: dealHit(s, { to: 6, kind: 'ground', test: (p) => outsOf(p) >= 2 }, r) }), judge: (P, g) => judgeField(P, g, { say: { dp: { title: '병살! 한 번에 두 명' }, ok: { title: (p) => (onlyB(p) ? '타자는 잡았지만 주자가 2루에 갔어요' : '앞 주자를 잡았어요'), why: (p) => (onlyB(p) ? '1루로 던져도 아웃이지만, 그사이 1루 주자가 2루까지 갔어요. 2루로 먼저 던지면 <b>1루 주자를 잡고, 이어서 타자까지</b> 노릴 수 있어요.' : null) } } }) },
  { id: 'ss-2out', role: 'SS', level: 1, tag: '유격수', title: '투아웃, 가장 확실한 곳', state: st([1, 0, 0], 2), user: { F: 6 }, rule: RULE.third,
    text: '아웃이 두 개, 주자는 1루예요. <b>하나만 더 잡으면</b> 공격이 끝나요. 가장 확실한 베이스를 골라 보세요.', goal: '하나만 더 잡으면 끝이에요',
    deal: (s, r) => ({ hit: dealHit(s, { to: 6, kind: 'ground', test: (p) => outsOf(p) >= 1 }, r) }), judge: (P, g) => judgeField(P, g, { say: { best: { title: '세 번째 아웃! 수비 끝' } } }) },
  { id: 'ss-2b', role: 'SS', level: 2, tag: '유격수', title: '2루 주자는 밀리지 않아요', state: st([0, 1, 0], 1), user: { F: 6 }, rule: RULE.tag,
    text: '주자가 2루에만 있어요. 1루가 비어 있어서 2루 주자는 <b>꼭 뛰지 않아도 돼요.</b> 이 주자를 3루에서 잡으려면 어떻게 해야 할까요?', goal: '2루 주자가 뛰는지 보고 던질 곳을 정해요',
    deal: (s, r) => ({ hit: dealHit(s, { to: 6, kind: 'ground', test: (p) => outsOf(p) >= 1 }, r) }), judge: (P, g) => judgeField(P, g, { say: { best: { title: '확실한 아웃을 골랐어요' } } }) },
  { id: 'ss-ifly', role: 'SS', level: 3, tag: '유격수', title: '높이 뜬 공과 두 주자', state: st([1, 1, 0], 0), user: { F: 6 }, rule: RULE.ifly,
    text: '노아웃에 1·2루예요. 내야에 높이 뜬 공이 와요. 주자들은 공이 잡힐 줄 알고 베이스에 붙어 있어요. <b>공을 일부러 떨어뜨리면</b> 두 명을 잡을 수 있을까요?', goal: '떨어질 곳으로 달려가서 공을 잡아요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [6], kind: 'pop', slack: [0.4, 9], ok: (t) => trial({ ...t, user: undefined }).ifly }, r) }),
    judge(P, g) { const got = P.log.some((e) => e.k === 'catch' && e.by === 6 && e.air), more = outsOf(P) >= 2; return { ok: true, stars: got || more ? 3 : 2, title: more ? '타자 아웃, 그리고 하나 더!' : got ? '타자 아웃! 인필드 플라이' : '놓쳐도 타자는 아웃이에요', why: got ? '공이 높이 뜨자 심판이 <b>“인필드 플라이, 타자 아웃!”</b>을 외쳤어요. 수비가 일부러 공을 떨어뜨려서 병살을 노리지 못하게 막는 규칙이에요. 그래서 잡든 놓치든 타자만 아웃이에요.' : '심판이 이미 <b>인필드 플라이</b>를 선언했기 때문에 공을 놓쳐도 타자는 아웃이에요. 주자는 뛰지 않아도 되니까 밀려서 잡히는 일도 없어요.' }; } },
  { id: '2b-pivot', role: '2B', level: 2, tag: '2루수', who: '2루수가 되어', title: '병살의 가운데', state: st([1, 0, 0], 1), user: { F: 4 }, rule: RULE.force,
    text: '유격수나 3루수에게 땅볼이 가요. 나는 <b>2루를 밟고 공을 받아서</b> 다시 1루로 던져야 해요. 두 번째 아웃은 내 손에 달려 있어요.', goal: '공이 왼쪽으로 가면 2루로 달려요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [6, 5], kind: 'ground', ok: (t) => { const p = trial({ ...t, user: undefined }); return outsOf(p) >= 2 && p.log.some((e) => e.k === 'throw' && e.by === 4); } }, r) }),
    judge(P, g) { const n = outsOf(P), at2 = P.log.find((e) => e.k === 'catch' && e.by === 4 && e.thrown), th = P.log.find((e) => e.k === 'throw' && e.by === 4), x = { race: P.races.some((r) => r.who === 'B' && r.ballT) ? { who: 'B', base: 1 } : null }; if (n >= 2) return { ok: true, stars: 3, title: '병살 완성!', why: '1루 주자는 2루를 밟기만 해서 <b>포스 아웃</b>, 타자는 1루에 공이 먼저 가서 아웃이에요. 2루에서 공을 받는 선수가 빨리 돌아서 던져야 두 명을 잡을 수 있어요.', ...x }; if (isOut(P, 'R1')) return { ok: true, stars: 2, title: '앞 주자를 잡았어요', why: th ? '1루 주자는 잡았지만 1루로 던진 공보다 <b>타자의 발이 빨랐어요.</b> 공을 받자마자 1루를 고르면 더 빨라요.' : '1루 주자는 포스 아웃이에요. 공을 받자마자 <b>1루로 던지면</b> 타자까지 잡을 수 있었어요.', ...x }; return { ok: false, stars: n ? 1 : 0, title: at2 ? '한 발 늦었어요' : '2루가 비어 있었어요', why: '공이 왼쪽으로 굴러가면 <b>2루수가 2루를 지켜야</b> 해요. 그래야 유격수나 3루수가 던질 곳이 생겨요.', ...x }; } },
  { id: '2b-choice', role: '2B', level: 2, tag: '2루수', who: '2루수가 되어', title: '밟을까, 태그할까', state: st([1, 0, 0], 0), user: { F: 4 }, rule: RULE.both, wait: 0.7, choiceQ: '2루에서 공을 받았어요. 주자가 와요!',
    text: '2루에서 공을 받아요. 달려오는 주자가 <b>밀려서 꼭 와야 하는지</b> 생각해 보세요. 밀려서 오면 베이스만 밟으면 되고, 아니면 몸에 태그해야 해요.', goal: '2루로 가서 공을 받아요',
    rounds(s, r, lv) {
      const F = () => { const q = { ...s, seed: s.seed + ((r() * 1e6) | 0), state: st([1, 0, 0], Math.floor(r() * 2)), o: { choice: true, react: { B: 0 } } }, hit = dealWith(q, { to: [6, 5], kind: 'ground', ok: (t) => { const p = trial({ ...t, user: undefined }), e = p.races.find((x) => x.who === 'R1' && x.out && x.base === 2); return e && e.footT - e.ballT > 0.35 && firstCatch(p) !== 4; } }, r); return { state: q.state, seed: q.seed, hit, o: q.o, kind: 'force', short: '땅볼' }; };
      const S = () => { for (let i = 0; i < 9; i++) { const q = { ...s, seed: s.seed + ((r() * 1e6) | 0), state: st([1, 0, 0], Math.floor(r() * 3)), pitch: { type: 'four', to: [r() * 0.3 - 0.1, 0.7 + r() * 0.3], steal: [1], jump: 0.2 + r() * 0.16, cover2: 4 }, o: { choice: true, cover2: 4, speed: { R1: 6.7 + r() * 0.5 } } }, p = ghost(q), m = margin(p, 'R1', 2); if (isOut(p, 'R1') && m > 0.48 && m < 0.85) return { state: q.state, seed: q.seed, pitch: q.pitch, o: q.o, kind: 'tag', short: '도루', steal: [1] }; } return null; };
      const D = () => { const q = { ...s, seed: s.seed + ((r() * 1e6) | 0), state: st([0, 0, 0], Math.floor(r() * 2)), o: { choice: true, send: { B: 2 }, speed: { B: 7.8 + r() * 0.5 } } }, hit = dealWith(q, { to: [7, 8], kind: 'gap', tries: 14, slack: [-0.4, 9], ok: (t) => { const p = trial({ ...t, user: undefined }), m = margin(p, 'B', 2); return isOut(p, 'B') && p.cov?.[2] === 4 && m > 0.5 && m < 1.5; } }, r); return hit ? { state: q.state, seed: q.seed, hit, o: q.o, kind: 'tag', short: '안타 뒤 2루까지' } : S(); };
      return shuffle([F(), S(), F(), D()].filter(Boolean), r);
    },
    judge(P, g) { const k = g.sit.kind, c = P.chose, id = k === 'force' || g.sit.steal ? 'R1' : 'B', o = isOut(P, id), nm = id === 'B' ? '타자' : '1루 주자', at = P.log.some((e) => e.k === 'choice'); if (!at) return { ok: false, stars: 0, head: '늦었어요', title: '2루에서 공을 받지 못했어요', line: '2루를 지키지 못했어요', why: '공이 2루로 올 것 같으면 <b>먼저 2루에 가</b> 있어야 해요.' }; const good = o && (k === 'force' ? c === 'step' : c === 'tag'); return { ok: good || o, stars: good ? 3 : o ? 2 : 0, head: o ? '아웃!' : '세이프', title: k === 'force' ? `${nm}는 밀려서 온 주자` : `${nm}는 밀리지 않은 주자`, line: k === 'force' ? (c === 'step' ? '밀려서 오는 주자라 밟기만 해도 아웃' : o ? '태그해도 되지만 밟는 것이 더 빨라요' : '밟기만 했어도 아웃이었어요') : c === 'tag' ? (o ? '밀리지 않은 주자라 태그해야 아웃' : '태그가 조금 늦었어요') : '밀리지 않은 주자는 밟아도 아웃이 아니에요', why: k === 'force' ? '타자가 1루로 오니까 1루 주자는 <b>2루로 꼭 가야</b> 해요. 이렇게 밀려서 가는 주자는 베이스를 밟고 공을 잡기만 해도 아웃이에요.' : (id === 'B' ? '타자는 1루까지만 꼭 가면 돼요. 2루는 <b>스스로 더 간 것</b>이라서 몸에 태그해야 아웃이에요.' : '도루는 <b>스스로 뛰는 것</b>이라서 밀린 것이 아니에요. 그래서 몸에 태그해야 아웃이에요.') }; },
    praise: '포스 아웃과 태그 아웃을 모두 구별했어요! <b>뒤에서 밀려오는 사람이 있는지</b>만 보면 돼요.' },
  { id: '3b-step', role: '3B', level: 2, tag: '3루수', who: '3루수가 되어', title: '내 베이스를 직접 밟기', state: st([1, 1, 0], 1), user: { F: 5 }, rule: RULE.force,
    text: '1루와 2루에 주자가 있어요. 땅볼이 나에게 오면 2루 주자는 <b>3루로 꼭 와야</b> 해요. 공을 잡은 내가 3루를 먼저 밟으면 어떻게 될까요?', goal: '공을 잡으면 어느 베이스가 가까운지 생각해요', stepOn: true,
    deal: (s, r) => ({ hit: dealWith(s, { to: [5], kind: 'ground', spray: [78, 87], ok: (t) => outsOf(trial({ ...t, user: undefined })) >= 2 }, r) }),
    judge: (P, g) => judgeField(P, g, { say: { dp: { title: '두 명을 한꺼번에!', why: (p) => (isOut(p, 'R2') ? '2루 주자는 뒤에서 밀려서 3루로 와야만 했어요. 그래서 <b>공을 들고 3루를 밟기만 해도</b> 아웃이고, 이어서 1루로 던져 타자까지 잡았어요.' : null) }, ok: { title: (p) => (onlyB(p) ? '타자만 잡았어요' : '앞 주자를 잡았어요') } } }) },
  { id: '1b-stretch', role: '1B', level: 1, tag: '1루수', who: '1루수가 되어', title: '발은 베이스, 팔은 쭉', state: st([0, 0, 0], 0), user: { F: 3 }, rule: RULE.first,
    text: '내야수가 땅볼을 잡으면 나에게 던져요. 1루로 달려가 <b>베이스를 밟은 채</b> 공을 받아야 해요. 베이스를 밟지 않으면 아웃이 아니에요.', goal: '땅볼이 나오면 1루로 달려가요',
    deal: (s, r) => ({ hit: dealWith(s, { to: [6, 5, 4], kind: 'ground', ok: (t) => { const p = trial({ ...t, user: undefined }), q = p.races.find((e) => e.who === 'B' && e.out); return q && q.footT - q.ballT < 1.0; } }, r) }),
    judge(P) { const o = P.log.find((e) => e.k === 'out' && e.who === 'B'), got = P.log.find((e) => e.k === 'catch' && e.by === 3), x = { race: P.races.some((r) => r.who === 'B' && r.ballT) ? { who: 'B', base: 1 } : null }; return o ? { ok: true, stars: 3, title: '1루에서 아웃!', why: '타자보다 먼저 <b>1루를 밟은 채로 공을 받았어요.</b> 타자는 1루로 꼭 가야 하는 주자라서 몸에 태그하지 않아도 아웃이에요.', ...x } : { ok: false, stars: got ? 1 : 0, title: got ? '타자의 발이 먼저였어요' : '1루가 비어 있었어요', why: got ? '공을 받았지만 타자가 먼저 1루를 밟았어요. 땅볼이 나오자마자 <b>베이스로 먼저 가 있으면</b> 내야수가 바로 던질 수 있어요.' : '1루수가 베이스에 없으면 내야수가 <b>던질 곳이 없어요.</b> 땅볼이 다른 선수에게 가면 1루부터 밟아요.', ...x }; } },
];
for (const s of INFIELD) s.who = s.role === 'SS' ? '유격수가 되어' : s.who;
export { RULE, ghost };
