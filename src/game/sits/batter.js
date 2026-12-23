// 타자가 되어: 볼카운트를 읽고, 휘두르거나 참고, 치고 나면 달린다.
import { rng, BASE_KO } from '../../sim/base.js';
import { outWhy, errorOf } from '../why.js';
import { shuffle } from '../deal.js';

const st = (bases, outs, o = {}) => ({ bases, outs, inning: 7, half: 'bottom', balls: 0, strikes: 0, score: { away: 3, home: 3 }, ...o });
const RULE = {
  bunt: { name: '희생번트', text: '방망이를 휘두르지 않고 공에 살짝 대어 천천히 굴리는 것이 번트예요. 타자는 아웃되더라도 그 사이에 주자가 다음 베이스로 갈 수 있어요. 투 스트라이크에서 번트를 댄 공이 파울이 되면 삼진 아웃이에요.' },
  sac: { name: '희생플라이', text: '노아웃이나 원아웃에 3루 주자가 있을 때 외야로 높고 깊은 뜬공을 치면, 공이 잡힌 다음 3루 주자가 홈으로 뛰어 점수를 낼 수 있어요. 타자는 아웃되지만 팀에는 한 점이 생겨요.' },
  d3: { name: '낫아웃', text: '세 번째 스트라이크를 포수가 잡지 못하고 놓치면 타자는 아직 아웃이 아니에요. 1루가 비어 있을 때, 또는 투아웃일 때는 1루로 뛸 수 있어요. 노아웃이나 원아웃에 1루에 주자가 있으면 뛸 수 없고 바로 아웃이에요.' },
  count: { name: '볼카운트', text: '홈플레이트 위, 무릎과 가슴 사이를 지나면 스트라이크, 벗어나면 볼이에요. 볼 네 개면 1루로 걸어 나가고(볼넷), 스트라이크 세 개면 아웃(삼진)이에요. 파울은 투 스트라이크까지만 스트라이크로 세요.' },
};
export const EASE = { early: '조금 빨랐어요', late: '조금 늦었어요', aim: '공에서 벗어났어요', under: '공 아래를 휘둘렀어요', over: '공 위를 휘둘렀어요' };
const hw = 0.2525, inZone = (r, m = 0.05) => [(r() - 0.5) * 2 * (hw - m), 0.5 + m + r() * (0.55 - 2 * m)], outZone = (r, a = 0.09, b = 0.24) => { const k = a + (b - a) * r(), q = Math.floor(r() * 4); return q === 0 ? [hw + k, 0.6 + r() * 0.4] : q === 1 ? [-hw - k, 0.6 + r() * 0.4] : q === 2 ? [(r() - 0.5) * 0.3, 1.09 + k] : [(r() - 0.5) * 0.3, 0.46 - k]; };
const TY = [['four', 'four', 'change'], ['four', 'four', 'slider', 'change', 'curve'], ['four', 'two', 'slider', 'curve', 'split', 'cutter', 'change']];
// 다음에 던질 공. 볼이 많으면 존으로, 스트라이크가 많으면 벗어나게
export function nextPitch(s, i, st_, lv) { const r = rng(s.seed * 31 + i * 7919 + 5); r(); const p = [0.68, 0.58, 0.5][lv] + st_.balls * 0.08 - st_.strikes * 0.12, z = r() < p, T = TY[lv], type = T[Math.floor(r() * T.length)]; const q = { type, to: z ? inZone(r, 0.04) : outZone(r), kmh: undefined, zone: z }; return i > 0 && r() < 0.012 ? { ...q, type: 'four', zone: false, hbp: true } : q; }                              // 아주 가끔은 몸 쪽으로 빠져 타자를 맞힘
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
  const B = P.runner('B'), n = g.at + 1, a = P.state, X = g.sit.also?.(P, g); if (X) return X; if (P.dead === 'home_run') return R_(3, '홈런!', '공이 담장을 넘어갔어요. 타자와 주자가 모두 <b>베이스를 차례로 밟고 홈으로</b> 들어와요.'); if (P.dead === 'ground_rule_double') return R_(3, '인정 2루타!', '공이 땅에 한 번 튄 다음 담장을 넘어갔어요. 이때는 홈런이 아니라 <b>두 베이스</b>를 가요.');
  if (P.dead === 'hbp') return R_(2, '몸에 맞는 공', '투수의 공에 몸이 맞으면 타자는 <b>1루로 걸어 나가요.</b> 다만 휘두르다가 맞으면 스트라이크예요.'); if (P.kind === 'ball' && a.balls === 3) return R_(3, '볼넷으로 나갔어요!', '볼 네 개를 골라냈어요. 안타를 치지 않아도 <b>참는 것만으로 1루에</b> 갈 수 있어요.');
  if (P.d3) return B.out ? R_(1, '낫아웃이었지만 1루에서 아웃', '헛스윙 삼진이라도 포수가 공을 잡지 못하면 1루로 뛸 수 있어요. 이번에는 <b>공이 먼저 1루에</b> 왔어요.') : R_(3, '삼진인데 살았어요!', '세 번째 스트라이크를 포수가 잡지 못하면 <b>아직 아웃이 아니에요.</b> 1루가 비어 있거나 투아웃이면 1루로 뛸 수 있어요. 이것이 낫아웃이에요.');
  if (P.kind === 'strike' || P.bunt && P.dead === 'foul') return P.bunt ? R_(0, '쓰리번트 아웃', '투 스트라이크에서 <b>번트를 댄 공이 파울</b>이 되면 삼진 아웃이에요. 그냥 친 파울과는 달라요.') : R_(P.truth?.swung ? 0 : 0, '삼진 아웃', P.truth?.swung ? '스트라이크 세 개가 되었어요. 마지막 공은 <b>헛스윙</b>이었어요. 공이 존으로 오는지 먼저 보고 휘둘러요.' : '스트라이크 세 개가 되었어요. 마지막 공은 존을 지나갔는데 <b>휘두르지 않았어요.</b> 투 스트라이크에서는 비슷하면 휘둘러야 해요.');
  const o = P.log.find((e) => e.k === 'out' && e.who === 'B'), runs = P.result?.runs || 0; if (B.out && o) return R_(runs ? 2 : 1, runs ? '아웃됐지만 한 점을 냈어요' : o.how === 'fly' ? '뜬공으로 아웃' : o.how === 'tag' ? `${BASE_KO[o.base] || '베이스'}에서 태그 아웃` : '1루에서 아웃', outWhy(P, o)); if (!B.out && !B.touched && P.outs >= 3) return R_(1, '앞 주자가 잡혀 공격이 끝났어요', '내가 1루를 밟기 전에 <b>세 번째 아웃</b>이 나왔어요. 다음 공격은 내 뒤의 타자부터 시작해요.'); const E = errorOf(P); if (E) return R_(3, '상대 실책으로 살았어요!', `수비수가 ${E.how === 'drop' ? '공을 떨어뜨려서' : '던진 공이 빗나가서'} <b>${BASE_KO[Math.max(1, B.touched)]}까지</b> 갔어요. 끝까지 힘껏 뛰었기 때문이에요. 이럴 때는 안타가 아니라 <b>실책</b>으로 적어요.` + (P.dead === 'overthrow' ? ' 송구가 경기장 밖으로 나가면 주자는 <b>두 베이스</b>를 더 갈 수 있어요.' : '')); return R_(3, ['', '안타!', '2루타!', '3루타!'][Math.min(3, B.touched)] || '살았어요!', `방망이에 맞은 공이 땅에 떨어지고, 공보다 먼저 <b>${BASE_KO[Math.max(1, B.touched)]}에</b> 닿았어요.` + (P.hitTr ? ` 타구의 빠르기는 시속 ${Math.round(P.h.speed * 3.6)}km였어요.` : ''));
}
export const BATTER = [
  { id: 'b-atbat', role: 'B', level: 1, tag: '타자', who: '타자가 되어', title: '내 타석, 볼카운트 싸움', state: st([0, 0, 0], 0), user: { R: 'B', bat: true }, rule: RULE.count, wait: 0.7,
    text: '투수가 공을 던져요. 공이 <b>흰 창 안으로 들어오면 휘두르고, 벗어나면 참아요.</b> 볼 네 개면 걸어 나가고, 스트라이크 세 개면 아웃이에요.', goal: '흰 창 안으로 들어오는 공만 휘둘러요',
    deal(s, r) { return { pitch: { type: 'four', to: inZone(r, 0.08) } }; }, flow: keepBatting, judge: judgeBat },
  { id: 'b-bunt', role: 'B', level: 2, tag: '타자', who: '타자가 되어', title: '주자를 2루로 보내요', state: st([1, 0, 0], 0), user: { R: 'B', bat: true }, rule: RULE.bunt, wait: 0.7, bunt: true, pitchAt: (n, b, g) => { const r = rng(g.top.seed * 29 + n * 997); r(); return { type: 'four', to: inZone(r, 0.09), kmh: 138 }; },
    text: '노아웃에 1루 주자가 있어요. 감독이 <b>번트</b> 사인을 냈어요. 번트 단추를 눌러 자세를 잡고, 공이 오는 길에 방망이를 대요. 공을 살살 굴려야 주자가 2루에 갈 수 있어요.', goal: '번트 자세를 잡고 공을 기다려요',
    deal(s, r) { return { pitch: { type: 'four', to: inZone(r, 0.1), kmh: 138 } }; }, flow: keepBatting, judge: judgeBat,
    also(P, g) { const R1 = P.runner('R1'), B = P.runner('B'), o = P.log.find((e) => e.k === 'out' && e.who === 'R1'); if (!P.batted || P.dead === 'foul') return null; if (!P.bunt) return null; if (P.flyCaught) return R_(0, '공이 떠서 바로 잡혔어요', '번트를 댄 공이 뜨면 <b>잡히는 순간 아웃</b>이에요. 공의 가운데보다 조금 위쪽을 맞혀 아래로 굴려요.'); if (o) return R_(1, '1루 주자가 2루에서 잡혔어요', '공이 투수나 포수 앞으로 <b>빠르게 굴러가면</b> 수비가 2루로 던질 수 있어요. 1루나 3루 선 쪽으로 천천히 굴리면 좋아요.'); if (R1.touched >= 2) return B.out ? R_(3, '희생번트 성공!', '타자는 1루에서 아웃됐지만 <b>주자를 2루로 보냈어요.</b> 이제 안타 하나면 점수를 낼 수 있어요. 나를 희생해서 팀을 돕는 번트예요.') : R_(3, '번트 안타!', '공이 느리게 굴러가서 주자는 2루에, <b>나는 1루에</b> 모두 살았어요. 번트로도 안타를 만들 수 있어요.'); return null; } },
  { id: 'b-sacfly', role: 'B', level: 2, tag: '타자', who: '타자가 되어', title: '높이 띄워 한 점', state: st([0, 0, 1], 1, { inning: 8 }), user: { R: 'B', bat: true }, rule: RULE.sac, wait: 0.7, lift: 13, power: 3, pitchAt: (n, b, g) => { const r = rng(g.top.seed * 23 + n * 991); r(); return b.balls < 2 || r() < 0.8 ? { type: r() < 0.7 ? 'four' : 'slider', to: [(r() - 0.5) * 0.3, 0.7 + r() * 0.25] } : undefined; },
    text: '원아웃에 <b>3루 주자</b>가 있어요. 안타가 아니어도 괜찮아요. 외야로 <b>높고 멀리</b> 띄우면 공이 잡힌 다음에 3루 주자가 홈으로 뛰어요. 공의 조금 아래쪽을 맞혀 보세요.', goal: '공의 아래쪽을 맞혀 높이 띄워요', o: { brave: { R3: true }, speed: { R3: 8.3 } },
    deal(s, r) { return { pitch: { type: 'four', to: [(r() - 0.5) * 0.24, 0.78 + r() * 0.14] } }; }, flow: keepBatting, judge: judgeBat,
    also(P) { const R3 = P.runner('R3'), B = P.runner('B'), o = P.log.find((e) => e.k === 'out' && e.who === 'R3'); if (!P.batted || P.dead) return null; if (R3.done && !R3.out && P.flyCaught) return R_(3, '희생플라이로 한 점!', '타자는 뜬공으로 아웃됐지만, 공이 잡힌 <b>다음에</b> 3루 주자가 출발해 홈에 들어왔어요. 아웃 하나와 한 점을 바꾼 셈이에요.'); if (R3.done && !R3.out) return R_(3, B.out ? '땅볼로도 한 점!' : '안타로 한 점!', B.out ? '1루에서 아웃되는 동안 <b>3루 주자가 홈에</b> 들어왔어요.' : '공이 땅에 떨어져서 <b>3루 주자가 여유 있게</b> 홈에 들어왔어요.'); if (o) return R_(1, '3루 주자가 홈에서 잡혔어요', '공이 얕으면 외야수가 홈으로 빨리 던질 수 있어요. <b>더 깊은 뜬공</b>이면 살 수 있어요.'); if (P.flyCaught) return R_(1, '뜬공이 얕았어요', '공은 떴지만 가까운 곳에서 잡혀서 3루 주자가 뛰지 못했어요. <b>외야 깊숙이</b> 보내야 해요.'); return null; } },
  { id: 'b-d3', role: 'B', level: 3, tag: '타자', who: '타자가 되어', title: '삼진인데 뛰라고?', state: st([0, 0, 0], 1, { balls: 1, strikes: 2 }), user: { R: 'B', bat: true }, rule: RULE.d3, wait: 0.5, third: true, ask: '헛스윙! 그런데 포수가 공을 놓쳤어요. 어떻게 할까요?',
    text: '헛스윙을 해서 <b>스트라이크 세 개</b>가 됐어요. 그런데 포수가 공을 놓치면 이야기가 달라져요. 언제 1루로 뛸 수 있는지 세 번 해 보세요.', goal: '1루에 주자가 있는지, 아웃이 몇 개인지 봐요',
    rounds(s, r) { const C = shuffle([{ b: [0, 0, 0], o: Math.floor(r() * 2), run: true, short: '1루가 비었을 때' }, { b: [1, 0, 0], o: Math.floor(r() * 2), run: false, short: '1루에 주자가 있을 때' }, { b: [1, 0, 0], o: 2, run: true, short: '투아웃일 때' }], r); return C.map((c, i) => ({ c, short: c.short, state: st(c.b, c.o, { balls: i, strikes: 2 }), pitch: { type: 'split', to: [0.08, 0.2], swing: { clip: 'Swing_A', miss: true }, pass: { dx: r() < 0.5 ? -0.75 : 0.75, sp: 0.3, lost: 0.7 } } })); },
    judge(P, g) { const c = g.sit.c, go = g.dec === 'go', B = P.runner('B'), n = ['노아웃', '원아웃', '투아웃'][P.state.outs], line = c.short + (c.run ? ': 뛸 수 있어요' : ': 바로 아웃이에요'); if (c.run) return go ? (!B.out ? R_(3, '1루에서 살았어요!', c.o === 2 ? '투아웃이면 <b>1루에 주자가 있어도</b> 뛸 수 있어요. 포수가 공을 주워 오기 전에 1루를 밟았어요.' : '포수가 세 번째 스트라이크를 놓쳤고 <b>1루가 비어 있어서</b> 뛸 수 있었어요. 삼진을 당하고도 살았어요.', { line }) : R_(2, '뛴 것은 맞았어요', '뛸 수 있는 상황이었는데 공이 조금 더 빨랐어요. <b>놓친 것을 보자마자</b> 뛰면 살 수 있어요.', { line })) : R_(0, '뛸 수 있었어요', `${n}이고 ${c.o === 2 ? '투아웃일 때는 1루에 주자가 있어도' : '1루가 비어 있어서'} <b>아직 아웃이 아니었어요.</b> 가만히 서 있으면 포수가 공을 주워 아웃을 시켜요.`, { line }); return go ? R_(0, '이미 아웃이었어요', `${n}에 <b>1루 주자가 있으면</b> 포수가 놓쳐도 타자는 바로 아웃이에요. 뛸 수 있게 하면 수비가 일부러 놓쳐 두 명을 잡을 수 있기 때문이에요.`, { line }) : R_(3, '바로 아웃이 맞아요', `${n}에 <b>1루 주자가 있어서</b> 낫아웃이 되지 않아요. 수비가 일부러 공을 놓쳐 병살을 노리는 것을 막으려는 규칙이에요.`, { line }); } },
];
