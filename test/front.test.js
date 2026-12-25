// 커리어 모드의 진로: 협상, 트레이드, FA, 포지션 변경, 스위치히터, 투타 겸업
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/game/career.js';
import { FA, LEARN, LIMIT, other } from '../src/game/front.js';
import { CareerMatch } from '../src/game/carmatch.js';
import { careerWar, ownWar } from '../src/game/honor.js';
import { playMatch } from './headless.js';

const clear = (C, i = 0) => { while (C.Q.length) K.answer(C, i); }, way = (C, id) => K.ways(C).find((w) => w.id === id), BAD = /undefined|NaN|\[object/;
const fresh = (o = {}) => { const C = K.newCareer({ pos: 6, seed: 3, ...o }); clear(C); C.pts = 60; C.trust = 70; return C; }, pass = (C) => { clear(C); K.spend(C); C.post ? K.postSim(C) : K.advance(C); };
const until = (C, f, n = 500) => { while (!f(C) && n--) pass(C); assert.ok(n > 0); };

test('입단할 때 계약금을 받고, 더 부르면 더 받거나 구단이 지친다', () => {
  let up = 0, down = 0; for (let s = 1; s <= 40; s++) { const C = K.newCareer({ pos: 6, seed: s }); K.answer(C, 0); const d = C.Q[0].d; assert.equal(C.Q[0].k, 'deal'); K.answer(C, 2); assert.ok(C.Q[0].d.left < d.left); C.Q[0].d.at > d.at ? up++ : down++; for (let i = 0; i < 9 && C.Q[0].k === 'deal'; i++) K.answer(C, Math.min(1, K.card(C).L.length - 1)); assert.equal(C.Q[0].k, 'signed'); assert.ok(C.money > 2500, `${C.money}`); assert.equal(C.pay, 3300); } assert.ok(up > 3 && down > 3, `${up} ${down}`);
});
test('트레이드는 7월 말까지 한 해에 한 번이고, 옮기면 구단과 상대가 바뀐다', () => {
  let yes = 0, no = 0; for (let s = 1; s <= 30; s++) { const C = fresh({ seed: s }), was = C.club, T = JSON.stringify(C.table); assert.ok(K.go(C, 'trade')); if (C.Q[0].k === 'notrade') { no++; assert.equal(C.trust, 61); } else { yes++; K.answer(C, 0); assert.notEqual(C.club, was); assert.notEqual(C.foe, C.club); assert.equal(C.F.trade, 1); assert.equal(JSON.stringify(C.table), T); assert.ok(CareerMatch && new CareerMatch(C)); } clear(C); assert.equal(K.go(C, 'trade'), false); }
  assert.ok(yes > 5 && no > 5, `${yes} ${no}`); const C = fresh(); while (C.stop < LIMIT) pass(C); clear(C); assert.match(way(C, 'trade').no, /7월 31일/);
});
test('여덟 시즌을 채우면 FA를 선언하거나 미룰 수 있고, 다시 얻으려면 네 시즌이 걸린다', () => {
  const at = (C) => C.Q[0]?.k === 'fa', step = (C) => { for (let n = 0; n < 6000 && !at(C); n++) C.Q.length ? K.answer(C, C.Q[0].k === 'scout' ? K.card(C).L.length - 1 : 0) : pass(C); assert.ok(at(C)); }; const C = fresh({ seed: 8 }); step(C); assert.ok(C.serv >= FA); K.answer(C, 1); clear(C); assert.ok(!C.fa); assert.match(way(C, 'fa').no, /내년 겨울/);
  step(C); K.answer(C, 0); assert.equal(C.Q[0].k, 'bids'); const B = C.Q[0].o, had = C.money; assert.equal(B.length, 4); assert.doesNotMatch(JSON.stringify(K.card(C)), BAD); K.answer(C, 1); K.answer(C, 0); assert.equal(C.club, B[1].id); assert.ok(C.fa && C.money > had); assert.equal(C.faAt, C.serv + 48); const end = C.deal.end, pay = C.pay; pass(C); until(C, () => C.stop === 0 && !C.post && C.year < end); if (C.year < end) assert.equal(C.pay, pay);
});
test('포지션을 바꾸면 한동안 수비가 느리고, 익으면 돌아온다', () => {
  const C = fresh(), v = K.powers(C).v; assert.equal(K.go(C, 'pos', 6), false); assert.ok(K.go(C, 'pos', 8)); assert.equal(C.pos, 8); assert.equal(C.pts, 52); assert.ok(K.powers(C).v < v); assert.equal(K.go(C, 'pos', 7), false); clear(C); for (let i = 0; i < 6; i++) { clear(C); K.advance(C); } assert.equal(C.fit, 0); const M = new CareerMatch(C); assert.equal(M.idx, 7);
});
test('스위치히터는 한 시즌 익힌 뒤 투수의 반대쪽 타석에서 더 잘 친다', () => {
  const C = fresh(), p = K.powers(C); assert.ok(K.go(C, 'sw')); assert.ok(K.powers(C).wide < p.wide); C.sw.n = LEARN; assert.ok(K.powers(C).wide > p.wide && K.powers(C).see < p.see); const side = new Set(); for (let s = 0; s < 12; s++) { const D = fresh({ seed: s }); K.go(D, 'sw'); D.stop = s % 5; const M = new CareerMatch(D, { seed: s }); playMatch(M, { max: 60, each: (M, x) => { if (x.sit?.user.bat) { assert.equal(M.left, !M.arm('away').left); side.add(M.left); } } }); } assert.equal(side.size, 2, '양쪽 타석에 모두 서 봄');
});
test('투타 겸업은 두 기록을 따로 쌓고, 오늘 할 일을 고를 수 있다', () => {
  for (const [pos, v] of [[6], [1, 9]]) { const C = fresh({ pos, seed: 5 }); assert.ok(K.go(C, 'two', v)); clear(C); assert.ok(K.dual(C)); const arm = K.isArm(C); for (let i = 0; i < 40; i++) { clear(C); K.today(C, i % 2 === 0); assert.equal(K.isArm(C), i % 2 === 0); assert.equal(C.goals.length, 2); K.spend(C); C.post ? K.postSim(C) : K.advance(C); } clear(C); assert.ok(C.S || C.T); K.today(C, arm); assert.equal(C.pos, pos); assert.equal(C.hist.length, C.two.hist.length); const o = other(C, ownWar); assert.ok(Math.abs(careerWar(C) - ownWar(C) - o) < 1e-9); K.today(C, !arm); const M = new CareerMatch(C, { seed: 4 }), { result: r } = playMatch(M, { max: 500, each() {} }); assert.ok(arm ? r.me.pa >= 3 : r.me.o > 0); C.post ? K.postDone(C, r.me, r.win, r.x) : K.advance(C, r.me, r.win, r.x); assert.doesNotMatch(JSON.stringify(K.card(C)), BAD); clear(C); assert.ok(K.go(C, 'untwo') || C.post || C.game); }
});
test('갖가지 결정을 섞어 은퇴까지 가도 깨지지 않고, 저장해도 앞날이 같다', () => {
  for (const pos of [3, 1]) { let a = K.newCareer({ pos, seed: 21 }), u = 7; const r = (n) => (u = (u * 16807) % 2147483647) % n; for (let n = 0; n < 700 && !a.done; n++) { let g = 0; while (a.Q.length) { assert.ok(++g < 300, '끝나지 않는 카드'); const c = K.card(a); assert.doesNotMatch(JSON.stringify([c.tag, c.h, c.p, c.chips, c.L]), BAD); K.answer(a, r(c.L.length)); } if (a.done) break; K.spend(a); for (const w of K.ways(a)) if (r(9) === 0) K.go(a, w.id, w.opts?.[r(w.opts.length)][0]); clear(a); if (r(3) === 0) K.today(a, !K.isArm(a)); if (n % 25 === 0) { const b = JSON.parse(JSON.stringify(a)); for (const C of [a, b]) C.post ? K.postSim(C) : K.advance(C); assert.deepEqual(a, b); } else a.post ? K.postSim(a) : K.advance(a); if (a.stop && !a.post) for (const x of a.table) assert.equal(x.w + x.l + x.t, Array.from({ length: a.stop }, (_, i) => K.landOf(a).games(i)).reduce((p, q) => p + q, 0)); } assert.ok(a.done && a.score > 0); }
});
test('예전에 저장한 선수도 이어서 할 수 있다', () => { const C = fresh(); for (let i = 0; i < 20; i++) pass(C); clear(C); for (const k of ['money', 'fit', 'sw', 'two', 'deal', 'faAt', 'last']) delete C[k]; K.fill(C); assert.ok(C.money >= 0); assert.ok(K.ways(C).length >= 6); pass(C); assert.doesNotMatch(JSON.stringify(K.card(C)), BAD); });
