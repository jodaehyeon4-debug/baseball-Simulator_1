// 잘 맞은 타구의 컷씬: 언제 나오고, 언제 끝나고, 넘기거나 꺼도 경기가 그대로 이어지는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { worth } from '../src/game/cutscene.js';
import { ace, byId, deal, makeGame } from './headless.js';

// 타격 연습에서 공 몇 개를 치며 컷씬이 떴는지 적음. tap: 뜨고 나서 이만큼 뒤에 넘김
function swing({ films = true, tap = null, seed = 11, id = 'x-bat' } = {}) {
  const g = makeGame({ level: 1 }), L = [], st = {}; g.films = films; g.load(deal(byId(id), { seed, level: 1 })); g.act('start'); let P = null, f = null, t = 0;
  while (t < 160 && g.mode !== 'result') {
    if (g.mode === 'replay' || g.mode === 'verdict') g.act('skip'); ace(g, st, 0.4); g.frame(1 / 60); t += 1 / 60; if (g.play.batted && g.play !== P) { P = g.play; L.push({ kind: worth(P, P.h), film: null, t: 0 }); } if (g.film) { const x = L.at(-1); x.film = g.film.kind; x.t += 1 / 60; if (tap !== null && g.film !== f && x.t > tap) { f = g.film; g.act('skip'); assert.equal(g.film, null); } }
  }
  assert.equal(g.mode, 'result', '끝까지 감'); assert.equal(g.film, null); return L;
}
const seeds = [11, 12, 13], all = (o) => seeds.flatMap((seed) => swing({ ...o, seed }));
test('잘 맞은 공에만 뜨고 9초 안에 끝난다', () => { const L = all(); assert.ok(L.length > 5, `${L.length}`); for (const x of L) { assert.equal(!!x.film, !!x.kind); if (x.film) assert.ok(x.t < 9, `${x.t}`); } });
test('홈런 치기에서는 맞는 순간만 짧게 보여 준다', () => { const L = all({ id: 'x-derby' }); assert.ok(L.some((x) => x.film === 'hr')); for (const x of L) assert.ok(x.t < 1.2, `${x.t}`); });
test('넘기면 바로 경기로 돌아온다', () => { const L = all({ tap: 0.4, id: 'x-derby' }); assert.ok(L.some((x) => x.film)); for (const x of L) assert.ok(x.t < 0.55, `${x.t}`); });
test('설정에서 끄면 뜨지 않는다', () => { for (const x of all({ films: false, id: 'x-derby' })) assert.equal(x.film, null); });
