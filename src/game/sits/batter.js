// 타자가 되어: 볼카운트를 읽고, 휘두르거나 참고, 치고 나면 달린다.
import { rng, BASE_KO } from '../../sim/base.js';
import { outWhy } from '../why.js';

const st = (bases, outs, o = {}) => ({ bases, outs, inning: 7, half: 'bottom', balls: 0, strikes: 0, score: { away: 3, home: 3 }, ...o });
const RULE = {
  count: { name: '볼카운트', text: '홈플레이트 위, 무릎과 가슴 사이를 지나면 스트라이크, 벗어나면 볼이에요. 볼 네 개면 1루로 걸어 나가고(볼넷), 스트라이크 세 개면 아웃(삼진)이에요. 파울은 투 스트라이크까지만 스트라이크로 세요.' },
};
const EASE = { early: '조금 빨랐어요', late: '조금 늦었어요', aim: '공에서 벗어났어요', under: '공 아래를 휘둘렀어요', over: '공 위를 휘둘렀어요' };
const hw = 0.2525, inZone = (r, m = 0.05) => [(r() - 0.5) * 2 * (hw - m), 0.5 + m + r() * (0.55 - 2 * m)], outZone = (r, a = 0.09, b = 0.24) => { const k = a + (b - a) * r(), q = Math.floor(r() * 4); return q === 0 ? [hw + k, 0.6 + r() * 0.4] : q === 1 ? [-hw - k, 0.6 + r() * 0.4] : q === 2 ? [(r() - 0.5) * 0.3, 1.09 + k] : [(r() - 0.5) * 0.3, 0.46 - k]; };
const TY = [['four', 'four', 'change'], ['four', 'four', 'slider', 'change', 'curve'], ['four', 'two', 'slider', 'curve', 'split', 'cutter', 'change']];
// 다음에 던질 공. 볼이 많으면 존으로, 스트라이크가 많으면 벗어나게
export function nextPitch(s, i, st_, lv) { const r = rng(s.seed * 31 + i * 7919 + 5); r(); const p = [0.68, 0.58, 0.5][lv] + st_.balls * 0.08 - st_.strikes * 0.12, z = r() < p, T = TY[lv], type = T[Math.floor(r() * T.length)]; return { type, to: z ? inZone(r, 0.04) : outZone(r), kmh: undefined, zone: z }; }
// 공 하나가 끝났을 때의 말
export function pitchSay(P) {
  const k = P.kind, c = P.contact, T = P.truth, st_ = P.state; if (P.dead === 'foul') return P.bunt && st_.strikes === 2 ? null : [c?.why ? EASE[c.why] || '파울' : '파울', st_.strikes === 2 ? '투 스트라이크에서는 파울을 쳐도 그대로예요' : '파울은 스트라이크 하나로 세요'];
  if (k === 'strike') return T?.swung ? ['헛스윙', EASE[c?.why] || '방망이에 맞지 않았어요'] : ['스트라이크', '존을 지난 공이에요']; if (k === 'ball') return ['볼', '존을 벗어난 공을 잘 참았어요']; return null;
}
// 타석 이어 가기: 타석이 끝나지 않았으면 다음 공
export function keepBatting(P, g) {
  const R = P.result, a = P.state, b = R?.state; if (!b || (P.batted && P.dead !== 'foul') || P.dead === 'hbp' || P.d3 || P.kind === 'ball' && a.balls === 3 || P.outs > a.outs || b.half !== a.half) return null; const say = pitchSay(P), n = g.at + 1, good = P.kind === 'ball'; return { state: { ...b }, pitch: g.top.pitchAt?.(n, b, g) || nextPitch(g.top, n, b, g.level), say, good, bad: P.kind === 'strike' && P.truth?.swung, pause: P.dead === 'foul' ? 0.9 : 1.35 };
}
const R_ = (stars, title, why, x = {}) => ({ ok: stars >= 2, stars, title, why, ...x });
export function judgeBat(P, g) {
  const B = P.runner('B'), n = g.at + 1, a = P.state; if (P.dead === 'home_run') return R_(3, '홈런!', '공이 담장을 넘어갔어요. 타자와 주자가 모두 <b>베이스를 차례로 밟고 홈으로</b> 들어와요.'); if (P.dead === 'ground_rule_double') return R_(3, '인정 2루타!', '공이 땅에 한 번 튄 다음 담장을 넘어갔어요. 이때는 홈런이 아니라 <b>두 베이스</b>를 가요.');
  if (P.dead === 'hbp') return R_(2, '몸에 맞는 공', '투수의 공에 몸이 맞으면 타자는 <b>1루로 걸어 나가요.</b> 다만 휘두르다가 맞으면 스트라이크예요.'); if (P.kind === 'ball' && a.balls === 3) return R_(3, '볼넷으로 나갔어요!', '볼 네 개를 골라냈어요. 안타를 치지 않아도 <b>참는 것만으로 1루에</b> 갈 수 있어요.');
  if (P.d3) return B.out ? R_(1, '낫아웃이었지만 1루에서 아웃', '헛스윙 삼진이라도 포수가 공을 잡지 못하면 1루로 뛸 수 있어요. 이번에는 <b>공이 먼저 1루에</b> 왔어요.') : R_(3, '삼진인데 살았어요!', '세 번째 스트라이크를 포수가 잡지 못하면 <b>아직 아웃이 아니에요.</b> 1루가 비어 있거나 투아웃이면 1루로 뛸 수 있어요. 이것이 낫아웃이에요.');
  if (P.kind === 'strike' || P.bunt && P.dead === 'foul') return P.bunt ? R_(0, '쓰리번트 아웃', '투 스트라이크에서 <b>번트를 댄 공이 파울</b>이 되면 삼진 아웃이에요. 그냥 친 파울과는 달라요.') : R_(P.truth?.swung ? 0 : 0, '삼진 아웃', P.truth?.swung ? '스트라이크 세 개가 되었어요. 마지막 공은 <b>헛스윙</b>이었어요. 공이 존으로 오는지 먼저 보고 휘둘러요.' : '스트라이크 세 개가 되었어요. 마지막 공은 존을 지나갔는데 <b>휘두르지 않았어요.</b> 투 스트라이크에서는 비슷하면 휘둘러야 해요.');
  const o = P.log.find((e) => e.k === 'out' && e.who === 'B'), runs = P.result?.runs || 0; if (B.out && o) return R_(runs ? 2 : 1, runs ? '아웃됐지만 한 점을 냈어요' : o.how === 'fly' ? '뜬공으로 아웃' : o.how === 'tag' ? `${BASE_KO[o.base] || '베이스'}에서 태그 아웃` : '1루에서 아웃', outWhy(P, o)); return R_(3, ['', '안타!', '2루타!', '3루타!'][Math.min(3, B.touched)] || '살았어요!', `방망이에 맞은 공이 땅에 떨어지고, 공보다 먼저 <b>${BASE_KO[Math.max(1, B.touched)]}에</b> 닿았어요.` + (P.hitTr ? ` 타구의 빠르기는 시속 ${Math.round(P.h.speed * 3.6)}km였어요.` : ''));
}
export const BATTER = [
  { id: 'b-atbat', role: 'B', level: 1, tag: '타자', who: '타자가 되어', title: '내 타석, 볼카운트 싸움', state: st([0, 0, 0], 0), user: { R: 'B', bat: true }, rule: RULE.count, wait: 0.7,
    text: '투수가 공을 던져요. 공이 <b>흰 창 안으로 들어오면 휘두르고, 벗어나면 참아요.</b> 볼 네 개면 걸어 나가고, 스트라이크 세 개면 아웃이에요.', goal: '창 안으로 오는 공만 휘둘러요',
    deal(s, r) { return { pitch: { type: 'four', to: inZone(r, 0.08) } }; }, flow: keepBatting, judge: judgeBat },
];
