// 연출 대본(심화 12~16장) 점검: 장면이 정답과 어긋나지 않는지, 정지 화면 문제가 다시 생기지 않는지
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as R from '../src/rules.js';
import { answerAdvanced } from '../src/app/judge.js';
import { awardMoves } from '../src/play/award.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../data/courses/advanced/ch${n}.json`, import.meta.url)));
const WHO = /^([1-9]|B|U|R[123]|fan)$/;
const PLACES = new Set(['b0', 'b1', 'b2', 'b3', 'b4', 'mound', 'dugout1', 'dugout3', 'stands1', 'backstop']);
const okPlace = (r) => Array.isArray(r) || PLACES.has(r) || WHO.test(String(r)) || (r && typeof r === 'object' && (Array.isArray(r.at) || PLACES.has(r.at)));

test('안전진루권 움직임: 앞 주자부터 결과 베이스로', () => {
  assert.deepEqual(awardMoves([1, 0, 1], [0, 1, 0], 1), [{ who: 'R3', from: 3, to: 4 }, { who: 'R1', from: 1, to: 2 }]);   // 보크
  assert.deepEqual(awardMoves([0, 0, 1], [1, 0, 1], 0), [{ who: 'B', from: 0, to: 1 }]);                                    // 타격방해, 3루 주자 그대로
  assert.deepEqual(awardMoves([1, 0, 0], [0, 1, 1], 0), [{ who: 'R1', from: 1, to: 3 }, { who: 'B', from: 0, to: 2 }]);   // 악송구 관중석
  assert.equal(awardMoves([1, 1, 0], [0, 0, 0], 0), null);                                                                    // 아웃이 섞이면 대본이 직접
});

test('심화 12~16장: 모든 문제에 움직이는 장면이 있음(정지 화면 금지)', () => {
  for (let n = 12; n <= 16; n++) {
    for (const [i, q] of load(n).questions.entries()) {
      const moving = q.choreo || q.scene || q.type === 'pitch' || q.type === 'play';
      assert.ok(moving, `${n}장 ${i + 1}번에 장면이 없음`);
    }
  }
});

test('대본의 사람·곳 이름이 모두 알려진 것', () => {
  for (let n = 12; n <= 16; n++) {
    for (const [i, q] of load(n).questions.entries()) {
      const steps = [...(q.choreo?.steps || []), ...(q.choreo?.reveal?.steps || []), ...Object.values(q.choreo?.reveal?.by || {}).flatMap((b) => b.steps || [])];
      for (const s of steps) {
        const where = `${n}장 ${i + 1}번 t=${s.t}`;
        assert.equal(typeof s.t, 'number', where);
        if (s.who !== undefined) assert.match(String(s.who), WHO, where);
        if (s.label !== undefined) assert.match(String(s.label), WHO, where);
        if (s.ring !== undefined) assert.ok(okPlace(s.ring), `${where} ring ${s.ring}`);
        if (s.move) { assert.ok(okPlace(s.move.to), `${where} move.to`); for (const p of s.move.path || []) assert.ok(okPlace(p), `${where} path`); }
        if (s.ball && typeof s.ball === 'object' && s.ball.hold === undefined) assert.ok(okPlace(s.ball.to), `${where} ball.to`);
      }
    }
  }
});

test('안전진루권 장면: 판정 엔진 결과로 주자를 움직일 수 있음', () => {
  for (let n = 12; n <= 16; n++) {
    for (const [i, q] of load(n).questions.entries()) {
      if (!q.choreo?.reveal?.award) continue;
      const a = answerAdvanced(q);
      const st = a.raw?.state || a.result?.state;
      assert.ok(st, `${n}장 ${i + 1}번: 엔진이 주자 상태를 주지 않음`);
      const s0 = R.newGame({ ...q.state, bases: (q.state?.bases || [0, 0, 0]).map(Boolean) });
      const runs = st.score.away + st.score.home - (s0.score.away + s0.score.home);
      assert.ok(awardMoves(s0.bases, st.bases, runs), `${n}장 ${i + 1}번: 주자 움직임을 맞출 수 없음`);
    }
  }
});

test('도루 장면의 태그·도착 시각 = 판정 입력', () => {
  for (const q of load(13).questions.filter((x) => x.fn === 'steal')) {
    const st = q.choreo.steps;
    const tag = st.find((s) => s.who === 6 && s.anim === 'Field').t + 0.12;
    const run = st.find((s) => s.who === 'R1' && s.move);
    assert.ok(Math.abs(tag - q.input.tagT) < 1e-9);
    assert.ok(Math.abs(run.t + run.move.dur - q.input.runnerT) < 1e-9);
    assert.ok(!/\d\.\d+초/.test(q.ask), '문제 글에 초 숫자를 쓰지 않음(장면을 보고 판단)');
  }
});
