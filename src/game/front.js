// 커리어 모드의 진로: 연봉과 계약금 협상, 트레이드 요청, FA 선언, 포지션 변경, 스위치히터, 투타 겸업.
// 규정은 KBO를 따른다: 트레이드는 7월 31일까지, FA는 1군 여덟 시즌을 채우면 얻고 다시 얻으려면 네 시즌이 걸린다.
import { CLUBS, groupOf, newTable, rankOf } from './league.js';
import { ask, both, comeHome, depart, ripe, seaCard, seaWays, seaWinter } from './abroad.js';
import { cash } from './world.js';
import { R, goalsFor, isArm, ovr, plan, quality, won, laurels } from './career.js';
import { newRace, newRival } from './race.js';
import { cheer } from './honor.js';
import { lineOf, warOf } from './stats.js';
import { jo } from './why.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), tidy = (v) => (v >= 10000 ? Math.round(v / 500) * 500 : Math.round(v / 100) * 100);
export const POS_KO = { 1: '투수', 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수', 6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수' };
export const STOPS = 12, FA = 8 * STOPS, AGAIN = 4 * STOPS, LIMIT = 8, LEARN = 12, FIT = 6;      // LIMIT: 트레이드 마감(7월 말 경기까지), LEARN·FIT: 스위치 타격과 새 자리가 몸에 익는 데 걸리는 보름의 수
const trust = (C, n) => { C.trust = clamp(C.trust + n, 0, 100); }, next = (C, q) => C.Q.splice(1, 0, q);      // 지금 카드 바로 뒤에 이어질 카드

// ── 투타 겸업: 다른 한쪽의 능력과 기록을 C.two에 두고, 오늘 할 일에 따라 통째로 맞바꿈 ──
const HALF = ['pos', 'A', 'S', 'T', 'X', 'role', 'rung', 'hot', 'perks', 'on', 'hist', 'race', 'rival', 'peak', 'streak', 'goals', 'goal', 'best_', 'fit', 'sw', 'Z'];
export const dual = (C) => !!C.two && !C.two.off;
export function flip(C) { const T = C.two; if (!T) return; for (const k of HALF) { const x = C[k]; C[k] = T[k] ?? null; T[k] = x ?? null; } if (T.rival?.P) { const v = C.rival; C.rival = T.rival; T.rival = v; } }     // 먼저 키운 선수가 라이벌이면 투타 어느 쪽에서나 같은 라이벌
// 다른 한쪽으로 잠깐 바꿔서 일을 시키고 되돌림
export function other(C, f) { if (!C.two) return null; flip(C); const x = f(C); flip(C); return x; }
export function today(C, arm) { if (dual(C) && isArm(C) !== arm) { flip(C); if (!C.goals) goalsFor(C, R(C)); } }
function openTwo(C, pos) {
  const r = R(C), up = clamp((ovr(C) - 50) * 0.35, -3, 10), A = C.A, v = (x) => clamp(Math.round(x + up), 32, 68), arm = pos === 1; if (C.two) { C.two.off = false; if (!arm) C.two.pos = pos; return; }
  const T = { pos, A: arm ? { vel: v(34 + A.arm * 0.3), ctl: v(46), brk: v(45), sta: v(44), hrt: v(48) } : { con: v(47), pow: v(48), eye: v(46), spd: v(46), glv: v(45), arm: v(30 + A.vel * 0.35) }, S: [lineOf(arm), lineOf(arm)], T: [lineOf(arm), lineOf(arm)], X: { g: 0 }, role: arm ? 'mid' : null, rung: 0, hot: 0, perks: [], on: [], peak: [2, 1], streak: 0, goals: null, goal: 0, hist: C.hist.map((h) => ({ y: h.y, age: h.age, club: h.club, rank: h.rank, S: [lineOf(arm), lineOf(arm)], W: [], war: 0, job: null })) };
  C.two = T; other(C, () => { if (!C.rival?.P) { C.rival = newRival(C, r); C.rival.lvl = +(C.year > 1); } C.race = newRace(C, r); });
}

// ── 할 수 있는 일. no: 지금 못 하는 까닭 ──
export function ways(C) {
  const arm = isArm(C), L = [], two = dual(C), pts = (n) => (C.pts < n ? `훈련 점수가 ${n}점 있어야 해요` : null), post = C.post ? '가을야구가 끝나고 할 수 있어요' : C.game ? '하던 경기를 먼저 끝내야 해요' : null;
  L.push({ id: 'trade', t: '트레이드 요청', s: '다른 구단으로 보내 달라고 말해요. 받아 줄 구단이 없으면 감독의 믿음과 팬이 줄어요.', go: '요청하기', sure: '정말 요청하기', no: post || (C.stop >= LIMIT ? `${C.land ? '' : 'KBO '}트레이드는 7월 31일까지예요. 겨울에 다시 할 수 있어요` : C.tradeY === C.year ? '한 해에 한 번만 요청할 수 있어요' : null) });
  const need = (C.faAt ?? FA) - C.serv; if (!C.land) L.push({ id: 'fa', t: 'FA 선언', s: C.fa ? 'FA 계약을 맺고 1군에서 네 시즌을 더 채우면 다시 선언할 수 있어요.' : '1군에서 여덟 시즌을 채우면 자유계약선수가 되어 구단을 고를 수 있어요.', go: '선언하기', sure: '정말 선언하기', no: post || (need > 0 ? `1군 ${Math.floor(need / STOPS) ? `${Math.floor(need / STOPS)}시즌` : ''}${Math.floor(need / STOPS) && need % STOPS ? '과 ' : ''}${need % STOPS ? `보름 ${need % STOPS}번` : ''}이 남았어요` : C.stop ? '시즌이 끝난 겨울에 할 수 있어요' : bound(C) ? `${C.deal.end - C.year}년 더 뛰기로 계약했어요` : C.faNo === C.year ? '올해는 구단과 계약했어요. 내년 겨울에 다시 할 수 있어요' : null) });
  L.push(...seaWays(C, post));
  if (!arm) {
    L.push({ id: 'pos', t: '포지션 변경', s: `지금은 ${POS_KO[C.pos]}예요. 훈련 점수 8점이 들고, 새 자리가 익을 때까지 석 달쯤 수비가 느려져요.${C.fit ? ` 지금은 적응하는 중이에요(${FIT - C.fit} / ${FIT}).` : ''}`, opts: [2, 3, 4, 5, 6, 7, 8, 9].filter((p) => p !== C.pos).map((p) => [p, POS_KO[p]]), no: post || (C.posY === C.year ? '한 해에 한 번만 바꿀 수 있어요' : pts(8)) });
    L.push(C.sw ? { id: 'unsw', t: '스위치히터', s: C.sw.n >= LEARN ? '왼손 투수가 나오면 오른쪽에, 오른손 투수가 나오면 왼쪽에 서요. 공이 몸 쪽으로 휘어 들어와서 더 잘 보여요.' : `반대쪽 타석을 연습하고 있어요(${C.sw.n} / ${LEARN}). 다 익힐 때까지는 방망이가 조금 덜 맞아요.`, go: '그만두기', sure: '정말 그만두기', no: post } : { id: 'sw', t: '스위치히터 선언', s: '양쪽 타석에서 모두 쳐요. 훈련 점수 10점이 들고 한 시즌 동안 익혀야 해요. 그동안은 정확이 조금 떨어지지만, 다 익히면 어떤 투수의 공도 잘 보여요.', go: '선언하기', sure: '정말 선언하기', no: post || pts(10) });
  }
  L.push(two ? { id: 'untwo', t: '투타 겸업', s: `지금은 ${arm ? '투수' : '타자'}로 보고 있어요. ‘경기’ 화면에서 오늘 할 일을 고를 수 있어요. 겸업을 그만두면 ${arm ? '투수' : '타자'}에만 집중해요.`, go: `${arm ? '투수' : '타자'}만 하기`, sure: '정말 겸업 그만두기', no: post } : { id: 'two', t: '투타 겸업 선언', s: `${arm ? '방망이도' : '공도'} ${arm ? '들어요. 쉬는 날에는 타자로 나가요.' : '던져요. 쉬는 날에는 마운드에 올라요.'} 훈련 점수 15점이 들고 몸이 더 빨리 지쳐요. 대신 보름마다 훈련 점수를 3점 더 받아요.`, ...(arm ? { opts: [[3, '1루수'], [7, '좌익수'], [9, '우익수']].map(([p, t]) => [p, `${t}로`]) } : { go: '선언하기', sure: '정말 선언하기' }), no: post || (C.trust < 45 ? '감독의 믿음이 절반쯤은 되어야 허락해 줘요' : pts(15)) });
  const cost = campCost(C); L.push({ id: 'camp', t: '겨울 개인 훈련', s: `모은 돈으로 따뜻한 나라의 훈련장에 가요. ${won(cost)}이 들고 훈련 점수 10점을 받아요.`, go: '떠나기', no: C.stop || C.post ? '시즌이 시작하기 전에만 갈 수 있어요' : C.campY === C.year ? '올겨울에는 다녀왔어요' : C.money < cost ? '아직 모은 돈이 모자라요' : null });
  return L;
}
const campCost = (C) => tidy(Math.max(1500, C.pay * 0.2));
export const bound = (C) => !!C.deal && C.year < C.deal.end;
// 골라서 함. 못 하는 일이면 false
export function go(C, id, v) {
  const w = ways(C).find((x) => x.id === id); if (!w || w.no || w.opts && !w.opts.some(([p]) => String(p) === String(v))) return false; const r = R(C);
  if (id === 'trade') { C.tradeY = C.year; C.fans = Math.round(C.fans * 0.94); if (r() < clamp(0.5 + (ovr(C) - 55) * 0.012 + (C.lvl ? 0.05 : -0.05), 0.25, 0.88)) C.Q.push({ k: 'trade', o: suitors(C, r, 3) }); else { trust(C, -9); C.Q.push({ k: 'notrade' }); } }
  else if (id === 'fa') declare(C); else if (id === 'sea') ask(C, v); else if (id === 'home') comeHome(C);
  else if (id === 'pos') { const was = C.pos; C.pts -= 8; C.pos = +v; C.posY = C.year; C.fit = FIT; C.F.pos = 1 + (C.wore ||= [was]).filter((p) => p !== C.pos).length; if (!C.wore.includes(C.pos)) C.wore.push(C.pos); C.F.pos = C.wore.length; C.Q.push({ k: 'pos', was, now: C.pos }); }
  else if (id === 'sw') { C.pts -= 10; C.sw = { n: 0 }; C.Q.push({ k: 'sw' }); } else if (id === 'unsw') C.sw = null;
  else if (id === 'two') { C.pts -= 15; openTwo(C, isArm(C) ? +v : 1); C.F.two = 1; cheer(C, 2500 + Math.min(C.fans * 0.05, 15000)); C.Q.push({ k: 'two', arm: isArm(C) }); } else if (id === 'untwo') C.two.off = true;
  else if (id === 'camp') { C.money -= campCost(C); C.campY = C.year; C.pts += 10; C.Q.push({ k: 'camp' }); }
  laurels(C); return true;
}
// 나를 데려가려는 구단들
function suitors(C, r, n) { const L = groupOf(C.club).filter((x) => x !== C.club && x !== C.rival?.club && x !== C.two?.rival?.club), o = []; while (o.length < n && L.length) o.push(L.splice(Math.floor(r() * L.length), 1)[0]); return o; }
const rankSay = (C, id) => { const T = C.stop ? C.table : null, k = T ? rankOf(T, id) : (C.last || []).indexOf(id) + 1; return k ? `${T ? '지금' : '지난 시즌'} ${k}위` : ''; };
export function moveTo(C, id) { if (id === C.club) return; C.moved = true; C.club = id; C.trust = 50; C.rung = Math.max(0, C.rung - 1); C.Q = C.Q.filter((q) => q.k !== 'chase'); plan(C); }

// ── 협상: 받아들이거나 더 부름. 구단이 줄 수 있는 돈(top)은 보이지 않고, 참을성(left)이 다하면 끝남 ──
export function offer(C, d) { const r = R(C), q = quality(C.S[1].g ? C.S[1] : C.hist.at(-1)?.S[1] || C.S[1], isArm(C), 1); return { k: 'deal', d: { left: 3, n: 0, say: '', top: 1.02 + r() * 0.3 + Math.max(0, q) * 0.14 + Math.min(0.1, C.fans / 4e6), at: 1, ...d } }; }
const now = (d) => ({ pay: d.kind === 'join' ? d.pay : tidy(d.pay * d.at), bonus: d.bonus ? tidy(d.bonus * d.at) : 0 });
export function sealed(C, d) {
  const x = now(d); if (d.kind === 'sea') { C.money = (C.money || 0) + x.bonus; if (d.at > 1.001) C.F.deal = (C.F.deal || 0) + 1; return depart(C, d, x); } C.money = (C.money || 0) + x.bonus; if (d.at > 1.001) C.F.deal = (C.F.deal || 0) + 1; C.pay = Math.max(3300, x.pay);
  if (d.kind === 'fa') { C.fa = true; C.faAt = C.serv + AGAIN; C.deal = { end: C.year + d.years, years: d.years, bonus: x.bonus }; C.F.big = Math.max(C.F.big || 0, x.bonus + x.pay * d.years); if (d.club !== C.club) { moveTo(C, d.club); C.table = newTable(R(C), C.club); } else trust(C, 5); } next(C, { k: 'signed', d: { ...x, kind: d.kind, years: d.years || 1, club: d.club } }); laurels(C);
}
function press(C, d, m) {
  const D = { ...d, n: d.n + 1 }, big = m > 1.15; if (d.at * m <= d.top) { D.at = d.at * m; D.left -= 1; D.say = big ? '구단 사람들이 서로 얼굴을 보더니 고개를 끄덕였어요. “그만한 선수지요.”' : '“좋습니다. 그 정도는 맞춰 드리지요.”'; }
  else { D.left -= big ? 2 : 1; D.say = big ? '“그 돈은 저희가 드릴 수 없습니다.” 방 안이 조용해졌어요.' : '“지금 낸 돈이 거의 마지막입니다.” 구단 사람이 서류를 덮으려고 해요.'; }
  if (D.left < 0) { if (d.kind === 'fa' && d.club !== C.club) return next(C, { k: 'bids', o: (d.o || []).filter((x) => x.id !== d.club), gone: d.club }); if (d.kind === 'sea') { const o = d.o.filter((x) => x.id !== d.club); return next(C, o.length ? { k: 'seabids', land: d.land, o, q: d.q, gone: d.club } : { k: 'nobids', land: d.land, q: d.q }); } D.at *= 0.93; D.left = 0; trust(C, -4); D.say = '협상이 길어지자 구단이 돈을 조금 깎았어요. “이제 정말 마지막입니다.”'; } next(C, { k: 'deal', d: D });
}
// 연봉조정: 선수가 부른 돈과 구단이 낸 돈 가운데 하나로만 정해짐
function judge(C, d) { const r = R(C), q = quality(C.hist.at(-1).S[1], isArm(C), 1), ask = tidy(d.pay * d.at * 1.3), win = r() < clamp(0.3 + q * 0.3 + (d.top > 1.3 ? 0.12 : 0), 0.12, 0.7); trust(C, -5); C.pay = win ? ask : tidy(d.pay * d.at); if (win) C.F.deal = (C.F.deal || 0) + 1; next(C, { k: 'judged', win, pay: C.pay, ask, was: tidy(d.pay * d.at) }); laurels(C); }

// ── FA 시장 ──
export function declare(C) {
  const r = R(C), h = C.hist.at(-1), q = quality(h.S[1], isArm(C), 1), extra = C.two ? Math.max(0, C.two.hist.at(-1)?.war || 0) : 0, old = clamp((C.age - 31) * 0.09, 0, 0.6), year = Math.max(C.pay, 9000) * (1.5 + Math.max(-0.4, q) * 0.9 + Math.min(1, extra * 0.15)) * (1 - old) + Math.max(0, (h.war || 0) + extra) * 9000, years = C.age < 33 ? 4 : C.age < 36 ? 2 : 1, L = [C.club, ...suitors(C, r, 3)];
  C.fa = true; const o = L.map((id, i) => { const y = clamp(year * (i ? 0.92 + r() * 0.36 : 0.98), 5000, 380000), b = i === 2 ? 0.62 : i === 3 ? 0.3 : 0.45; return { id, years, pay: tidy(y * (1 - b)), bonus: tidy(y * years * b) }; }); C.Q.push({ k: 'bids', o });
}
// 겨울마다: FA가 될 수 있으면 물어보고, 아니면 연봉을 두고 이야기함
export function winterTalk(C, was, base, asked = false) {
  if (seaWinter(C)) return true; if (bound(C)) return false; if (!asked && ripe(C)) { C.Q.push({ k: 'scout', q: { base, was } }); return true; } if (C.serv >= (C.faAt ?? FA)) { C.Q.push({ k: 'fa', base, was }); return true; } if (base <= 3300 && was <= 3300) return false; C.Q.push(offer(C, { kind: 'pay', club: C.club, pay: base, was })); return true;
}

// ── 카드 ──
const mood = (n) => ['●', '●', '●'].map((x, i) => (i < n ? x : '○')).join('');
export function frontCard(C, q) {
  const N = C.name, ok = (t = '확인') => [[t, () => {}]], K = (id) => CLUBS[id], sea = seaCard(C, q); if (sea) return sea;
  if (q.k === 'deal') {
    const d = q.d, x = now(d), T = { join: '입단 계약금', pay: '연봉 협상', fa: 'FA 협상', sea: '계약 협상' }[d.kind], say = d.kind === 'sea' ? (v) => cash(v, d.land) : won, all = x.bonus + x.pay * (d.years || 1), L = [['도장 찍기', () => sealed(C, d), d.kind === 'join' ? `계약금 ${won(x.bonus)}` : d.kind === 'pay' ? `연봉 ${won(x.pay)}` : `모두 ${say(all)}`]];
    if (d.left > 0) { L.push(['조금 더 부르기', () => press(C, d, 1.08), '8% 더 달라고 해요'], ['크게 부르기', () => press(C, d, 1.22), '22% 더 달라고 해요. 거절당하면 구단이 많이 지쳐요']); if (d.kind === 'pay' && C.serv >= 3 * STOPS && d.n) L.push(['연봉조정 신청하기', () => judge(C, d), `제삼자가 내 요구(${won(tidy(x.pay * 1.3))})와 구단의 제시액 가운데 하나를 골라요`]); if (d.kind === 'fa' || d.kind === 'sea') L.push(['다른 구단 만나기', () => next(C, { ...(d.kind === 'sea' ? { k: 'seabids', land: d.land, q: d.q } : { k: 'bids' }), o: d.o.map((y) => (y.id === d.club ? { ...y, pay: x.pay, bonus: x.bonus, left: d.left, top: d.top / d.at } : y)) }), '지금까지 받아 낸 조건은 그대로 남아요']); }
    return { tag: `${T} · ${K(d.club).name}`, h: d.kind === 'join' ? `계약금 ${won(x.bonus)}` : d.kind === 'pay' ? `연봉 ${won(x.pay)}` : `${d.years}년에 ${say(all)}`, p: d.say || (d.kind === 'join' ? '신인은 처음 구단에 들어올 때 한 번 <b>계약금</b>을 받아요. 해마다 받는 연봉과는 다른 돈이에요. 구단이 먼저 이만큼 주겠다고 했어요.' : d.kind === 'pay' ? `지난해 연봉은 ${won(d.was)}이었어요. 구단이 내년 연봉을 내놓았어요. 잘한 해라면 더 불러 봐도 좋아요.` : d.kind === 'sea' ? `해마다 연봉 <b>${cash(x.pay, d.land)}</b>, 약 ${jo(won(tidy(x.pay)), '을/를')} 받아요. 계약금은 따로 ${say(x.bonus)}예요.` : `계약금 ${won(x.bonus)}에 해마다 연봉 ${jo(won(x.pay), '을/를')} 받는 조건이에요.`), chips: [['구단의 참을성', mood(d.left)], ...(d.kind === 'sea' ? [['우리 돈으로', `약 ${won(tidy(all))}`]] : d.kind === 'fa' ? [['계약금', won(x.bonus)], ['연봉', won(x.pay)]] : [])], good: d.at > 1, L };
  }
  if (q.k === 'signed') { const d = q.d; return { tag: K(d.club).name, h: '도장을 찍었어요', p: d.kind === 'join' ? `계약금 <b>${jo(won(d.bonus), '을/를')}</b> 받았어요. 부모님께 가장 먼저 전화했어요.` : d.kind === 'pay' ? `내년 연봉은 <b>${won(d.pay)}</b>이에요. 이제 ${C.age}살, ${C.year}년차예요.` : `<b>${d.years}년 동안 ${jo(won(d.bonus + d.pay * d.years), '을/를')}</b> 받아요. 계약금은 한꺼번에, 연봉은 해마다 들어와요. 기자들이 사진을 찍고 새 모자를 씌워 줬어요.`, good: true, L: ok() }; }
  if (q.k === 'judged') return { tag: '연봉조정위원회', h: q.win ? '내 요구가 받아들여졌어요!' : '구단의 제시액으로 정해졌어요', p: `위원들은 가운데 금액을 고를 수 없어요. 내가 낸 <b>${won(q.ask)}</b>과 구단이 낸 <b>${won(q.was)}</b> 가운데 하나만 골라요. ${q.win ? '지난 시즌의 기록이 가장 좋은 말이 되어 주었어요.' : '기록을 더 쌓아서 내년에 다시 이야기해요.'}`, chips: [['내년 연봉', won(q.pay)]], good: q.win, L: ok() };
  if (q.k === 'fa') return { tag: '자유계약선수(FA)', h: C.faAt ? '다시 FA가 될 수 있어요' : '구단을 고를 수 있어요', p: `${C.faAt ? 'FA 계약을 맺은 선수는 네 시즌을 더 채우면 다시 자유로워져요.' : '1군에서 여덟 시즌을 채운 선수는 어느 구단과도 계약할 수 있어요.'} 선언하면 여러 구단이 조건을 내고, 미루면 지금 구단과 연봉만 다시 정해요.`, L: [['FA 선언하기', () => declare(C), '시장에 나가서 여러 구단을 만나요'], ['올해는 미루기', () => { C.faNo = C.year; trust(C, 6); next(C, offer(C, { kind: 'pay', club: C.club, pay: q.base, was: q.was })); }, '감독의 믿음 +6. 내년 겨울에 다시 선언할 수 있어요']] };
  if (q.k === 'bids') { const o = q.o; return { tag: 'FA 시장', h: q.gone ? `${jo(K(q.gone).short, '이/가')} 자리에서 일어났어요` : `${o.length}개 구단이 손을 내밀었어요`, p: q.gone ? '너무 크게 불렀나 봐요. 다른 구단과 이야기해요.' : '구단마다 계약금과 연봉의 크기가 달라요. 만나서 더 부를 수도 있어요.', L: o.map((x) => [K(x.id).name + (x.id === C.club ? ' (지금 구단)' : ''), () => { const D = offer(C, { kind: 'fa', club: x.id, pay: x.pay, bonus: x.bonus, years: x.years, o }); if (x.left) { D.d.left = x.left; D.d.top = x.top; } next(C, D); }, `${x.years}년 ${won(x.bonus + x.pay * x.years)} (계약금 ${won(x.bonus)}, 연봉 ${won(x.pay)}) ${rankSay(C, x.id)}`]) }; }
  if (q.k === 'trade') return { tag: '트레이드', h: `${q.o.length}개 구단이 관심을 보여요`, p: `구단이 다른 팀들에 물어봤어요. 유니폼을 바꿔 입으면 감독의 믿음은 처음부터 다시 쌓아야 해요. 기록과 연봉은 그대로예요.`, L: [...q.o.map((id) => [`${CLUBS[id].name}로 가기`, () => { const was = C.club; moveTo(C, id); C.F.trade = (C.F.trade || 0) + 1; next(C, { k: 'moved', was, now: id }); }, rankSay(C, id)]), ['마음을 바꿔 남기', () => { trust(C, -4); }, '감독의 믿음 −4']] };
  if (q.k === 'moved') return { tag: '트레이드', h: `이제 ${K(q.now).short} 선수예요`, p: `${K(q.was).short}의 라커를 비우고 새 도시로 갔어요. 새 동료들이 하나씩 손을 내밀었어요. 등번호 ${C.num}번은 그대로 달기로 했어요.`, good: true, L: ok() };
  if (q.k === 'notrade') return { tag: '단장실', h: '받아 줄 구단이 없었어요', p: '단장이 고개를 저었어요. “지금은 맞는 조건이 없었어. 여기서 보여 줘.” 신문에 이름이 났고, 감독의 믿음과 팬이 조금 줄었어요. 성적이 좋아지면 찾는 구단도 늘어요.', L: ok() };
  if (q.k === 'pos') return { tag: '수비 코치', h: `오늘부터 ${POS_KO[q.now]}예요`, p: `${jo(POS_KO[q.was], '과/와')} ${jo(POS_KO[q.now], '은/는')} 공이 오는 각도도, 첫발도 달라요. 석 달쯤은 발이 느리게 떨어질 거예요. 새 글러브를 길들이는 일부터 시작했어요.`, good: true, L: ok() };
  if (q.k === 'sw') return { tag: '타격 코치', h: '반대쪽 타석에 섰어요', p: '처음 야구를 배우던 날 같아요. 공은 낯설고 발은 어색해요. 코치가 말했어요. “한 시즌만 참아. 그다음부터는 어떤 투수가 나와도 네가 유리해.”', good: true, L: ok() };
  if (q.k === 'swdone') return { tag: '타격 코치', h: '이제 진짜 스위치히터예요', p: '한 시즌 내내 연습한 반대쪽 스윙이 몸에 붙었어요. 투수가 어느 손으로 던지든 공이 몸 쪽으로 들어와서 더 잘 보여요.', good: true, L: ok() };
  if (q.k === 'two') return { tag: '감독실', h: `${N}, 투타 겸업 선언!`, p: `감독이 한참 말이 없다가 웃었어요. “해 봐. 대신 둘 다 진짜로 해야 해.” 다음 경기부터 <b>오늘은 타자로 뛸지, 투수로 던질지</b> 골라요. 새로 시작한 쪽은 능력이 낮으니 훈련 점수를 나눠 써요.`, big: true, tier: 3, good: true, L: ok('두 개의 길로') };
  if (q.k === 'camp') return { tag: '겨울 훈련장', h: '따뜻한 곳에서 보낸 한 달', p: '아침에는 뛰고, 낮에는 영상으로 내 몸을 살폈어요. 남들이 쉬는 겨울에 한 걸음 먼저 나갔어요.', chips: [['훈련 점수', '+10'], ['남은 돈', won(C.money)]], good: true, L: ok() };
  return null;
}
// 보름이 지날 때마다: 새 자리와 새 타석이 몸에 익어 감
export function settleIn(C) { if (C.fit) C.fit--; if (C.sw && C.sw.n < LEARN && ++C.sw.n === LEARN) { C.F.sw = 1; C.Q.push({ k: 'swdone' }); } }
// 투타의 WAR을 더한 값
export const halfWar = (C) => (C.two ? other(C, () => C.hist.reduce((s, h) => s + (h.war || 0), 0) + (C.done || C.hist.at(-1)?.y === C.year ? 0 : warOf(C.S[1], { pos: C.pos, glv: C.A.glv, start: C.role === 'start' }))) : 0);
