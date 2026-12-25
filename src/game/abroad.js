// 커리어 모드의 해외 진출: 포스팅과 해외 FA, 바다 건너 구단과의 협상, 새 리그에서의 시작, 국내 복귀.
// 규정: 1군 일곱 시즌을 채우면 구단의 허락을 받아 포스팅을 신청할 수 있고(협상 기간 30일), 여덟 시즌을 채워 FA가 되면 허락 없이 떠날 수 있다.
// 포스팅으로 떠난 선수는 원래 구단으로 돌아오고, 네 시즌을 더 뛰어야 다시 FA가 된다.
import { CLUBS, clubsOf, groupOf, newTable } from './league.js';
import { R, isArm, ovr, plan, laurels, won } from './career.js';
import { AGAIN, FA, STOPS, bound, declare, offer, other, winterTalk } from './front.js';
import { newRace } from './race.js';
import { cheer } from './honor.js';
import { add, lineOf } from './stats.js';
import { LAND, cash, fee, landOf, levelOf } from './world.js';
import { jo } from './why.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), tidy = (v) => Math.round(v / 500) * 500, next = (C, q) => C.Q.splice(1, 0, q), trust = (C, n) => { C.trust = clamp(C.trust + n, 0, 100); };
export const POSTING = 7 * 12;                                                     // 1군 일곱 시즌(보름 열두 번이 한 시즌)
const best = (C) => Math.max(ovr(C), C.two && !C.two.off ? other(C, ovr) : 0), lastWar = (C) => (C.hist.at(-1)?.war || 0) + Math.max(0, C.two?.hist.at(-1)?.war || 0);
const free = (C) => C.serv >= (C.faAt ?? FA);
const left = (n) => `${Math.floor(n / STOPS) ? `${Math.floor(n / STOPS)}시즌` : ''}${Math.floor(n / STOPS) && n % STOPS ? '과 ' : ''}${n % STOPS ? `보름 ${n % STOPS}번` : ''}`;

// ── ‘진로’에 나오는 일 ──
export function seaWays(C, post) {
  const need = POSTING - C.serv; if (C.land) return [{ id: 'home', t: '한국으로 돌아가기', s: C.from?.how === 'post' ? `포스팅으로 떠난 선수는 ${jo(CLUBS[C.from.club].short, '으로/로')} 돌아가요. 네 시즌을 더 뛰면 FA가 돼요.${bound(C) ? ' 남은 계약의 돈은 받지 못해요.' : ''}` : `KBO 리그의 여러 구단과 이야기할 수 있어요.${bound(C) ? ' 남은 계약의 돈은 받지 못해요.' : ''}`, go: '돌아가기', sure: '정말 돌아가기', no: post || (C.stop ? '시즌이 끝난 겨울에 할 수 있어요' : null) }];
  return [{ id: 'sea', t: '해외 진출', s: free(C) ? 'FA가 되었으니 구단의 허락 없이도 나갈 수 있어요. 바다 건너의 야구는 훨씬 어려워요.' : '1군 일곱 시즌을 채우면 구단의 허락을 받아 메이저리그에 포스팅을 신청할 수 있어요. 여덟 시즌을 채워 FA가 되면 일본에도 갈 수 있어요.', opts: free(C) ? [['mlb', '메이저리그'], ['npb', '일본 프로야구']] : [['mlb', '포스팅 신청하기']], no: post || (need > 0 ? `1군 ${left(need)}이 남았어요` : C.stop ? '시즌이 끝난 겨울에 할 수 있어요' : bound(C) ? `${C.deal.end - C.year}년 더 뛰기로 계약했어요` : C.seaY === C.year ? '올해는 이미 도전했어요. 내년 겨울에 다시 할 수 있어요' : null) }];
}
// 바다를 건널 만한 선수인가. 겨울에 스카우트가 먼저 찾아옴
export const ripe = (C) => !C.land && !C.stop && C.serv >= POSTING && !bound(C) && C.seaY !== C.year && C.age < 37 && best(C) >= LAND.mlb.lv[1] - 6;

// ── 포스팅 신청과 시장 ──
// q: { base, was } 남게 되면 이어서 할 연봉 이야기
export function ask(C, land, q = {}) {
  C.seaY = C.year; if (free(C) || C.land) return market(C, land, { ...q, how: 'fa' }); const r = R(C), p = clamp(0.45 + (best(C) - 72) * 0.025 + (C.trust - 50) * 0.006, 0.25, 0.95); if (r() < p) return put(C, { k: 'posted', land, q }); trust(C, -5); put(C, { k: 'nopost', q });
}
const put = (C, q) => (C.Q.length ? next(C, q) : C.Q.push(q));
// 그 리그가 매기는 한 해의 값(만 원)
function worth(C, land) { const x = Math.max(0, best(C) - (LAND[land].lv[1] - 9)), w = Math.max(0, lastWar(C)), old = clamp((C.age - 31) * 0.1, 0, 0.7); return land === 'mlb' ? (90 + 42 * x ** 1.35 + w * 55) * 1350 * (1 - old) : (6000 + 1500 * x ** 1.2 + w * 1200) * 8.3 * (1 - old); }
export function market(C, land, q) {
  const r = R(C), gap = best(C) + Math.min(4, lastWar(C) * 0.5) - (LAND[land].lv[1] - 8), n = gap < 0 ? 0 : Math.min(4, 1 + Math.floor(gap / 3 + r())), L = clubsOf(land).filter((x) => x !== C.club && (land === 'mlb' || groupOf(x).length > 2)), o = []; if (C.land === land && gap >= -3) L.unshift(C.club);
  while (o.length < Math.max(n, C.land === land && gap >= -3 ? 1 : 0) && L.length) { const id = L.splice(o.length || L[0] !== C.club ? Math.floor(r() * L.length) : 0, 1)[0], years = clamp((C.age < 27 ? 6 : C.age < 31 ? 4 : C.age < 34 ? 3 : 2) - Math.floor(r() * 2) - (gap < 4 ? 1 : 0), 1, 6), y = Math.max(land === 'mlb' ? 107000 : 14000, worth(C, land) * (0.85 + r() * 0.4));     // 메이저리그 최저 연봉은 78만 달러(2026)
    o.push({ id, years, pay: tidy(y * 0.92), bonus: tidy(y * years * 0.08) }); }
  put(C, o.length ? { k: 'seabids', land, o, q } : { k: 'nobids', land, q });
}
// 남기로 함: 한국이면 미뤄 둔 연봉 이야기로, 해외에서 갈 곳이 없으면 국내로
function stay(C, q) { if (C.land) return comeHome(C); if (q?.base !== undefined) { const n = C.Q.length; winterTalk(C, q.was, q.base, true); if (C.Q.length > n) next(C, C.Q.pop()); } }

// ── 떠나기 ──
export function depart(C, d, x) {
  const r = R(C), q = d.q || {}, first = !C.land, moved = C.land !== d.land, was = C.club, all = x.bonus + x.pay * d.years; if (first) C.from = { club: was, how: q.how }; C.land = d.land; (C.landed ||= {})[d.land] ??= C.year; C.F.sea = 1; C.F['sea_' + d.land] = 1; C.pay = x.pay; C.deal = { end: C.year + d.years, years: d.years, bonus: x.bonus };
  C.Q = C.Q.filter((y) => y.k !== 'chase'); settle(C, d.club, r, d.club === was); if (first) cheer(C, 20000 + Math.min(C.fans * 0.15, 80000)); if (moved) next(C, { k: 'land', land: d.land }); next(C, { k: 'depart', d: { land: d.land, club: d.club, was, years: d.years, all, how: first ? q.how : 'fa', fee: first && q.how === 'post' ? fee(all) : 0, same: d.club === was, first } }); laurels(C);
}
// 새 구단에서 새로 시작함
function settle(C, club, r, same = false) {
  const L = landOf(C); C.club = club; C.foe = null; if (!same) { C.trust = C.land ? 46 : 60; const go = () => { C.rung = C.land ? 1 : 2; C.hot = 0; C.peak = [6, C.rung]; C.race = newRace(C, r); C.goals = null; }; go(); other(C, go); C.lvl = best(C) >= L.lv[1] - 12 ? 1 : 0; } else { C.race = newRace(C, r); other(C, () => { C.race = newRace(C, r); }); } C.table = newTable(r, club); plan(C);
}
// ── 돌아오기 ──
export function comeHome(C) {
  const r = R(C), f = C.from || { club: 'waves', how: 'fa' }, n = Object.values(C.Z || {}).reduce((s, x) => s + (x.g || 0), 0), was = C.pay; C.land = null; C.deal = null; C.F.home = 1; C.last = null; C.pay = tidy(clamp(4000 + 420 * Math.max(0, best(C) - 58) ** 1.55, 4000, 200000)); settle(C, f.club, r); C.lvl = 1; C.deb = true; cheer(C, 15000 + Math.min(C.fans * 0.08, 50000)); C.faAt = f.how === 'post' ? C.serv + AGAIN : C.serv; C.from = null; C.seaY = C.year;
  const L = [{ k: 'back', club: f.club, how: f.how, n }]; if (f.how === 'post') L.push(offer(C, { kind: 'pay', club: f.club, pay: C.pay, was })); if (C.Q.length) C.Q.splice(1, 0, ...L); else C.Q.push(...L); if (f.how !== 'post') { declare(C); const b = C.Q.pop(); C.Q.splice(C.Q.indexOf(L[0]) + 1, 0, b); } laurels(C);
}
// 해외에서 맞는 겨울: 계약이 끝났으면 앞날을 고름
export function seaWinter(C) { if (!C.land) return false; if (!bound(C)) C.Q.push({ k: 'seaend' }); return true; }

// 해외에서 쌓은 1군 기록(C.Z)은 KBO 통산과 섞지 않음
export function bank(C, lvl, S) { if (!C.land) return add(C.T[lvl], S); if (lvl) add(((C.Z ||= {})[C.land] ||= lineOf(isArm(C))), S); }
export const farSum = (C, k) => Object.values(C.Z || {}).reduce((s, x) => s + (x[k] || 0), 0) + (C.land ? C.S[1][k] : 0);
export const farOf = (C, land, k) => (C.Z?.[land]?.[k] || 0) + (C.land === land ? C.S[1][k] : 0);

// ── 카드 ──
export const both = (v, land) => `${cash(v, land)} (약 ${won(tidy(v))})`;
const NEW = {
  mlb: { h: '여기가 메이저리그예요', p: '선발 투수의 공이 시속 155km를 넘고, 타자들은 실투를 놓치지 않아요. 한 시즌은 162경기이고, 비행기로 몇 시간씩 옮겨 다녀요.<br>정규시즌 연장전은 주자를 <b>2루에 두고</b> 시작하고, 무승부 없이 끝까지 해요.', tip: '메이저리그' },
  npb: { h: '일본의 첫날이에요', p: '투수들은 제구가 좋고 떨어지는 공(포크볼)을 잘 던져요. 타자들은 삼진을 잘 당하지 않아요. 한 시즌은 143경기예요.<br>연장전은 12회까지만 하고, 그래도 같으면 비겨요.', tip: '일본' },
};
export function seaCard(C, q) {
  const N = C.name, ok = (t = '확인') => [[t, () => {}]], K = (id) => CLUBS[id], L = q.land && LAND[q.land];
  if (q.k === 'scout') return { tag: '겨울, 호텔 로비', h: '바다 건너에서 온 손님', p: `수첩을 든 사람이 명함을 내밀었어요. “우리는 ${N} 선수를 세 해 동안 봤습니다.” 메이저리그 구단의 스카우트예요. ${free(C) ? '이제 FA라서 어디로든 갈 수 있어요.' : '일곱 시즌을 채웠으니 구단이 허락하면 <b>포스팅</b>을 신청할 수 있어요.'} 그곳의 야구는 지금까지와 차원이 달라요.`, big: true, tier: 3, good: true, L: [['메이저리그에 도전하기', () => ask(C, 'mlb', q.q), free(C) ? '구단의 허락 없이 나갈 수 있어요' : '구단이 허락해야 신청할 수 있어요'], ...(free(C) ? [['일본 프로야구에 도전하기', () => ask(C, 'npb', q.q), '메이저리그보다는 덜 어렵지만 우리 1군보다 어려워요']] : []), ['한국에 남기', () => { C.seaY = C.year; trust(C, 6); stay(C, q.q); }, '감독의 믿음 +6. 내년 겨울에 다시 도전할 수 있어요']] };
  if (q.k === 'posted') return { tag: '포스팅 시스템', h: '구단이 허락했어요', p: `단장이 손을 내밀었어요. “가서 보여 주고 와.” 구단이 메이저리그 모든 구단에 내 이름을 알렸어요. 이제 <b>30일</b> 안에 계약해야 해요. 계약하면 그 구단이 ${K(C.club).short}에 <b>이적료</b>를 따로 내요.`, big: true, tier: 2, good: true, L: [['소식 기다리기', () => market(C, q.land, { ...q.q, how: 'post' })]] };
  if (q.k === 'nopost') return { tag: '단장실', h: '구단이 허락하지 않았어요', p: '“올해는 네가 꼭 필요해. 한 해만 더 함께하자.” 포스팅은 구단의 허락이 있어야 신청할 수 있어요. 성적과 감독의 믿음이 높으면 허락받기 쉬워요.', L: [['내년을 기약하기', () => stay(C, q.q)]] };
  if (q.k === 'nobids') return { tag: L.name, h: '연락한 구단이 없었어요', p: C.land ? `전화는 끝내 울리지 않았어요. ${L.name}에서 자리를 얻으려면 종합 능력이 ${L.lv[1] - 8}쯤은 되어야 해요.` : `기다리는 동안 전화는 울리지 않았어요. ${L.name}에 가려면 종합 능력이 ${L.lv[1] - 8}쯤은 되고, 지난 시즌 성적도 좋아야 해요. 더 단단해져서 다시 두드려요.`, L: C.land ? [['한국으로 돌아가기', () => comeHome(C)], ...(C.land === 'mlb' && q.land === 'mlb' ? [['일본 구단 알아보기', () => market(C, 'npb', q.q)]] : [])] : [['돌아가서 준비하기', () => stay(C, q.q)]] };
  if (q.k === 'seabids') return { tag: L.name, h: q.gone ? `${jo(K(q.gone).short, '이/가')} 자리에서 일어났어요` : `${q.o.length}개 구단이 계약을 내밀었어요`, p: q.gone ? '너무 크게 불렀나 봐요. 남은 구단과 이야기해요.' : '구단을 고르면 더 부를 수도 있어요. 보장된 돈은 못해도 받지만, 못하면 아래 리그로 내려갈 수 있어요.', L: [...q.o.map((x) => [K(x.id).name + (x.id === C.club ? ' (지금 구단)' : ''), () => { const D = offer(C, { kind: 'sea', club: x.id, pay: x.pay, bonus: x.bonus, years: x.years, o: q.o, land: q.land, q: q.q }); if (x.left) { D.d.left = x.left; D.d.top = x.top; } next(C, D); }, `${K(x.id).group}. ${x.years}년 ${cash(x.bonus + x.pay * x.years, q.land)} (약 ${won(tidy(x.bonus + x.pay * x.years))})`]), [C.land ? '한국으로 돌아가기' : '한국에 남기', () => stay(C, q.q), C.land ? '' : '올겨울의 도전은 여기까지예요']] };
  if (q.k === 'depart') { const d = q.d, X = LAND[d.land]; return { tag: X.name, h: d.same ? `${K(d.club).short}에 남아요` : `${K(d.club).name}의 ${N}!`, p: d.same ? `${d.years}년을 더 함께하기로 했어요. 라커의 이름표도 그대로예요.` : d.first ? `공항에 팬들이 모였어요. 한 아이가 “꼭 이기고 와요!” 하고 외쳤어요. ${K(d.club).city}까지 가는 비행기에 올라요.` : `이번에는 ${K(d.club).city}예요. 짐을 싸는 일은 이제 익숙해요.`, chips: [['계약', `${d.years}년 ${cash(d.all, d.land)}`], ['우리 돈으로', `약 ${won(tidy(d.all))}`], ...(d.fee ? [[`${jo(K(d.was).short, '이/가')} 받는 이적료`, cash(d.fee, 'mlb')]] : [])], big: !d.same, tier: d.land === 'mlb' ? 4 : 3, good: true, L: ok(d.same ? '좋아요' : '비행기에 오르기') }; }
  if (q.k === 'land') { const X = NEW[q.land]; return { tag: K(C.club).group, h: X.h, p: `${X.p}${C.lvl ? '' : `<br>먼저 아래 리그(${L.t[0]})에서 시작해요.`}`, chips: [['이 리그의 수준', L.lv[1]], ['내 종합 능력', ovr(C)]], good: true, L: ok('첫 훈련 하러 가기') }; }
  if (q.k === 'seaend') { const o = C.land === 'mlb' ? 'npb' : 'mlb'; return { tag: '에이전트의 전화', h: '계약이 끝났어요', p: `${landOf(C).name}에서 보낸 시간이 지나갔어요. “자, 이제 어디서 뛰고 싶어요?”`, L: [[`${landOf(C).name}에 남기`, () => market(C, C.land, { how: 'fa' }), '지금 구단과 다른 구단의 조건을 들어 봐요'], [`${LAND[o].name} 알아보기`, () => market(C, o, { how: 'fa' }), o === 'mlb' ? '가장 어려운 무대예요' : '메이저리그보다는 덜 어려워요'], ['한국으로 돌아가기', () => comeHome(C), C.from?.how === 'post' ? `${jo(K(C.from.club).short, '으로/로')} 돌아가요` : '여러 구단과 이야기해요']] }; }
  if (q.k === 'back') return { tag: '인천공항', h: `${N}, 돌아오다`, p: `문이 열리자 카메라 불빛이 쏟아졌어요. ${q.n ? `바다 건너에서 ${q.n}경기를 뛰었어요. ` : ''}${q.how === 'post' ? `포스팅으로 떠난 선수는 원래 구단인 <b>${jo(K(q.club).name, '으로/로')}</b> 돌아와요. 네 시즌을 더 뛰면 FA가 돼요.` : '이제 어느 구단과도 이야기할 수 있어요.'}`, big: true, tier: 3, good: true, L: ok('집에 왔다') };
  return null;
}
export { levelOf };
