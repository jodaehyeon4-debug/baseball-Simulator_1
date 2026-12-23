// 나 홀로 경기를 직접 던지고 치며 끝까지 하기, 도루 사인
import test from 'node:test';
import assert from 'node:assert/strict';
import { SoloMatch } from '../src/game/solo.js';
import { makeGame, playMatch } from './headless.js';

for (const [level, seed] of [[0, 21], [1, 22], [2, 23]]) test(`3이닝을 모두 직접 하기(난이도 ${level})`, () => {
  const M = new SoloMatch({ seed, innings: 3, level }); let bat = 0, arm = 0; const r = playMatch(M, { level, max: 400, each: (M, x) => {
    assert.ok(M.st.outs < 3); for (const t of ['away', 'home']) assert.equal(M.runs[t].reduce((a, v) => a + (v || 0), 0), M.st.score[t], '점수판의 합이 다름'); if (!x.after) return; assert.equal(!!x.sit.user.bat, x.sit.state.half === 'bottom'); assert.equal(!!x.sit.user.pitch, x.sit.state.half === 'top'); x.sit.user.bat ? bat++ : arm++; assert.ok(x.after.title, '플레이 뒤의 한마디가 없음'); assert.doesNotMatch(JSON.stringify([x.after.title, x.after.sub, x.after.why]), /undefined|NaN/);
  } });
  assert.ok(r.result, '경기가 끝나지 않음'); assert.ok(arm >= 9 && bat >= 6, `던진 타석 ${arm}, 친 타석 ${bat}`); const S = r.result.sum; assert.equal(M.st.score.home, S.bat.r); assert.equal(M.st.score.away, S.arm.r); assert.equal(S.arm.o, M.N * 3); assert.equal(M.box.home.reduce((a, b) => a + b.log.length, 0), S.bat.pa); assert.doesNotMatch(JSON.stringify([r.result.box, r.result.staff, r.result.hero, r.result.why]), /undefined|NaN/);
});

// 주자 한 명이 있는 타석을 열어 도루 사인을 내고, 공 하나가 끝날 때까지 돌림
function steal(who, { jump = 0.2, pitch, balls = 0, base = 1, twice = false } = {}) {
  const M = new SoloMatch({ seed: 7, innings: 9, level: 1 }), on = [1, 2, 3].map((k) => (k === base ? who : null)), g = makeGame({ level: 1 }); M.turn = null; M.on = on; M.st = { ...M.st, half: 'bottom', bases: on.map((v) => v !== null), balls }; M.at.home = 0; const s = M.batting(); Object.assign(s.pitch, { type: 'four', kmh: 145, to: [0.1, 0.8] }, pitch, { jump }); g.M = null; g.load(s); g.M = M; g.act('start'); let end = null; g.mineDone = (P) => { end = M.after(P, g); g.mode = 'x'; };
  assert.ok(g.role.buttons(g).some((b) => b.a === 'steal'), '도루 단추가 없음'); g.act('steal'); if (twice) g.act('steal'); for (let t = 0; t < 30 && !end && g.mode !== 'verdict'; t += 1 / 60) g.frame(1 / 60); return { P: g.play, r: g.play.runner('R' + base), M, end, next: g.next };
}
test('발이 빠르고 출발이 좋으면 도루에 성공한다', () => { const { r, M, next } = steal(7, { jump: 0.1 }); assert.equal(r.out, false); assert.equal(r.touched, 2); assert.deepEqual(M.on, [null, 7, null]); assert.match(next.say[0], /2루 도루 성공/); assert.equal(M.box.home.find((b) => b.i === 7).sb, 1); });
test('발이 느리고 출발이 늦으면 잡힌다', () => { const { r, M, next } = steal(9, { jump: 0.5 }); assert.equal(r.out, true); assert.equal(M.st.outs, 1); assert.deepEqual(M.on, [null, null, null]); assert.match(next.say[0], /2루 도루 실패/); assert.match(next.say[1], /출발이 늦었어요/); });
test('도루 사인을 거두면 뛰지 않는다', () => { const { P, r, M } = steal(7, { twice: true }); assert.equal(P.log.some((e) => e.k === 'steal'), false); assert.equal(r.out, false); assert.deepEqual(M.on, [7, null, null]); });
test('2루가 비어 있지 않은 1루 주자는 뛸 수 없다', () => { const M = new SoloMatch({ seed: 7 }); for (const [on, k] of [[[7, null, null], 1], [[7, 5, null], 0], [[null, 5, null], 2], [[null, 5, 3], 0], [[null, null, 3], 0], [[7, null, 3], 1]]) { M.on = on; assert.equal(M.thief()?.k ?? 0, k, on.join()); } });
test('도루하는 사이에 볼넷이 나오면 주자는 잡히지 않는다', () => { const { r, M, end } = steal(9, { jump: 0.5, balls: 3, pitch: { to: [0.62, 0.3] } }); assert.equal(r.out, false); assert.equal(M.st.outs, 0); assert.deepEqual(M.on, [M.ord.home[0], 9, null]); assert.ok(end.title); });
