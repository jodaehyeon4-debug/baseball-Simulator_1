// 경기 엔진(src/sim)이 규칙대로 굴러가는지: 타구 하나를 끝까지 굴려 보고 아웃, 득점, 주자 자리를 확인함
import test from 'node:test';
import assert from 'node:assert/strict';
import { newPlay, HIT_AT } from '../src/game/deal.js';
import { rng, B } from '../src/sim/base.js';

const st = (bases, outs = 0, o = {}) => ({ bases, outs, ...o }), ko = (P) => P.log.map((e) => `${e.t.toFixed(1)} ${e.k}${e.who ? ' ' + e.who : ''}${e.how ? ' ' + e.how : ''}`).join(' / ');
const hit = (state, h, o = {}) => { const P = newPlay({ seed: 3, state, ...o }, { tape: false, ...o.play }); P.hit({ rpm: 1500, ...h }, HIT_AT); P.run(); return P; };
const pitch = (state, p, o = {}, act) => { const P = newPlay({ seed: 3, state, ...o }, { tape: false, ...o.play }); P.pitch({ type: 'four', to: [0.02, 0.7], ...p }); let n = 0; while (P.phase !== 'over' && n++ < 3000) { act?.(P); P.step(1 / 60); } return P; };
const outs = (P, w) => P.log.filter((e) => e.k === 'out' && (!w || e.who === w)), at = (P, k) => P.log.find((e) => e.k === k);
// 여러 씨앗 가운데 바라는 장면이 나온 판을 찾음(없으면 실패)
const some = (f, ok, n = 40) => { for (let i = 0; i < n; i++) { const P = f(i); if (P && ok(P)) return P; } assert.fail('바라는 장면이 나오지 않음'); };

test('유격수 앞 땅볼: 공이 1루에 먼저 오면 타자가 아웃된다', () => { const P = hit(st([0, 0, 0]), { speed: 33, angle: -6, spray: 60 }); assert.equal(outs(P, 'B').length, 1, ko(P)); assert.equal(outs(P, 'B')[0].how, 'batter_before_first', ko(P)); assert.equal(P.result.state.outs, 1); });
test('노아웃 1루의 땅볼: 1루 주자는 2루로 밀려 가고, 태그하지 않아도 아웃된다', () => { const P = some((i) => hit(st([1, 0, 0]), { speed: 34 + i % 5, angle: -5, spray: 56 + i }, { seed: i + 1 }), (P) => outs(P, 'R1').length); assert.equal(outs(P, 'R1')[0].how, 'force', ko(P)); assert.equal(outs(P, 'R1')[0].base ?? 2, 2); });
test('뜬공이 잡히면 타자가 아웃되고, 3루 주자는 잡힌 뒤에 뛰어 점수를 낸다', () => { const P = hit(st([0, 0, 1], 1), { speed: 41, angle: 36, spray: 46, rpm: 2300 }), c = P.log.find((e) => e.k === 'catch' && e.air), h = P.log.find((e) => e.k === 'score' && e.who === 'R3'); assert.ok(c && outs(P, 'B').length, ko(P)); assert.ok(h && h.t > c.t + 2, ko(P)); assert.equal(P.result.runs, 1); });
test('투아웃에 뜬공이 잡히면 점수가 없다', () => { const P = hit(st([0, 1, 1], 2), { speed: 41, angle: 36, spray: 46, rpm: 2300 }); assert.equal(P.result.runs || 0, 0, ko(P)); assert.equal(P.outs, 3); });
test('투아웃 만루의 땅볼이 포스아웃으로 끝나면 먼저 홈을 밟았어도 점수가 아니다', () => { const P = some((i) => hit(st([1, 1, 1], 2), { speed: 30 + i % 6, angle: -7, spray: 40 + i * 1.3 }, { seed: i + 1 }), (P) => P.outs === 3 && P.log.some((e) => e.k === 'score') && outs(P).at(-1).how === 'force'); assert.equal(P.result.runs || 0, 0, ko(P)); });
test('노아웃 1·2루의 높은 내야 뜬공은 인필드 플라이: 타자만 아웃되고 주자는 제자리', () => { const P = hit(st([1, 1, 0], 0), { speed: 29, angle: 66, spray: 55, rpm: 2600 }); assert.ok(P.ifly, ko(P)); assert.ok(outs(P, 'B').length, ko(P)); assert.equal(P.outs, 1, ko(P)); assert.deepEqual(P.result.state.bases.map(Boolean), [true, true, false]); });
test('1루에만 주자가 있거나 투아웃이면 인필드 플라이가 아니다', () => { for (const s of [st([1, 0, 0], 0), st([1, 1, 0], 2), st([0, 0, 0], 0)]) assert.ok(!hit(s, { speed: 29, angle: 66, spray: 55, rpm: 2600 }).ifly, JSON.stringify(s)); });
test('선 밖으로 굴러 나간 땅볼은 파울이고, 스트라이크가 하나 늘어난다', () => { for (const [k, n] of [[0, 1], [1, 2], [2, 2]]) { const P = hit(st([1, 0, 0], 0, { strikes: k }), { speed: 30, angle: -8, spray: 104 }); assert.equal(P.dead, 'foul', ko(P)); assert.equal(P.result.state.strikes, n); assert.deepEqual(P.result.state.bases.map(Boolean), [true, false, false]); } });
test('파울 지역의 뜬공도 땅에 닿기 전에 잡으면 아웃이다', () => { const P = some((i) => hit(st([0, 0, 0]), { speed: 25 + i % 6, angle: 62, spray: 98 + i * 0.8, rpm: 2400 }, { seed: i + 1 }), (P) => outs(P, 'B').length); assert.equal(outs(P, 'B')[0].how, 'fly', ko(P)); });
test('담장을 넘기면 홈런: 주자와 타자가 모두 들어온다', () => { const P = hit(st([1, 0, 1], 1), { speed: 47, angle: 29, spray: 60, rpm: 2400 }); assert.equal(P.dead, 'home_run', ko(P)); assert.equal(P.result.runs, 3); assert.equal(P.outs, 1); });
test('볼 넷이면 1루로 걸어가고, 만루면 한 점이 들어온다', () => { const P = pitch(st([1, 1, 1], 1, { balls: 3 }), { to: [0.6, 0.3] }); assert.equal(P.result.runs, 1, ko(P)); assert.deepEqual(P.result.state.bases.map(Boolean), [true, true, true]); const Q = pitch(st([0, 1, 0], 1, { balls: 3 }), { to: [0.6, 0.3] }); assert.deepEqual(Q.result.state.bases.map(Boolean), [true, true, false]); assert.equal(Q.result.runs || 0, 0); });
test('몸에 맞는 공이면 1루로 간다', () => { const P = pitch(st([0, 0, 1], 0), { hbp: true, to: [-0.55, 1.2] }); assert.equal(P.dead, 'hbp', ko(P)); assert.deepEqual(P.result.state.bases.map(Boolean), [true, false, true]); });
test('삼진: 공을 잡으면 아웃, 1루가 비었을 때 빠뜨리면 타자가 뛸 수 있다', () => { const P = pitch(st([0, 0, 0], 0, { strikes: 2 }), { swing: { clip: 'Swing_A', miss: true } }); assert.equal(outs(P, 'B')[0].how, 'strikeout', ko(P)); const drop = { type: 'fork', to: [0.05, 0.12], swing: { clip: 'Swing_A', miss: true }, pass: { dx: 1.2, sp: 6 } }; const Q = pitch(st([0, 0, 0], 0, { strikes: 2 }), drop); assert.ok(Q.d3, ko(Q)); const R = pitch(st([1, 0, 0], 1, { strikes: 2 }), drop); assert.ok(!R.d3 && outs(R, 'B').length, ko(R)); const S = pitch(st([1, 0, 0], 2, { strikes: 2 }), drop); assert.ok(S.d3, ko(S)); });
test('뜬공에 일찍 뛰어 나간 주자는 돌아와야 하고, 늦으면 아웃된다', () => { let n = 0; const P = some((i) => { const P = newPlay({ seed: i + 1, state: st([1, 0, 0], 0), user: { R: 'R1' } }, { tape: false }); P.hit({ speed: 34 + i % 4, angle: 30 + i % 9, spray: 24 + i, rpm: 2100 }, HIT_AT); let k = 0; while (P.phase !== 'over' && k++ < 3000) { P.input.run = P.t < 0.4 ? null : 'go'; P.step(1 / 60); } n++; return P; }, (P) => P.flyCaught && P.outs === 2); const o = outs(P, 'R1')[0]; assert.ok(['retouch', 'appeal', 'double', 'force', 'tag'].includes(o.how), o.how + ' ' + ko(P)); assert.ok(n); });
test('도루: 포수가 받아 2루로 던지고, 태그가 있어야 아웃이다', () => { const seen = new Set(); for (let i = 0; i < 24; i++) { const P = pitch(st([1, 0, 0], 0), { steal: [1], to: [0.1, 0.8], jump: 0.05 + i * 0.03 }, { seed: i + 1 }); const o = outs(P, 'R1')[0]; seen.add(o ? 'out' : 'safe'); if (o) assert.equal(o.how, 'tag', ko(P)); assert.equal(P.result.state.balls + P.result.state.strikes + (P.result.state.outs > 1 ? 1 : 0) > 0, true); } assert.equal(seen.size, 2, [...seen].join()); });

// 어떤 타구가 나와도 지켜야 하는 것
test('무작위 타구 240개: 끝이 있고, 아웃은 셋까지, 한 베이스에는 한 명만', () => {
  const r = rng(77), g = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
  for (let i = 0; i < 240; i++) {
    const s = st([r() < 0.5, r() < 0.4, r() < 0.3], Math.floor(r() * 3)), h = { speed: Math.max(12, Math.min(48, 36 + g() * 7)), angle: Math.max(-28, Math.min(70, 9 + g() * 20)), spray: 45 + g() * 27 }, P = hit(s, h, { seed: i + 1, lefty: r() < 0.4 }), id = JSON.stringify({ s, h, i });
    assert.ok(P.result, '결과 없음 ' + id); assert.ok(P.t - P.hitT < 22, '너무 긺 ' + id); assert.ok(P.outs <= 3, id);
    const on = P.R.filter((x) => !x.out && !x.done && !x.box && x.touched > 0 && P.outs < 3 && !P.dead).map((x) => Math.round(x.s / B)); assert.equal(new Set(on).size, on.length, `한 베이스에 두 명 ${on} ${id} ${ko(P)}`);
    const n = s.bases.filter(Boolean).length + 1, end = P.outs < 3 && P.dead !== 'foul' ? P.result.state.bases.filter(Boolean).length + (P.outs - s.outs) + (P.result.runs || 0) : n; assert.equal(end, n, `주자 수가 맞지 않음 ${id} ${ko(P)}`);
  }
});
