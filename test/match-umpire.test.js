// 심판으로 뛰는 경기: 엔진의 정답대로 부르면 모두 맞아야 하고, 이름이 불린 주자의 플레이만 물어봐야 한다
import test from 'node:test';
import assert from 'node:assert/strict';
import { UmpMatch } from '../src/game/umpmatch.js';
import { playMatch } from './headless.js';

const judge = (wrong) => (g) => { const P = g.play, s = g.sit; if (!['set', 'live'].includes(g.mode) || g.call) return; if (s.free) { if (P.t > (P.hitT ?? P.windT ?? s.wait) + 2.5) g.act('call', s.c.yes || P.ifly ? s.calls[0] : 'none'); return; } const a = P.asks.find((x) => !x.done); if (a && P.t - a.t > 0.25) g.act('call', wrong ? s.calls.find((c) => c !== a.truth) : a.truth); };

test('정답대로 부르는 심판은 모두 맞는다', () => {
  let n = 0; const M = new UmpMatch({ seed: 137, level: 1 }), r = playMatch(M, { hand: judge(false), each: (M, x) => { if (!x.after) return; n++; assert.notEqual(x.after.good, false, x.sit.goal + ' ' + x.after.title); if (x.sit.kind === 'base') assert.ok(x.sit.o.askWho, '누구의 플레이인지 정해지지 않음'); } });
  assert.ok(r.result); assert.ok(n >= 8, '내 차례가 너무 적음 ' + n); assert.equal(r.result.my.ok, r.result.my.n);
});
test('반대로 부르면 틀린 것으로 세고, 경기는 비디오 판독대로 이어져 끝까지 간다', () => { const M = new UmpMatch({ seed: 211, level: 1 }), r = playMatch(M, { hand: judge(true) }); assert.ok(r.result); assert.ok(r.result.my.ok < r.result.my.n * 0.5, `${r.result.my.ok}/${r.result.my.n}`); });
