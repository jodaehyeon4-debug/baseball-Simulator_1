// 미리 깔아 둔 판(src/game/deals.js)이 지금의 엔진과 맞는지: 상황마다 두 판씩 골라 옳게 해 보면 별 셋이어야 한다.
// 여기서 틀리면 엔진이나 상황을 고친 뒤 판을 다시 만들지 않은 것이다 → node tools/deals/bake.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL, deal, makeGame, playAce } from './headless.js';
import { needsBake, byLevel } from '../src/game/sits/index.js';
import { DEALS } from '../src/game/deals.js';

const L = ALL.filter(needsBake);
test('판이 필요한 상황에는 모두 판이 있다', () => { for (const s of L) for (const lv of byLevel(s) ? [0, 1, 2] : [0]) assert.ok(DEALS[s.id]?.[lv]?.length >= 6, `${s.id} 난이도 ${lv}: ${DEALS[s.id]?.[lv]?.length ?? 0}벌`); assert.deepEqual(Object.keys(DEALS).filter((id) => !L.some((s) => s.id === id)), []); });
for (const [n, s] of L.entries()) test(`${s.id}: 깔아 둔 판에서 옳게 고르면 별 셋`, () => { for (const [i, lv] of [[1, 1], [7, n % 3]]) { const D = DEALS[s.id][byLevel(s) ? lv : 0], r = playAce(makeGame({ level: lv }), deal(s, { level: lv, set: D[(i + n) % D.length] }), { think: 0.5 }); assert.ok(r.done, '끝나지 않음'); assert.equal(r.res.stars, 3, `${r.res.title} (난이도 ${lv}, 씨앗 ${D[(i + n) % D.length].s})`); } });
