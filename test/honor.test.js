// 커리어 모드의 기록 셈(wRC+, WAR), 타순, 업적과 칭호, 개인 타이틀 경쟁, 예전 저장 자료 옮기기
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/game/career.js';
import { ACH, TITLES, careerWar, honors, legends, listOf, mark, ranksOf } from '../src/game/honor.js';
import { boards } from '../src/game/race.js';
import { avgOf, eraOf, lineOf, sample, warOf, wrcOf } from '../src/game/stats.js';
import { CareerMatch } from '../src/game/carmatch.js';
import { rng } from '../src/sim/base.js';
import { makeGame } from './headless.js';

const level = (v) => Object.fromEntries(['con', 'pow', 'eye', 'spd', 'glv', 'arm', 'vel', 'ctl', 'brk', 'sta', 'hrt'].map((k) => [k, v]));
const run = (C, n, each) => { for (let i = 0; i < n && !C.done; i++) { while (C.Q.length) K.answer(C, 0); K.spend(C); each?.(C); C.post ? K.postSim(C) : K.advance(C); } while (C.Q.length) K.answer(C, 0); return C; };

test('보통 1군 선수의 wRC+는 100쯤이고, 잘 치는 선수는 훨씬 높다', () => {
  const at = (v) => { const s = sample({ A: level(v), pos: 6, lvl: 1 }, 14400, rng(5)); return [wrcOf(s), warOf(Object.fromEntries(Object.entries(s).map(([k, x]) => [k, x / 100])), { glv: v })]; }, a = at(62), b = at(80);
  assert.ok(a[0] > 88 && a[0] < 116, `wRC+ ${a[0]}`); assert.ok(b[0] > a[0] + 20, `${a[0]} ${b[0]}`); assert.ok(a[1] > 0.5 && a[1] < 4, `WAR ${a[1]}`); assert.ok(b[1] > a[1] + 1.5);
});
test('기록이 없으면 모두 0이고 셈이 깨지지 않는다', () => { for (const arm of [false, true]) { const s = lineOf(arm); for (const v of [avgOf(s), eraOf(s), wrcOf(s), warOf(s, { pos: arm ? 1 : 6 })]) assert.ok(Number.isFinite(v)); } });

test('못하면 아래 타순에 머물고 잘하면 위로 올라간다', () => {
  const mean = (v) => { let s = 0; const N = 12; for (let i = 1; i <= N; i++) { const C = K.newCareer({ pos: 6, type: 'con', seed: i }); for (let k = 0; k < 14; k++) { for (const a in C.A) C.A[a] = v; C.Q = []; C.post ? K.postSim(C) : K.advance(C); } s += C.rung; assert.ok(K.orderOf(C) >= 1 && K.orderOf(C) <= 9); } return s / N; };
  const lo = mean(40), hi = mean(85); assert.ok(hi > lo + 2, `${lo} ${hi}`); assert.ok(hi > 4.5, `${hi}`);
});
test('타순이 오르면 경기에서도 그 자리에서 친다', () => { const C = K.newCareer({ pos: 6, seed: 3 }); for (const r of [0, 3, 6]) { C.rung = r; const M = new CareerMatch(C, { seed: 9 }); assert.equal(M.ord.home.indexOf(M.idx) + 1, K.orderOf(C)); } });

test('업적의 이름과 칭호는 겹치지 않고, 조건은 숫자로 나온다', () => {
  assert.equal(new Set(Object.values(ACH).map((a) => a.t)).size, Object.keys(ACH).length); for (const arm of [false, true]) { const L = listOf(arm).filter((a) => a.title).map((a) => a.title); assert.equal(new Set(L).size, L.length); }
  for (const pos of [1, 6]) { const C = K.newCareer({ pos, seed: 5 }); for (const a of listOf(pos === 1)) assert.ok(Number.isFinite(+a.v(C)), a.t); assert.ok(honors(C).length < 3, '시작하자마자 업적을 여러 개 받음'); }
});
test('하지 않은 일로 업적을 받지 않는다', () => { for (const pos of [1, 6]) { const F = mark({}, new CareerMatch(K.newCareer({ pos, seed: 7 }), { seed: 1 }).mine_(), pos === 1, {}); assert.deepEqual(Object.entries(F).filter(([, v]) => v), []); } });
test('업적은 한 번만 주고, 가진 칭호만 달 수 있다', () => {
  const C = run(K.newCareer({ pos: 6, seed: 8 }), 60), got = Object.keys(C.ach); assert.ok(got.length > 3); assert.ok(!honors(C).some((a) => got.includes(a.id)));
  const no = TITLES.find((a) => !C.ach[a.id]); C.title = null; K.wear(C, no.id); assert.equal(C.title, null); const ok = TITLES.find((a) => C.ach[a.id]); if (ok) { K.wear(C, ok.id); assert.equal(C.title, ok.id); }
});
test('개인 타이틀 순위표는 차례대로이고 내 순위가 맞다', () => {
  for (const pos of [1, 6]) run(K.newCareer({ pos, seed: 4 }), 40, (C) => { if (C.post) return; for (const b of boards(C)) { if (b.rank) assert.ok(b.L[b.rank - 1].me, `${b.t} ${b.rank}`); } });
});
test('은퇴한 선수에게 점수와 통산 순위가 있다', () => { const C = run(K.newCareer({ pos: 6, seed: 2 }), 600); assert.ok(C.done && C.score > 0 && Number.isFinite(careerWar(C))); for (const x of ranksOf(C)) assert.ok(x.rank >= 1 && x.rank <= 31); });

test('통산 순위표는 많은 차례대로이고, 이름이 겹치지 않는다', () => { for (const k of ['h', 'hr', 'rbi', 'sb', 'w', 'k', 'sv']) { const L = legends(k); assert.ok(L.length >= 20); assert.equal(new Set(L.map((x) => x.name)).size, L.length); for (let i = 1; i < L.length; i++) assert.ok(L[i].v <= L[i - 1].v, k); } });
test('새 기능이 없던 때의 저장도 그대로 이어서 할 수 있다', () => {
  const C = run(K.newCareer({ pos: 6, seed: 6 }), 20), T = JSON.stringify(C.T), old = JSON.parse(JSON.stringify(C)); for (const k of ['rung', 'hot', 'peak', 'streak', 'F', 'ach', 'title', 'fans', 'stage', 'rival', 'race', 'moved', 'score', 'fame']) delete old[k];
  K.fill(old); assert.equal(JSON.stringify(old.T), T); run(old, 30); assert.doesNotMatch(JSON.stringify([boards(old), old.fans, old.rung]), /NaN|undefined|null/);
});

test('높이 뜬 파울을 치고 1루를 지나도 내 타석은 끝나지 않는다', () => {
  let n = 0; for (let s = 1; s < 60 && n < 12; s++) {
    const M = new CareerMatch(K.newCareer({ pos: 6, seed: s }), { seed: s * 3 + 1 }); let x; for (let i = 0; i < 60; i++) { x = M.step(); if (x.sit || x.over) break; } if (!x.sit?.user?.bat) continue;
    const g = makeGame({ level: 1 }); g.load(x.sit); g.M = M; g.act('start'); g.mineDone = () => { g.mode = 'x'; }; const P = g.play, at = M.at.home; let t = 0; while (P.phase !== 'flight' && t < 20) { g.frame(1 / 60); t += 1 / 60; }
    P.hit({ speed: 34, angle: 55, spray: 100, rpm: 2200 }); while (t < 60 && g.play === P && g.mode !== 'x') { if (g.asking) g.act('go'); g.frame(1 / 60); t += 1 / 60; }
    if (P.dead === 'foul') { n++; assert.equal(M.at.home, at, `씨앗 ${s}: 다음 타자로 넘어감`); }
  } assert.ok(n >= 5, `파울 ${n}번`);
});
