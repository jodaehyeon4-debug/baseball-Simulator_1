// 표 밖에서 엔진 자체를 확인하는 테스트(오류 처리·낫아웃·흐름)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/rules.js';

test('한 베이스에 주자 둘이면 오류', () => {
  const s = R.newGame({ bases: [true, false, false] });
  assert.throws(() => R.resolvePlay(s, [{ t: 1, type: 'reach', who: 'B', base: 1 }]));
});

test('낫아웃: 1루가 비었으면 타자가 뛸 수 있다', () => {
  const r = R.applyPitch(R.newGame({ strikes: 2 }), 'strike', { thirdStrikeCaught: false });
  assert.equal(r.result, 'dropped_third_strike');
  assert.equal(r.state.outs, 0);
});

test('낫아웃: 1루 주자 있고 2아웃 전이면 타자 아웃', () => {
  const r = R.applyPitch(R.newGame({ strikes: 2, bases: [true, false, false] }), 'strike', { thirdStrikeCaught: false });
  assert.equal(r.result, 'strikeout');
  assert.equal(r.state.outs, 1);
});

test('낫아웃: 1루 주자 있어도 2아웃이면 타자가 뛸 수 있다', () => {
  const r = R.applyPitch(R.newGame({ strikes: 2, outs: 2, bases: [true, false, false] }), 'strike', { thirdStrikeCaught: false });
  assert.equal(r.result, 'dropped_third_strike');
});

test('3아웃 뒤에 일어난 득점은 반영하지 않음', () => {
  const s = R.newGame({ outs: 2, bases: [false, true, false] });
  const r = R.resolvePlay(s, [
    { t: 1, type: 'reach', who: 'B', base: 2 },
    { t: 2, type: 'out', who: 'B', how: 'tag' },      // 타자가 3루 가다 태그 아웃 = 3아웃(1루는 지났음)
    { t: 3, type: 'score', who: 2 },
  ]);
  assert.equal(r.runs, 0);
});

test('타자가 1루를 지난 뒤 3번째 아웃(태그)이면 그 전 득점 인정', () => {
  const s = R.newGame({ outs: 2, bases: [false, true, false] });
  const r = R.resolvePlay(s, [
    { t: 1.5, type: 'reach', who: 'B', base: 1 },
    { t: 3, type: 'score', who: 2 },
    { t: 4, type: 'out', who: 'B', how: 'tag' },      // 2루 가다 아웃
  ]);
  assert.equal(r.runs, 1);
});

test('한 경기 흐름: 볼넷 4개 연속이면 밀어내기 1점', () => {
  let s = R.newGame();
  for (let pa = 0; pa < 4; pa++) for (let i = 0; i < 4; i++) s = R.applyPitch(s, 'ball').state;
  assert.equal(s.score.away, 1);
  assert.deepEqual(s.bases, [true, true, true]);
});

test('ABS 존: 키 180cm 타자 기준 상하 비율 적용', () => {
  const zone = { mode: 'abs', batterHeight: 1.8 };
  assert.equal(R.inStrikeZone({ x: 0, z: 0.75 }, zone), true);
  assert.equal(R.inStrikeZone({ x: 0, z: 1.1 }, zone), false);   // 1.8×0.5635 ≈ 1.014m보다 높음
});

test('제자리에 있는 주자(점 하나짜리 길)도 위치를 돌려줌', async () => {
  const { runnerAt } = await import('../src/play/plan.js');
  const r = { from: 3, to: 3, pts: [[0, 27.4]], ts: [0] };
  const s = runnerAt(r, 1.5);
  assert.deepEqual(s.pos, [0, 27.4]);
  assert.equal(s.moving, false);
});
