// 해외 진출: 자격과 포스팅, 계약, 리그마다 다른 시즌, 기록 나누기, 돌아오기, 어려워지는 경기
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/game/career.js';
import { POSTING, ask, comeHome, farOf, market } from '../src/game/abroad.js';
import { CLUBS, clubsOf, groupOf, rosterOf } from '../src/game/league.js';
import { FARS, LAND, fee } from '../src/game/world.js';
import { squadOf } from '../src/game/players.js';
import { CareerMatch } from '../src/game/carmatch.js';
import { careerWar, listOf, ownWar } from '../src/game/honor.js';
import { FA } from '../src/game/front.js';
import { FAR_LINES } from '../src/game/lines.js';
import { Talk } from '../src/game/talk.js';
import { riff } from '../src/game/song.js';
import { renderAll } from '../src/game/choir.js';

const BAD = /undefined|NaN|\[object/, clear = (C) => { for (let i = 0; C.Q.length && i < 200; i++) K.answer(C, 0); assert.ok(!C.Q.length); }, way = (C, id) => K.ways(C).find((w) => w.id === id);
const star = (o = {}, v = 84, serv = POSTING) => { const C = K.newCareer({ pos: 6, type: 'con', seed: 4, ...o }); C.Q = []; for (const k in C.A) C.A[k] = v; C.lvl = 1; C.year = 8; C.age = 27; C.serv = serv; C.trust = 90; C.deal = null; C.stop = 0; K.fill(C); C.Q = []; C.hist = [{ y: 7, age: 26, club: C.club, rank: 3, S: [{ ...C.S[0] }, { ...C.S[1] }], W: [], war: 4, wrc: 130 }]; return C; };
const abroad = (land, o, v) => { const C = star(o, v, FA); market(C, land, { how: 'fa' }); assert.equal(C.Q[0].k, 'seabids'); K.answer(C, 0); assert.equal(C.Q[0].k, 'deal'); K.answer(C, 0); return C; };

test('일곱 시즌은 포스팅, 여덟 시즌은 구단의 허락 없이', () => {
  const a = star({}, 84, POSTING - 1); assert.match(way(a, 'sea').no, /보름 1번/); const b = star(); assert.equal(way(b, 'sea').no, null); assert.deepEqual(way(b, 'sea').opts.map((x) => x[0]), ['mlb']); const c = star({}, 84, FA); assert.deepEqual(way(c, 'sea').opts.map((x) => x[0]), ['mlb', 'npb']);
  let yes = 0, no = 0; for (let s = 0; s < 30; s++) { const C = star({ seed: s }); C.trust = 40; assert.ok(K.go(C, 'sea', 'mlb')); C.Q[0].k === 'posted' ? yes++ : no++; assert.match(way(C, 'sea').no || '', /올해는 이미/); } assert.ok(yes && no, `${yes} ${no}`); assert.equal(K.go(star({}, 84, FA), 'sea', 'kbo'), false);
});
test('이적료: 앞의 2,500만 달러까지 20%, 다음은 17.5%, 그 위는 15%', () => { const M = 1350 * 100; assert.equal(Math.round(fee(20 * M) / M * 10) / 10, 4); assert.equal(Math.round(fee(50 * M) / M * 100) / 100, 9.38); assert.equal(Math.round(fee(100 * M) / M * 100) / 100, 16.88); });
test('능력이 모자라면 부르는 구단이 없다', () => { const C = star({}, 50, FA); market(C, 'mlb', {}); assert.equal(C.Q[0].k, 'nobids'); K.answer(C, 0); assert.ok(!C.land); });
test('구단마다 선수단이 갖춰져 있고, 같은 리그끼리 겨룬다', () => {
  assert.equal(clubsOf('mlb').length, 10); assert.equal(clubsOf('npb').length, 8); for (const id of FARS) for (let t = 0; t < 5; t++) { const L = rosterOf(id, t), Q = squadOf(id, t); assert.equal(new Set(L.map((x) => x.name)).size >= L.length - 1, true, id); assert.equal(Q.order.length, 9); for (const x of Object.values(Q.staff)) assert.ok(x.kmh > -25 && x.kmh < 25 && x.arms.length > 1, id); }
  const C = abroad('mlb'); assert.equal(C.table.length, groupOf(C.club).length); assert.ok(C.table.every((x) => CLUBS[x.id].group === CLUBS[C.club].group)); assert.equal(CLUBS[C.foe].land, 'mlb');
});
test('시즌 경기 수: 메이저리그 162, 일본 143, KBO 144', () => { for (const [k, n] of [['mlb', 162], ['npb', 143], ['kbo', 144]]) assert.equal(Array.from({ length: 12 }, (_, i) => LAND[k].games(i)).reduce((a, b) => a + b, 0), n); });
test('해외 기록은 KBO 통산과 섞이지 않고, WAR은 더한다', () => {
  for (const land of ['mlb', 'npb']) for (const pos of [6, 1]) { const C = abroad(land, { pos, type: pos === 1 ? 'vel' : 'con' }), t = JSON.stringify(C.T[1]), y = C.year; clear(C); C.lvl = 1; for (let n = 0; n < 40 && C.year === y; n++) { K.spend(C); C.post ? K.postSim(C) : K.advance(C); clear(C); } assert.equal(JSON.stringify(C.T[1]), t); assert.ok(farOf(C, land, 'g') > 10); const h = C.hist.at(-1); assert.equal(h.land, land); assert.ok(Math.abs(ownWar(C) - C.hist.reduce((s, x) => s + (x.war || 0), 0)) < 40 && Number.isFinite(careerWar(C))); assert.equal(C.serv, FA); }
});
test('포스팅으로 떠나면 원래 구단으로, FA로 떠나면 여러 구단과', () => {
  const a = star(); ask(a, 'mlb'); for (let i = 0; a.Q[0]?.k !== 'land' && i < 20; i++) { if (a.Q[0].k === 'nopost') break; K.answer(a, 0); } if (a.land) { clear(a); const n = a.serv; a.stop = 0; comeHome(a); assert.equal(a.club, 'waves'); assert.equal(a.land, null); assert.equal(a.faAt, n + 48); assert.ok(a.table.every((x) => !CLUBS[x.id].land)); }
  const b = abroad('npb'); clear(b); assert.equal(b.from.how, 'fa'); b.stop = 0; comeHome(b); assert.equal(b.Q[0].k, 'back'); K.answer(b, 0); assert.ok(['fa', 'bids'].includes(b.Q[0].k)); clear(b); assert.ok(!CLUBS[b.club].land);
});
test('은퇴까지 아무렇게나 골라도 깨지지 않고, 해외의 상은 이름이 다르다', () => {
  const seen = new Set(), kinds = new Set(); for (let seed = 1; seed < 13; seed++) { const C = K.newCareer({ pos: [6, 1, 3][seed % 3], type: seed % 3 === 1 ? 'vel' : 'pow', seed }); let u = seed * 77; const r = (n) => (u = (u * 16807) % 2147483647) % n; if (seed > 5) { for (const k in C.A) C.A[k] = 82; C.serv = FA; C.lvl = 1; }
    for (let n = 0; n < 900 && !C.done; n++) { let g = 0; while (C.Q.length) { assert.ok(++g < 300, C.Q[0].k); kinds.add(C.Q[0].k); const c = K.card(C); assert.doesNotMatch(JSON.stringify([c.tag, c.h, c.p, c.chips, c.L]), BAD, C.Q[0].k); K.answer(C, ['scout', 'seabids', 'posted'].includes(C.Q[0].k) ? r(2) : r(c.L.length)); } if (C.done) break; K.spend(C); if (C.land && r(30) === 0 && K.go(C, 'home')) seen.add('home'); if (n % 20 === 0) { const b = JSON.parse(JSON.stringify(C)); for (const X of [C, b]) X.post ? K.postSim(X) : K.advance(X); assert.deepEqual(C, b); } else C.post ? K.postSim(C) : K.advance(C); }
    assert.ok(C.done && C.score >= 0); for (const a of C.awards) seen.add(a.t); for (const h of C.hist) if (h.land && h.W.length) assert.ok(h.W.every((t) => t.startsWith(LAND[h.land].pre)), h.W.join()); listOf(C); }
  for (const k of ['scout', 'seabids', 'depart', 'land', 'seaend', 'back']) assert.ok(kinds.has(k), k); assert.ok([...seen].some((t) => /^(MLB|일본) /.test(t)));
});
test('바다 건너의 경기는 훨씬 어렵다', () => {
  const p = (land, pos) => { const C = star({ pos, type: pos === 1 ? 'vel' : 'con' }, 75); C.land = land; return K.powers(C); }; assert.ok(p('mlb', 6).wide < p('npb', 6).wide && p('npb', 6).wide < p(null, 6).wide); assert.ok(p('mlb', 1).foe > p('npb', 1).foe && p('npb', 1).foe > p(null, 1).foe); const C = abroad('mlb'); clear(C); C.lvl = 1; const M = new CareerMatch(C, { level: 0 }); assert.equal(M.smart, 2); assert.equal(M.max, 30);
});
test('메이저리그 연장전은 2루에 주자를 두고 시작하고, 가을야구에서는 두지 않는다', () => {
  const C = abroad('mlb'); clear(C); C.lvl = 1; const go = () => { const M = new CareerMatch(C, { seed: 3 }); M.st = { ...M.st, inning: 10, half: 'top', outs: 0, bases: [false, false, false] }; M.on = [null, null, null]; M.at.away = 11; M.begin(); return M; }; const M = go(); assert.ok(M.on[1] !== null && M.st.bases[1]); assert.equal(M.on[1], M.box.away[1].i); C.post = { r: 1, foe: null }; assert.equal(go().on[1], null);
});
test('해외 중계의 말과 오르간', () => {
  const T = new Talk({}); for (const k of Object.keys(FAR_LINES)) for (let i = 0; i < 4; i++) { const m = T.make(k, { b: '한태산', h: '다저스', w: '양키스', no: '3번 타자' }); assert.ok(m.text.length > 3 && !BAD.test(m.text) && !m.text.includes('@')); } const S = riff(1), d = renderAll(S, { people: 2 }).data; assert.notDeepEqual(S, riff(2)); assert.ok(d.length > 22050 * 10 && d.every(Number.isFinite));
});
