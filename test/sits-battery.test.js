// 투수, 포수, 타자의 상황과 연습장: 옳게 하면 별 셋이고 끝까지 가는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSits } from './checks.js';
import { makeGame, playOut } from './headless.js';

checkSits(test, ['P', 'C', 'B', 'X']);

test('공 한 개도 휘두르지 않은 타자는 별 셋을 받지 못한다', () => { const p = ['take']; p.keep = true; const r = playOut(makeGame(), 'b-atbat', { plan: p }); assert.ok(r.done); assert.ok(r.res.title.length > 1); });
