// 내야수와 외야수의 상황: 옳게 고르면 별 셋, 엉뚱하게 고르면 별이 줄고 까닭을 알려 주는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSits } from './checks.js';
import { makeGame, playOut } from './headless.js';

checkSits(test, ['SS', '1B', '2B', '3B', 'CF', 'LF', 'RF']);

test('유격수가 땅볼을 잡고 엉뚱한 베이스에 던지면 별 셋이 아니고, 왜 아닌지 알려 준다', () => { const r = playOut(makeGame(), 'ss-1b', { plan: ['3'] }); assert.ok(r.done); assert.ok(r.res.stars < 3, r.res.title); assert.ok(r.res.why?.length > 10, '까닭이 없음'); });
test('더블 플레이 기회에 1루로만 던지면 둘 다 잡지는 못한다', () => { const r = playOut(makeGame(), 'ss-dp', { plan: ['1'] }); assert.ok(r.done); assert.ok(r.res.stars < 3, r.res.title); });
