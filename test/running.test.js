// 주자의 판단, 빠진 공, 태그와 포스의 구별, 실책 기록
import test from 'node:test';
import assert from 'node:assert/strict';
import { newPlay } from '../src/game/deal.js';
import { B, backspin } from '../src/sim/base.js';
import { outKind, errorOf } from '../src/game/why.js';

const play = ({ bases = [false, false, false], outs = 0, hit, o = {}, user, seed = 11, each }) => {
  const P = newPlay({ state: { half: 'top', inning: 3, outs, bases, balls: 1, strikes: 1 }, seed, clip: 'Swing_A', o, user, hit }, { tape: false }); P.pitch({ type: 'four', to: [0.02, 0.7], swing: { clip: 'Swing_A', hit: { ...hit, rpm: backspin(hit.angle) } } });
  for (let t = 0; P.phase !== 'over' && t < 24; t += 1 / 60) { P.step(1 / 60); each?.(P); } return P;
};
const SHORT = { speed: 33, angle: -6, spray: 62 }, GAP = { speed: 44, angle: 14, spray: 28 };

test('1루까지는 끝까지 힘껏 달린다', () => {
  let slow = 9; const P = play({ hit: SHORT, each: (p) => { const r = p.runner('B'); if (!r.box && r.touched < 1 && r.s > B - 6) slow = Math.min(slow, r.v / r.vmax); } }); assert.ok(P.batted); assert.ok(slow > 0.95, slow);
});
test('송구가 1루 뒤로 빠지면 타자는 2루까지 간다', () => {
  let n = 0; for (const seed of [3, 11, 29, 47]) { const P = play({ hit: SHORT, seed, o: { wild: { by: 6, dx: -3.5, dy: -4, dz: 1.6 } } }), r = P.runner('B'); if (!r.out && r.touched >= 2) n++; assert.equal(P.phase, 'over'); assert.equal(errorOf(P)?.how, 'wild'); } assert.ok(n >= 3, n);
});
test('송구가 경기장 밖으로 나가면 두 베이스를 준다', () => {
  const P = play({ hit: SHORT, bases: [true, false, false], o: { prefer: { B: 5 }, wild: { by: 6, dx: 2, dy: -16, dz: 9 } } }); assert.equal(P.dead, 'overthrow'); assert.equal(P.runner('B').touched, 2); assert.equal(P.runner('R1').touched, 3);
});
test('투아웃이면 땅볼에도 주자가 모두 뛴다', () => {
  let far = 0; play({ hit: SHORT, outs: 2, bases: [false, true, false], each: (p) => { const r = p.runner('R2'); if (p.batted && p.t - p.hitT < 1.6) far = Math.max(far, r.s - 2 * B); } }); assert.ok(far > 8, far);
});
test('내 타자는 단추를 누르지 않아도 스스로 2루까지 달린다', () => { const P = play({ hit: GAP, user: { R: 'B', bat: true } }); assert.ok(P.runner('B').touched >= 2 || P.flyCaught); });
test('밀리지 않은 주자는 태그로만 아웃되고, 화면 말도 다르다', () => {
  let tags = 0; for (let i = 0; i < 60; i++) { const P = play({ hit: { speed: 30 + (i % 9) * 2, angle: -8 + (i % 7) * 4, spray: 8 + (i * 13) % 74 }, bases: [i % 2 === 0, i % 3 === 0, i % 5 === 0], outs: i % 3, seed: 100 + i * 37, o: { slip: 0.5 } });
    for (const e of P.log.filter((x) => x.k === 'out')) { if (e.how === 'tag') { tags++; assert.equal(outKind(P, e).t, '태그 아웃'); } if (e.how === 'force') assert.equal(outKind(P, e).t, '포스 아웃'); if (e.how === 'force' && e.who !== 'B') { const k = +e.who[1]; assert.ok([...Array(k - 1)].every((_, j) => P.state.bases[j]), '밀린 주자만 포스 아웃'); assert.equal(e.base, k + 1); } } }
  assert.ok(tags >= 1);
});
test('컴퓨터 수비수도 가끔 실수하고, 안타로 적지 않는다', () => {
  let err = 0; for (let i = 0; i < 24; i++) { const P = play({ hit: SHORT, seed: 5 + i * 91, o: { slip: 1 } }); if (P.runner('B').out) continue; assert.ok(errorOf(P)); err++; } assert.ok(err > 8, err);
});
test('발부터 미끄러진 주자는 빠르게 들어가 금방 일어선다', () => {
  let v0 = 0, vc = 0, down = 0; play({ hit: GAP, o: { send: { B: 3 } }, seed: 9, each: (p) => { const r = p.runner('B'), S = r.sl; if (!S || S.head) return; down += 1 / 60; v0 ||= r.v; if (S.t < S.tc) vc = r.v; } }); if (down) { assert.ok(v0 > 6, v0); assert.ok(vc > 3.8, vc); assert.ok(down < 3, down); }
});
