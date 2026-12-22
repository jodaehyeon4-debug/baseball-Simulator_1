// 주자와 심판의 상황: 옳게 고르면 별 셋, 반대로 고르면 별이 줄고 까닭을 알려 주는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSits } from './checks.js';
import { makeGame, playOut, deal, byId } from './headless.js';

checkSits(test, ['R', 'U']);

test('뜬공에 무작정 뛴 주자는 아웃되고, 다시 밟아야 하는 까닭을 알려 준다', () => { const p = ['go', 'go', 'go', 'go']; p.keep = true; const r = playOut(makeGame(), 'r1-liner', { plan: p }); assert.ok(r.done); assert.ok(r.res.stars < 3, r.res.title); assert.ok(r.res.why?.length > 10, '까닭이 없음'); });
test('1루심이 모두 반대로 판정하면 별이 없고, 판마다 무엇이 맞았는지 보여 준다', () => {
  const g = makeGame(); let res = null; g.onResult = (r) => { res = r; }; g.load(deal(byId('u1-force') || byId('u3-line'), { seed: 5, level: 1 })); g.act('start'); let t = 0;
  while (t < 240 && !res) { if (g.mode === 'verdict' || g.mode === 'replay') g.act('skip'); const a = g.play.asks.find((x) => !x.done); if (['set', 'live'].includes(g.mode) && !g.call && a && g.play.t - a.t > 0.2) g.act('call', (g.sit.calls || []).find((c) => c !== a.truth)); g.frame(1 / 60); t += 1 / 60; }
  assert.ok(res, '끝나지 않음'); assert.equal(res.stars, 0); assert.ok(g.got.length >= 3 && g.got.every((x) => !x.ok), JSON.stringify(g.got.map((x) => x.ok)));
});
