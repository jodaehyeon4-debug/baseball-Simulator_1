// 열 구단의 선수들: 이름과 번호, 구종과 폼, 만날 때마다 바뀌는 선발, 라이벌과 개인 타이틀 경쟁자
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/game/career.js';
import { CareerMatch } from '../src/game/carmatch.js';
import { IDS, setClubs } from '../src/game/league.js';
import { everyone, squadOf } from '../src/game/players.js';
import { nameOf } from '../src/game/roster.js';
import { SoloMatch } from '../src/game/solo.js';
import { traitOf } from '../src/game/squad.js';
import { PITCHES } from '../src/play/pitches.js';
import { FORM } from '../src/sim/pitching.js';

test('리그의 모든 선수는 이름이 다르고, 한 구단 안에서는 번호도 다르다', () => {
  const all = IDS.flatMap((id) => everyone(id).map((x) => x.name)); assert.equal(all.length, 170); assert.equal(new Set(all).size, 170);
  for (const id of IDS) { const n = everyone(id).map((x) => x.num); assert.equal(new Set(n).size, n.length, id); }
});
test('한 구단 안에 두 글자 이름이 같은 선수가 없다', () => { for (const id of IDS) { const L = everyone(id).map((x) => x.name).filter((n) => n.length === 3).map((n) => n.slice(1)); assert.equal(new Set(L).size, L.length, id); } });
test('투수의 폼과 구종은 모두 게임에 있는 것이고, 타순은 아홉 명이다', () => {
  for (const id of IDS) for (let t = 0; t < 5; t++) { const Q = squadOf(id, t); assert.equal(new Set(Q.order).size, 9); for (const i of [0, 10, 11, 12]) { const A = Q.staff[i]; assert.ok(A.form === 'Pitch_A' || FORM[A.form], A.form); assert.ok(A.say); for (const p of A.arms || []) assert.ok(PITCHES[p], p); } for (const i of Q.order) { const b = Q.bats[i]; assert.ok(traitOf(b)); for (const k of ['pow', 'eye', 'spd']) assert.ok(Math.abs(b[k]) <= 1.3); } }
});
test('구단마다 타선의 빛깔이 다르고, 선발은 다섯 번 동안 겹치지 않는다', () => {
  const m = (id, k) => squadOf(id).order.reduce((s, i) => s + squadOf(id).bats[i][k], 0) / 9; assert.ok(m('climbers', 'pow') > m('cranes', 'pow') + 0.3); assert.ok(m('otters', 'eye') > m('climbers', 'eye') + 0.5); assert.ok(m('cranes', 'spd') > m('knights', 'spd') + 0.3);
  for (const id of IDS) assert.equal(new Set([0, 1, 2, 3, 4].map((t) => squadOf(id, t).list[0].name)).size, 5);
});
test('커리어 경기의 상대는 그 구단의 선수들이다', () => {
  const C = K.newCareer({ pos: 6, seed: 3 }); C.rival.club = 'otters'; for (const f of ['falcons', 'anchors']) { C.foe = f; const M = new CareerMatch(C, { seed: 5 }), Q = squadOf(f, K.faceOff(C).turn); assert.deepEqual(M.ord.away, Q.order); assert.deepEqual(M.arm('away').arms, Q.staff[0].arms); assert.equal(M.bat('away', 4), Q.bats[4]); }
});
test('라이벌의 구단을 만나면 라이벌이 그 자리에 나온다', () => {
  for (const pos of [6, 1]) { const C = K.newCareer({ pos, seed: 3 }); C.foe = C.rival.club; const F = K.faceOff(C); assert.equal(F.guest.i, pos - 1); setClubs(C.club, C.foe, F); assert.equal(nameOf('away', pos - 1), C.rival.name); const M = new CareerMatch(C, { seed: 5 }); if (pos === 6) assert.deepEqual(M.bat('away', 5), F.guest.bat); C.rival.lvl = 1; assert.equal(K.faceOff(C).guest, null); }
  setClubs();
});
test('개인 타이틀을 다투는 선수는 그 구단에 정말 있는 선수다', () => { for (const pos of [1, 6]) for (let s = 0; s < 8; s++) { const C = K.newCareer({ pos, seed: s }); for (const x of C.race) assert.ok(everyone(x.club).some((p) => p.name === x.name), x.name); C.race[0].name = '없는사람'; K.fill(C); assert.ok(everyone(C.race[0].club).some((p) => p.name === C.race[0].name)); } });
test('나 홀로 경기를 이어서 해도 상대가 그대로다', () => { const M = new SoloMatch({ innings: 3, foe: 'storms', turn: 2, seed: 4 }), N = SoloMatch.load(M.save()); assert.deepEqual(N.teams, M.teams); assert.deepEqual(N.ord, M.ord); const old = M.save(); delete old.teams; assert.equal(SoloMatch.load(old).teams.away[0], 'wolves'); });
