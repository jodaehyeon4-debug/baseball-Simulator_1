// 나 홀로 경기의 기록과 진행: 점수판과 기록지의 셈, 연장전과 마지막 회의 규칙, 투수 바꾸기, 저장하고 이어서 하기.
// 타석을 모두 컴퓨터에게 맡겨(hand) 빠르게 끝까지 돌린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { outsKo, SoloMatch } from '../src/game/solo.js';

const sum = (L, k) => L.reduce((a, x) => a + x[k], 0), copy = (x) => JSON.parse(JSON.stringify(x));
function play(M, each) { for (let n = 0; !M.done; n++) { assert.ok(n < 900, '경기가 끝나지 않음'); M.hand = true; const x = M.step(); assert.ok(M.st.outs < 3, `아웃이 ${M.st.outs}개인데 공격이 이어짐`); M = each?.(M, x) || M; } return M; }

// 점수판, 타자 기록, 투수 기록이 서로 맞는지
function books(M) {
  for (const t of ['away', 'home']) {
    const foe = t === 'home' ? 'away' : 'home', v = M.st.score[t], B = M.box[t], S = M.staff[foe]; assert.equal(M.runs[t].reduce((a, x) => a + (x || 0), 0), v, '회마다 낸 점수의 합'); assert.equal(sum(B, 'r'), v, '타자들의 득점'); assert.equal(sum(S, 'r'), v, '투수들의 실점'); assert.ok(sum(B, 'rbi') <= v, '타점이 득점보다 많음');
    assert.equal(sum(B, 'h'), M.hits[t], '안타'); for (const [a, b] of [['h', 'h'], ['hr', 'hr'], ['bb', 'bb'], ['so', 'k']]) assert.equal(sum(B, a), sum(S, b), `타자의 ${a}와 투수의 ${b}`);
    for (const b of B) { assert.equal(b.log.length, b.pa); assert.ok(b.h <= b.ab && b.ab + b.bb <= b.pa && b.hr + b.b2 + b.b3 <= b.h, JSON.stringify(b)); } B.forEach((b, i) => i && assert.ok([0, 1].includes(B[i - 1].pa - b.pa), '타순대로 치지 않음 ' + B.map((x) => x.pa)));
  }
  const end = M.runs.home[M.N - 1], last = M.res === 'walkoff' ? [0, 1, 2] : end === null ? [0] : [3]; assert.equal(sum(M.staff.home, 'o'), M.N * 3, '우리 투수가 잡은 아웃'); assert.ok(last.includes(sum(M.staff.away, 'o') - (M.N - 1) * 3), `상대 투수가 잡은 아웃 ${sum(M.staff.away, 'o')}, ${M.N}회, ${M.res}`);
}

test('9이닝을 끝까지 하면 점수판과 기록지가 맞는다', () => { const M = play(new SoloMatch({ seed: 4, innings: 9, level: 1 })); books(M); assert.ok(M.N >= 9 && M.N <= 11); assert.equal(M.staff.away.length, 4, '상대가 투수를 세 번 바꿈'); const r = M.result(); assert.ok(r.hero.name && r.hero.text); assert.doesNotMatch(JSON.stringify(r), /undefined|NaN/); });

test('공마다 껐다 켜며 이어서 해도 기록이 그대로다', () => {
  let n = 0; const M = play(new SoloMatch({ seed: 9, innings: 3, level: 0, me: 1 }), (M) => {
    if (n++ % 4 || M.done) return null; const d = copy(M.save()), Q = SoloMatch.load(d); assert.ok(Q, '저장한 경기를 읽지 못함'); for (const k of ['st', 'on', 'at', 'runs', 'hits', 'staff', 'box', 'duty', 'ord', 'N', 'max', 'level', 'told']) assert.deepEqual(copy(Q[k]), copy(M[k]), k); return Q;
  }); assert.ok(n > 12); books(M);
});

test('망가진 저장은 버린다', () => { const d = copy(new SoloMatch({ seed: 1, innings: 5 }).save()); assert.ok(SoloMatch.load(d)); for (const x of [null, undefined, 7, {}, { v: 1 }, { ...d, v: 2 }, { ...d, first: 4 }, { ...d, ord: null }, { ...d, staff: {} }, { ...d, st: null }]) assert.equal(SoloMatch.load(x), null, JSON.stringify(x)?.slice(0, 60)); });

// 경기를 정해진 순간으로 옮김
const at = (M, inning, half, outs, away, home) => { Object.assign(M, { turn: null, N: Math.max(M.N, inning), on: [null, null, null] }); M.st = { ...M.st, inning, half, outs, balls: 0, strikes: 0, bases: [false, false, false], score: { away, home } }; M.runs = { away: [away, ...Array(inning - 1).fill(0)], home: [home, ...Array(Math.max(0, inning - (half === 'top' ? 2 : 1))).fill(0)] }; return M; };
const until = (M, ok) => { for (let n = 0; n < 60 && !M.done && !ok(M); n++) { M.hand = true; M.step(); } return M; };
const find = (make, ok) => { for (let s = 1; s < 40; s++) { const M = make(s); if (ok(M)) return M; } assert.fail('그런 경기를 찾지 못함'); };

test('9회초가 끝났을 때 이기고 있으면 9회말 없이 끝난다', () => { const M = find((s) => until(at(new SoloMatch({ seed: s, innings: 9 }), 9, 'top', 2, 1, 6), (M) => M.st.half === 'bottom'), (M) => M.done); assert.equal(M.res, 'win'); assert.equal(M.runs.home[8], null); assert.match(M.result().why, /9회말 공격은 하지 않아요/); });
test('9회초가 끝났을 때 지고 있으면 9회말을 한다', () => { const M = until(at(new SoloMatch({ seed: 2, innings: 9 }), 9, 'top', 2, 6, 1), (M) => M.st.half === 'bottom'); assert.equal(M.done, false); assert.equal(M.st.inning, 9); assert.equal(M.st.outs, 0); });
test('비기면 연장전을 하고, 9이닝 경기는 11회까지 한다', () => {
  const M = find((s) => until(at(new SoloMatch({ seed: s, innings: 9 }), 9, 'bottom', 2, 3, 3), (M) => M.st.inning > 9), (M) => !M.done); assert.equal(M.N, 10); assert.equal(M.max, 11); assert.equal(M.st.half, 'top');
  const Q = find((s) => until(at(new SoloMatch({ seed: s, innings: 9 }), 11, 'bottom', 2, 3, 3), () => false), (M) => M.res === 'tie'); assert.equal(Q.N, 11); assert.equal(Q.done, true); assert.match(Q.result().why, /11회까지/);
});
test('마지막 공격에서 앞서면 그 자리에서 끝난다', () => { const M = find((s) => until(at(new SoloMatch({ seed: s, innings: 3 }), 3, 'bottom', 1, 2, 2), () => false), (M) => M.res === 'walkoff' && M.N === 3); assert.ok(M.st.score.home > 2); assert.ok(sum(M.staff.away, 'o') < 2, '아웃을 다 채우기 전에 끝나야 함'); });

test('내려간 투수는 다시 나오지 못하고, 남겨 둔 주자의 점수는 앞 투수의 실점이다', () => {
  const M = new SoloMatch({ seed: 3, innings: 9 }); assert.deepEqual(M.spare('home'), [10, 11, 12]); assert.equal(M.swap('home', 11), true); assert.equal(M.swap('home', 11), false); assert.equal(M.swap('home', 0), false); assert.deepEqual(M.spare('home'), [10, 12]); M.turn = null; assert.equal(M.pitching().o.lefty[1], true); assert.equal(M.cast().P, 11);
  let seen = 0; for (let s = 1; s < 60 && seen < 3; s++) { const Q = new SoloMatch({ seed: s, innings: 3 }); until(Q, (M) => !M.turn && M.st.half === 'bottom' || M.on.some((v) => v !== null)); if (Q.turn || Q.st.half === 'bottom') continue; const [A] = Q.staff.home, on = Q.on.filter((v) => v !== null).length, r = A.r; Q.swap('home', 10); Q.hand = true; const x = Q.step(), B = Q.staff.home[1], runs = x.runs || 0; if (!runs) continue; seen++; assert.equal(A.r - r, Math.min(on, runs), '앞 투수의 실점'); assert.equal(B.r, runs - Math.min(on, runs), '새 투수의 실점'); } assert.ok(seen > 0, '확인할 장면이 없음');
});
test('투수가 지치면 공수 교대 때 한 번만 묻고, 지칠수록 느려진다', () => {
  const M = new SoloMatch({ seed: 5, innings: 9 }), turn = () => { at(M, 6, 'top', 0, 0, 0); M.turn = { half: 'top', inning: 6 }; return M.change(); }; assert.equal(turn().ask, false); const v = M.duel(); M.staff.home[0].n = 100; const w = M.duel(); assert.ok(w.arm.kmh < v.arm.kmh - 2 && w.arm.loose > v.arm.loose && w.skill > v.skill); assert.equal(turn().ask, true); assert.equal(turn().ask, false);
});
test('같은 공만 던지면 타자가 기다린다', () => { const M = new SoloMatch({ seed: 5 }); M.turn = null; const D = M.duel(); assert.equal(D.read('four'), 0); for (let i = 0; i < 12; i++) D.threw('four'); assert.equal(D.read('four'), 1); assert.equal(D.read('fork'), 0); for (const t of ['fork', 'sweeper', 'kick', 'knuckle', 'curve', 'fork', 'slider', 'change']) D.threw(t); assert.ok(D.read('four') < 0.7); });
test('던진 이닝을 읽기 쉽게 적는다', () => assert.deepEqual([0, 1, 2, 3, 19].map(outsKo), ['0이닝', '⅓이닝', '⅔이닝', '1이닝', '6⅓이닝']));
