import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/game/career.js';
import { matesOf, ovrOf, syncMates, trace, yearOf } from '../src/game/mate.js';
import { opsOf } from '../src/game/stats.js';
import { CLUBS, setClubs } from '../src/game/league.js';
import { CareerMatch } from '../src/game/carmatch.js';
import { other } from '../src/game/front.js';
import { playMatch } from './headless.js';

let turn = 0;
const clear = (C) => { let n = 0; while (C.Q.length) { const c = K.card(C); assert.ok(c.h !== undefined && !/undefined|NaN|null/.test(c.h + c.p), c.h + c.p); K.answer(C, turn++ % c.L.length); if (n++ > 200) throw new Error('카드가 끝나지 않음 ' + C.Q[0]?.k); } };
const run = (C, years) => { const end = C.year + years; let n = 0; while (!C.done && C.year < end && n++ < 2000) { clear(C); if (C.done) break; K.spend(C); C.post ? K.postSim(C) : K.advance(C); } clear(C); return C; };
const make = (o, y) => run(K.newCareer(o), y);

test('키운 만큼 해마다의 능력과 성적이 길로 남고, 전에 저장한 선수도 되짚을 수 있다', () => {
  const C = make({ name: '첫째', pos: 6, type: 'pow', seed: 11 }, 8), T = trace(C); assert.equal(T.P.length, C.hist.length + 1); T.P.slice(0, -1).forEach((p, i) => { assert.equal(p.y, i + 1); assert.deepEqual(p.A, C.hist[i].A); assert.equal(p.club, C.hist[i].club); });
  const O = JSON.parse(JSON.stringify(C)); for (const h of O.hist) delete h.A; const B = trace(O).P.map((p) => ovrOf(p.A, 6)), R = T.P.map((p) => ovrOf(p.A, 6)); assert.ok(B[0] < B.at(-1)); B.forEach((o, i) => assert.ok(Math.abs(o - R[i]) < 12, `${B} / ${R}`));
});
test('먼저 키운 선수가 라이벌이 되어 그때의 능력과 1군에 오른 때를 따라간다', () => {
  const A = make({ name: '첫째', pos: 6, type: 'con', seed: 21 }, 7), C = K.newCareer({ name: '둘째', pos: 8, type: 'spd', seed: 22, club: 'knights', mates: [A, null, null] }); assert.equal(C.rival.name, '첫째'); assert.equal(C.club, 'knights'); let seen = 0;
  for (let y = 1; y <= 6 && !C.done; y++) { const p = A.hist[y - 1]; if (C.rival.lvl || C.stop) seen++; const o = ovrOf(C.rival.A, 6); assert.ok(o >= ovrOf(p.A, 6) - 9 && o <= ovrOf(p.A, 6) + 13, `${y}년차 ${o} / ${ovrOf(p.A, 6)}`); if (C.rival.club !== C.rival.alt) assert.equal(C.rival.club, p.club); assert.notEqual(C.rival.club, C.club); run(C, 1); }
  assert.ok(C.rival.hist.length >= 3); const top = A.hist.findIndex((h) => h.S[1].g > 20) + 1, his = C.rival.hist[0].y; assert.ok(Math.abs(top - his) <= 1, `${top} ${his}`);
});
test('라이벌의 성적은 실제로 남긴 성적과 비슷하다', () => {
  let d = 0, n = 0; for (let s = 0; s < 6; s++) { const A = make({ pos: 6, type: ['con', 'pow', 'spd'][s % 3], seed: 300 + s }, 10), C = run(K.newCareer({ pos: 4, seed: 400 + s, mates: [A] }), 10); for (const h of C.rival.hist) { const g = A.hist.find((x) => x.y === h.y); if (g?.S[1].pa > 350 && h.S.pa > 350) { d += opsOf(h.S) - opsOf(g.S[1]); n++; } } } assert.ok(n > 15, n); assert.ok(Math.abs(d / n) < 0.06, `평균 차이 ${(d / n).toFixed(3)}`);
});
test('직접 뛰어서 능력보다 훨씬 잘한 선수는 라이벌로도 더 강하다', () => {
  const A = make({ pos: 6, seed: 31 }, 6), B = JSON.parse(JSON.stringify(A)); for (const h of B.hist) { const s = h.S[1]; s.h += Math.floor(s.ab * 0.12); s.hr += Math.floor(s.ab * 0.06); } const e = (X) => trace(X).P.reduce((s, p) => s + p.e, 0); assert.ok(e(B) > e(A) + 10, `${e(B)} ${e(A)}`);
});
test('아직 뛰지 않은 해는 내다보고, 은퇴한 뒤에는 사라진다', () => {
  const A = make({ pos: 6, seed: 41 }, 4), T = trace(A), far = yearOf(T, 12); assert.ok(far.guess && ovrOf(far.A, 6) >= ovrOf(T.P.at(-1).A, 6)); assert.ok(ovrOf(yearOf(T, 21).A, 6) < ovrOf(far.A, 6) + 3); assert.equal(yearOf(T, 23), null); K.retire(A); assert.equal(yearOf(trace(A), 6), null);
  const C = K.newCareer({ pos: 7, seed: 42, mates: [A] }); run(C, 8); assert.equal(C.rival.out, true); assert.equal(C.rival.lvl, 0);
});
test('라이벌이 은퇴하면 아직 뛰는 다른 선수가 라이벌이 된다', () => {
  const A = make({ name: '첫째', pos: 6, seed: 51 }, 3), B = make({ name: '둘째', pos: 1, type: 'vel', seed: 52 }, 9); K.retire(A); const C = K.newCareer({ pos: 6, seed: 53, mates: [A, B], rival: 51 }); assert.equal(C.rival.name, '첫째'); assert.equal(C.peers.length, 1); run(C, 6); assert.equal(C.rival.name, '둘째'); assert.equal(C.peers[0].name, '첫째');
});
test('투수를 키우는 동안 타자가, 타자를 키우는 동안 투수가 상대로 나온다', () => {
  const A = make({ name: '타자', pos: 8, type: 'pow', seed: 61 }, 8), B = make({ name: '투수', pos: 1, type: 'vel', seed: 62 }, 8);
  for (const [pos, m, at] of [[1, A, 7], [6, B, 0]]) { const C = run(K.newCareer({ pos, seed: 63, club: 'knights', mates: [m] }), 5); C.lvl = 1; C.rival.lvl = 1; C.rival.out = false; if (m === B) C.rival.role = 'start'; C.foe = C.rival.club; if (C.land || C.rival.land) continue; const f = K.faceOff(C); assert.equal(f.guest.name, m.name); assert.equal(f.guest.i, at); setClubs(C.club, C.foe, f); const M = new CareerMatch(C, { seed: 5 }); playMatch(M, { level: 1, each: () => {} }); assert.ok(M.done); }
  setClubs(); const C = K.newCareer({ pos: 6, seed: 64, mates: [B] }); C.rival.lvl = C.lvl = 1; C.rival.role = 'close'; C.foe = C.rival.club; const M = new CareerMatch(C, { seed: 6 }); assert.equal(M.guest.i, 12); setClubs();
});
test('투타 겸업을 해도 라이벌은 한 명이고 한 번만 뛴다', () => {
  const A = make({ name: '첫째', pos: 6, seed: 71 }, 8), C = run(K.newCareer({ pos: 6, seed: 72, club: 'otters', mates: [A] }), 3); if (!C.two) K.go(C, 'two', '1'); clear(C); if (!C.two) return; const v = C.rival; other(C, () => assert.equal(C.rival, v)); assert.equal(C.rival, v); run(C, 2); assert.ok(C.rival.hist.every((h) => h.S.pa < 780), JSON.stringify(C.rival.hist.map((h) => h.S.pa)));
});
test('앞선 선수를 더 키우면 라이벌의 길도 늘고, 지워도 라이벌은 남는다', () => {
  const A = make({ pos: 6, seed: 81 }, 3), C = K.newCareer({ pos: 6, seed: 82, mates: [A] }), n = C.rival.P.length; run(A, 3); assert.equal(syncMates(C, [A, C]), 1); assert.ok(C.rival.P.length > n); assert.equal(syncMates(C, [A, C]), 0); syncMates(C, [null, C]); run(C, 5); assert.ok(matesOf(C).length);
});
test('여덟 명이 함께 뛰는 긴 커리어도 저장하고 이어 할 수 있다', () => {
  const L = Array.from({ length: 8 }, (_, i) => make({ name: `선수${i + 1}`, pos: i + 1, seed: 900 + i }, 22)); let C = K.newCareer({ pos: 9, seed: 99, mates: L }); assert.equal(C.peers.length, 7); run(C, 5); const J = JSON.stringify(C); assert.ok(J.length < 260000, J.length); C = JSON.parse(J); run(C, 20); assert.ok(C.done); assert.ok(matesOf(C).every((v) => v.club === null || CLUBS[v.club]));
});
