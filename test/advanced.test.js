// 심화 과정 판정 확인(공식야구규칙 조항)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/rules.js';
const st = (o) => R.newGame({ ...o, bases: (o.bases || [0, 0, 0]).map(Boolean) });

test('인필드 플라이: 0·1아웃 + 1·2루(만루)일 때만', () => {
  assert.equal(R.infieldFly({ outs: 0, bases: [1, 1, 0] }), 'batter_out');
  assert.equal(R.infieldFly({ outs: 1, bases: [1, 1, 1] }), 'batter_out');
  assert.equal(R.infieldFly({ outs: 2, bases: [1, 1, 0] }), 'not_infield_fly');
  assert.equal(R.infieldFly({ outs: 0, bases: [1, 0, 1] }), 'not_infield_fly');   // 1·3루는 아님
  assert.equal(R.infieldFly({ outs: 0, bases: [1, 1, 0], liner: true }), 'not_infield_fly');
  assert.equal(R.infieldFly({ outs: 0, bases: [1, 1, 0], bunt: true }), 'not_infield_fly');
  assert.equal(R.infieldFly({ outs: 0, bases: [1, 1, 0], fair: false }), 'not_infield_fly');
});
test('보크: 주자 모두 한 베이스, 주자 없으면 반칙 투구(볼)', () => {
  const a = R.balk(st({ bases: [1, 0, 1], balls: 1, strikes: 2 }));
  assert.equal(a.call, 'balk'); assert.deepEqual(a.state.bases, [false, true, false]); assert.equal(a.runs, 1);
  assert.equal(a.state.balls, 1); assert.equal(a.state.strikes, 2);
  const b = R.balk(st({ balls: 2 }));
  assert.equal(b.call, 'illegal_pitch'); assert.equal(b.state.balls, 3);
});
test('타격방해·고의4구: 타자 1루, 밀려나는 주자만', () => {
  assert.deepEqual(R.catcherInterference(st({ bases: [0, 1, 0] })).state.bases, [true, true, false]);
  assert.equal(R.intentionalWalk(st({ bases: [1, 1, 1] })).runs, 1);
});
test('주자가 타구에 맞음: 내야수를 지나기 전이면 아웃', () => {
  assert.equal(R.runnerHitByBall({}), 'runner_out');
  assert.equal(R.runnerHitByBall({ passedInfielder: true }), 'play_on');
});
test('주루방해·수비방해', () => {
  assert.equal(R.obstruction({ playOnRunner: true }), 'dead_award_one_base');
  assert.equal(R.obstruction({ playOnRunner: false }), 'play_on_award_judged');
  assert.equal(R.runnerInterference({}), 'runner_out');
});
test('어필: 밟지 않고 지나간 베이스', () => {
  assert.equal(R.appealMissedBase({ missed: true, appealed: true }), 'out');
  assert.equal(R.appealMissedBase({ missed: true, appealed: false }), 'safe');
  assert.equal(R.appealMissedBase({ missed: true, appealed: true, beforeNextPitch: false }), 'safe');
});
test('송구 관중석: 2베이스(내야 첫 플레이는 투구 당시 기준)', () => {
  const r = R.throwOutOfPlay(st({ bases: [1, 0, 0] }), { firstPlayByInfielder: true });
  assert.deepEqual(r.state.bases, [false, true, true]); assert.equal(r.runs, 0);
  const r2 = R.throwOutOfPlay(st({ bases: [0, 0, 0] }), { firstPlayByInfielder: false, batterRunnerReached: 1 });
  assert.deepEqual(r2.state.bases, [false, false, true]);
});
test('투구가 관중석으로: 주자 1베이스 / 관중 방해', () => {
  assert.equal(R.pitchOutOfPlay(st({ bases: [0, 0, 1] })).runs, 1);
  assert.equal(R.spectatorInterference({ overField: true, wouldBeCaught: true }), 'batter_out');
  assert.equal(R.spectatorInterference({ overField: false, wouldBeCaught: true }), 'no_interference');
});
test('도루는 태그로만 아웃', () => {
  assert.equal(R.steal({ tagT: 3.1, runnerT: 3.3 }), 'out');
  assert.equal(R.steal({ tagT: 3.4, runnerT: 3.3 }), 'safe');
});
