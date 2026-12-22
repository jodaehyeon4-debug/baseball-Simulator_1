// 심판으로 뛰는 경기: 엔진의 정답대로 부르면 모두 맞아야 하고, 이름이 불린 주자의 플레이만 물어봐야 한다
import test from 'node:test';
import assert from 'node:assert/strict';
import { UmpMatch } from '../src/game/umpmatch.js';
import { playMatch, makeGame } from './headless.js';

const judge = (wrong) => (g) => { const P = g.play, s = g.sit; if (!['set', 'live'].includes(g.mode) || g.call) return; if (s.free) { if (P.t > (P.hitT ?? P.windT ?? s.wait) + 2.5) g.act('call', s.c.yes || P.ifly ? s.calls[0] : 'none'); return; } const a = P.asks.find((x) => !x.done); if (a && P.t - a.t > 0.25) g.act('call', wrong ? s.calls.find((c) => c !== a.truth) : a.truth); };

test('정답대로 부르는 심판은 모두 맞는다', () => {
  let n = 0; const M = new UmpMatch({ seed: 137, level: 1 }), r = playMatch(M, { hand: judge(false), each: (M, x) => { if (!x.after) return; n++; assert.notEqual(x.after.good, false, x.sit.goal + ' ' + x.after.title); if (x.sit.kind === 'base') assert.ok(x.sit.o.askWho, '누구의 플레이인지 정해지지 않음'); } });
  assert.ok(r.result); assert.ok(n >= 8, '내 차례가 너무 적음 ' + n); assert.equal(r.result.my.ok, r.result.my.n);
});
test('반대로 부르면 틀린 것으로 세고, 경기는 비디오 판독대로 이어져 끝까지 간다', () => { const M = new UmpMatch({ seed: 211, level: 1 }), r = playMatch(M, { hand: judge(true) }); assert.ok(r.result); assert.ok(r.result.my.ok < r.result.my.n * 0.5, `${r.result.my.ok}/${r.result.my.n}`); });
// 라인 판정처럼 제 장면 목록(shots)을 가진 상황으로 경기가 끝나고, 보여 줄 명장면은 다른 판일 때 멈추던 것
test('경기가 끝난 뒤의 명장면은 마지막 상황의 장면 목록을 쓰지 않는다', () => {
  const g = makeGame({ level: 1 }), hand = judge(false); let t = 0; g.startMatch(new UmpMatch({ seed: 137, level: 1, innings: 1 }));
  while (t < 900 && g.mode !== 'result') { if (['verdict', 'replay', 'ticker'].includes(g.mode)) g.act('skip'); hand(g); g.frame(1 / 60); t += 1 / 60; } assert.equal(g.mode, 'result');
  g.sit = { shots() { throw new Error('다른 판의 장면 목록을 씀'); } }; g.play = null; g.endMatch(); assert.ok(g.dir.C.length > 0); for (let i = 0; i < 300; i++) g.frame(1 / 30);
});
