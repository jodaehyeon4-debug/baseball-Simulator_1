// 커리어 모드: 시즌과 경력의 셈, 직접 뛰는 한 경기, 저장하고 이어서 하기
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/game/career.js';
import { farSum } from '../src/game/abroad.js';
import { CareerMatch } from '../src/game/carmatch.js';
import { IDS, rosterOf } from '../src/game/league.js';
import { playMatch } from './headless.js';

const WHO = [[6, 'con'], [3, 'pow'], [8, 'spd'], [2, 'glv'], [1, 'vel'], [1, 'ctl'], [1, 'brk']], BAD = /undefined|NaN|\[object/;
// 알림을 읽고, 점수를 쓰고, 모든 경기를 맡기며 은퇴할 때까지
function live(pos, type, seed, each) { const C = K.newCareer({ pos, type, seed }); let turn = 0; for (let n = 0; n < 600 && !C.done; n++) { while (C.Q.length) { const c = K.card(C); assert.ok(c.h && c.L.length); assert.doesNotMatch(JSON.stringify([c.tag, c.h, c.p, c.chips, c.L]), BAD); K.answer(C, (n + turn++) % c.L.length); } if (C.done) break; K.spend(C); C.prep = C.tired > 60 ? 'rest' : 'train'; if (C.post) K.postSim(C); else K.advance(C); each?.(C); } return C; }

test('어떤 선수로 시작해도 은퇴까지 간다', () => {
  for (const [pos, type] of WHO) for (const seed of [1, 2, 3]) {
    const C = live(pos, type, seed, (C) => { for (const k in C.A) assert.ok(C.A[k] >= 30 && C.A[k] <= 99); for (const x of C.table) assert.equal(x.w + x.l + x.t, Array.from({ length: C.stop }, (_, i) => K.landOf(C).games(i)).reduce((p, q) => p + q, 0), '순위표의 경기 수'); assert.ok(C.trust >= 0 && C.trust <= 100); });
    assert.ok(C.done, '은퇴하지 못함'); assert.ok(C.age >= 40); assert.ok(C.T[1].g + farSum(C, 'g') > 300, `1군 ${C.T[1].g}경기`); assert.ok(C.hist.length >= 15); if (pos > 1) { const a = K.avgOf(C.T[1]); assert.ok(a > 0.24 && a < 0.36, `통산 타율 ${a}`); } else assert.ok(K.eraOf(C.T[1]) > 1.2 && K.eraOf(C.T[1]) < 5, `통산 평균자책점 ${K.eraOf(C.T[1])}`);
  }
});
test('저장한 자료를 다시 읽어도 앞날이 똑같다', () => { const a = K.newCareer({ pos: 4, seed: 9 }); for (let i = 0; i < 5; i++) K.advance(a); const b = JSON.parse(JSON.stringify(a)); for (let i = 0; i < 9; i++) { a.post ? K.postSim(a) : K.advance(a); b.post ? K.postSim(b) : K.advance(b); } assert.deepEqual(a, b); });
test('훈련 점수가 모자라면 오르지 않고, 높을수록 비싸다', () => { const C = K.newCareer({ seed: 4 }); C.pts = 0; assert.equal(K.train(C, 'con'), false); C.pts = 1000; const v = C.A.con; assert.ok(K.train(C, 'con')); assert.equal(C.A.con, v + 1); assert.ok(K.costOf(45) < K.costOf(65) && K.costOf(65) < K.costOf(92)); K.spend(C); assert.ok(C.pts < 15 || Object.values(C.A).every((x) => x === 99)); });
test('능력이 오르면 경기 속 솜씨도 좋아진다', () => { const at = (pos, v) => { const C = K.newCareer({ pos, seed: 1 }); for (const k in C.A) C.A[k] = v; C.lvl = 1; return K.powers(C); }, a = at(6, 45), b = at(6, 90), p = at(1, 45), q = at(1, 90); for (const k of ['wide', 'power', 'run', 'v', 'arm']) assert.ok(b[k] > a[k], k); assert.ok(b.see < a.see); assert.ok(q.kmh > p.kmh + 5 && q.loose < p.loose && q.skill < p.skill && q.sta > p.sta); });
test('구단마다 이름과 번호가 겹치지 않는 선수 열세 명이 있다', () => { for (const id of IDS) { const L = rosterOf(id); assert.equal(L.length, 13); assert.equal(new Set(L.map((x) => x.name)).size, 13); assert.equal(new Set(L.map((x) => x.num)).size, 13); assert.deepEqual(L, rosterOf(id)); } });

const book = (M) => { for (const t of ['away', 'home']) assert.equal(M.runs[t].reduce((a, v) => a + (v || 0), 0), M.st.score[t], '점수판의 합'); };
test('확률로 넘긴 경기의 점수와 기록이 맞는다', () => {
  let runs = 0; const N = 200; for (let s = 0; s < N; s++) { const M = new CareerMatch(K.newCareer({ pos: 6, seed: s }), { seed: s * 31 + 5 }); M.want = () => null; for (let i = 0; i < 50; i++) if (M.step().over) break; assert.ok(M.done); book(M); assert.equal(M.box.home.reduce((a, b) => a + b.r, 0), M.st.score.home); assert.equal(M.staff.home.reduce((a, b) => a + b.r, 0), M.st.score.away); runs += M.st.score.home + M.st.score.away; } assert.ok(runs / N > 6.5 && runs / N < 11, `한 경기 ${runs / N}점`);
});
for (const [name, pos, type, role] of [['유격수', 6, 'con'], ['포수', 2, 'glv'], ['중견수', 8, 'spd'], ['중간 투수', 1, 'vel', 'mid'], ['선발 투수', 1, 'ctl', 'start'], ['마무리 투수', 1, 'brk', 'close']]) test(`${name}로 한 경기를 끝까지 뛴다`, () => {
  const C = K.newCareer({ pos, type, seed: 12 }); if (role) C.role = role; const M = new CareerMatch(C, { seed: 77 }), n = {}; const { result: r } = playMatch(M, { max: 500, each: (M, x) => { book(M); if (x.recap) assert.doesNotMatch(JSON.stringify(x.L), BAD); if (x.after) { const u = x.sit.user, k = u.bat ? 'bat' : u.pitch ? 'pitch' : u.F ? 'field' : 'run'; n[k] = (n[k] || 0) + 1; assert.ok(x.after.title); assert.doesNotMatch(JSON.stringify([x.after.title, x.after.sub, x.after.why]), BAD); if (pos > 1 && u.F) assert.equal(u.F, pos); } } });
  assert.ok(r); if (pos > 1) { assert.ok(n.bat >= 3 && n.bat === r.me.pa, `${n.bat} ${r.me.pa}`); assert.ok(!n.pitch); } else { assert.ok(n.pitch >= 3 && !n.bat && !n.field); assert.ok(r.me.o > 0); if (role === 'close') assert.ok(M.from >= 1 && M.from <= 3); } const q = C.Q.length; K.advance(C, r.me, r.win); assert.ok(C.Q.length > q); assert.equal(C.stop, 1);
});
test('뛰던 경기를 저장하고 그 자리에서 이어서 한다', () => { const C = K.newCareer({ pos: 6, seed: 3 }), M = new CareerMatch(C, { seed: 8 }); for (let i = 0; i < 5; i++) { const x = M.step(); if (x.sit) M.quick(); } const N = CareerMatch.load(JSON.parse(JSON.stringify(M.save())), C); assert.deepEqual(N.st, M.st); assert.deepEqual(N.box, M.box); assert.equal(playMatch(N, { max: 500, each() {} }).result.me.pa >= 3, true); assert.equal(CareerMatch.load({ v: 1 }, C), null); });
