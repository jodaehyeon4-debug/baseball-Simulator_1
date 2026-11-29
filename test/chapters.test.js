// 화면 문항(data/courses/basic)의 정답을 엔진으로 계산해, 사람이 정한 정답과 일치하는지 고정
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answerFor } from '../src/app/judge.js';

const load = (n) => JSON.parse(readFileSync(new URL(`../data/courses/basic/ch0${n}.json`, import.meta.url), 'utf8'));

const EXPECT = {
  1: ['유격수', '포수', '중견수', '1루수', '우익수', '2루수', '원정 팀', '3회말이 시작된다', '9회말을 하지 않고 경기가 끝난다', '무승부로 끝난다'],
  2: ['스트라이크', '볼', '스트라이크', '볼', '스트라이크', '볼', '볼', '스트라이크', '스트라이크', '볼'],
  3: ['0볼 1스트라이크', '1볼 2스트라이크', '삼진 아웃', '0볼 2스트라이크', '볼넷(타자 1루로)', '삼진 아웃', '삼진 아웃',
      '3볼 2스트라이크', '3볼 1스트라이크', '0볼 2스트라이크'],
  4: ['페어', '파울', '페어', '파울', '페어', '페어', '페어', '파울', '페어', '페어'],
};

for (const n of [1, 2, 3, 4]) {
  const data = load(n);
  data.questions.forEach((q, i) => {
    test(`기본 ${n}장 문항 ${i + 1}`, () => {
      const a = answerFor(n, q, data);
      const got = q.type === 'pick' ? a.label : a.correct;
      assert.equal(got, EXPECT[n][i]);
      if (a.options) assert.ok(a.options.includes(a.correct), '보기에 정답이 있어야 함');
      if (a.options) assert.equal(new Set(a.options).size, a.options.length, '보기 중복 없음');
    });
  });
}

// 4장: 저장된 타구 값(sim)을 물리엔진으로 다시 굴리면 저장된 사건(ball)과 같아야 함
import { simulate, launch, fairFoulInput } from '../src/play/physics.js';
test('4장 타구는 물리엔진 결과와 일치', () => {
  for (const q of load(4).questions) {
    const L = launch(q.sim);
    const opts = { spin: L.spin };
    if (q.sim.touchX) opts.stopWhen = (s) => s.landed && s.p[0] >= q.sim.touchX;
    const tr = simulate(L.p0, L.v0, opts);
    assert.deepEqual(fairFoulInput(tr.events, { touched: !!q.sim.touchX }), q.ball);
  }
});

// 5~10장: 플레이 시간표·판정 엔진으로 계산한 정답이 만들 때 적어 둔 정답(expect)과 같은지
for (const n of [5, 6, 7, 8, 9, 10]) {
  test(`기본 ${n}장: 정답이 바뀌지 않음`, () => {
    const d = JSON.parse(readFileSync(new URL(`../data/courses/basic/ch${String(n).padStart(2, '0')}.json`, import.meta.url), 'utf8'));
    assert.ok(d.questions.length >= 6);
    d.questions.forEach((q, i) => {
      const a = answerFor(n, q, d);
      assert.equal(a.correct, q.expect, `${n}-${i + 1}`);
      assert.ok(a.options.includes(a.correct), `${n}-${i + 1} 보기에 정답`);
      assert.equal(new Set(a.options).size, a.options.length, `${n}-${i + 1} 보기 중복`);
    });
  });
}

// 심화 11~16장
for (const n of [11, 12, 13, 14, 15, 16]) {
  test(`심화 ${n}장: 엔진 정답 = 문항 expect, 보기에 정답 포함`, () => {
    const d = JSON.parse(readFileSync(new URL(`../data/courses/advanced/ch${n}.json`, import.meta.url), 'utf8'));
    assert.ok(d.questions.length >= 6);
    for (const q of d.questions) {
      const a = answerFor(n, q);
      assert.equal(a.correct, q.expect, q.ask);
      assert.ok(a.options.includes(a.correct), q.ask);
    }
  });
}
