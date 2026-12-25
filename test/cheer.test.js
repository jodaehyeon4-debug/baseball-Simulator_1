import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS, KINDS, compose, numKo, readKo, wordAt } from '../src/game/song.js';
import { jamo, renderAll } from '../src/game/choir.js';
import { LINES, pieces } from '../src/game/lines.js';
import { Talk, kindOf } from '../src/game/talk.js';
import { Cheer, ofCareer, singer } from '../src/game/cheer.js';
import { SoloMatch } from '../src/game/solo.js';
import { newCareer } from '../src/game/career.js';

test('응원가: 같은 선수는 같은 노래, 다시 만들면 다른 노래', () => {
  const w = { name: '조대현', num: 7, club: 'KIA', kind: 'power' }, a = compose(w), b = compose(w), c = compose(w, 1); assert.deepEqual(a, b); assert.notDeepEqual(a.sing, c.sing); assert.ok(a.lyric.join(' ').includes('조대현'));
  const first = new Set(), all = Array.from({ length: 200 }, (_, i) => compose(w, i).lyric); for (const L of all) { first.add(L[0]); assert.ok(!L[0].includes('자랑') && L[0].includes('조대현')); assert.notEqual(L[0], L[2]); } assert.ok(first.size >= 15, String(first.size));
  assert.notDeepEqual(compose({ ...w, name: '김도영' }).sing.map((x) => x.midi), a.sing.map((x) => x.midi));
});
test('응원가: 어떤 이름과 유형이라도 박자 안에 들어가고 부를 수 있는 높이', () => {
  for (const kind of KINDS) for (const name of ['', '류', '박건', '강백호', '디아즈', '에레디아', '톨허스트김', 'Bo', '7번'] ) for (const [mood] of MOODS) for (let s = 0; s < 6; s++) {
    const S = compose({ name, num: s * 17 % 100, club: ['KIA', '삼성', 'SSG', 'NC'][s % 4], kind }, s, mood); assert.equal(S.mood, mood); let end = 0; for (const x of S.sing) { assert.ok(x.at >= end - 1e-6, `${name} ${x.s} 겹침`); end = x.at + x.len; assert.ok(x.at + x.len <= 32.01 && x.midi >= 50 && x.midi <= 77, `${x.s} ${x.midi}`); assert.match(x.s, /[가-힣]/); } for (const x of S.shout) assert.ok(x.at + x.len <= S.beats && /[가-힣]/.test(x.s)); assert.ok(wordAt(S, 0) && wordAt(S, S.beats * 3 + 35).t.endsWith('!'));
  }
});
test('소리 나는 대로 읽기', () => { assert.equal(numKo(37), '삼십칠'); assert.equal(numKo(10), '십'); assert.equal(numKo(0), '영'); assert.equal(readKo('SSG'), '에스에스지'); assert.equal(readKo('KIA'), '기아'); assert.equal(jamo('현').end, 'n'); assert.equal(jamo('가').end, null); });
test('응원가의 소리: 값이 깨지지 않고, 크기가 알맞고, 박자만큼 길다', () => {
  const S = compose({ name: '조대현', num: 7, club: 'KIA', kind: 'power' }), x = renderAll(S, { people: 3 }), d = x.data; let pk = 0, e = 0; for (const v of d) { assert.ok(Number.isFinite(v)); pk = Math.max(pk, Math.abs(v)); e += v * v; } assert.ok(pk > 0.8 && pk <= 0.93); const rms = Math.sqrt(e / d.length); assert.ok(rms > 0.08 && rms < 0.45, String(rms)); assert.ok(Math.abs(d.length / x.sr - (S.beats * 60) / S.bpm) < 0.01);
});
test('커리어의 내 선수는 고른 유형의 노래를 받는다', () => { const C = newCareer({ name: '강산', num: 9, pos: 6, type: 'spd', seed: 3 }); assert.equal(ofCareer(C, 'KIA').kind, 'speed'); C.tune = { n: 2, mood: 'grand' }; const w = singer({ career: true, idx: 5, C }, 'home', 5); assert.equal(w.seed, 2); assert.equal(w.mood, 'grand'); assert.equal(newCareer({ pos: 1, type: 'vel', seed: 1 }).pos === 1 && ofCareer(newCareer({ pos: 1, type: 'vel', seed: 1 }), 'KIA').kind, 'arm'); });

test('중계석의 말: 모자란 토막이 없고 존댓말로 끝난다', () => {
  const T = new Talk({}); for (const [k, L] of Object.entries(LINES)) { assert.ok(['c', 'a'].includes(L.who)); for (let i = 0; i < 12; i++) { const m = T.make(k, { b: '조대현', p: '네일', h: 'KIA', w: '삼성', no: '3번 타자', inn: '2회말' }); assert.ok(m.text.length > 1 && !m.text.includes('@') && !m.text.includes('undefined'), k); } } assert.ok(pieces({ names: ['김도영'], clubs: ['KIA'] }).length > 150);
});
test('중계석: 큰일이 작은 말을 끊고, 늦은 말은 버린다', () => {
  const said = [], T = new Talk({ hud: { say: (l) => l && said.push(l.key) } }); T.add('strike', {}, 1); T.tick(0.05); T.add('ball', {}, 1, 0, 0.3); T.add('hr', {}, 7, 0.2, 2); for (let i = 0; i < 60; i++) T.tick(0.05); assert.deepEqual(said, ['strike', 'hr']); T.on = false; T.add('hr', {}, 7); assert.equal(T.Q.length, 0);
});
test('중계석: 컴퓨터끼리의 한 경기를 끝까지 옳게 읽는다', () => {
  const M = new SoloMatch({ innings: 3, seed: 11 }), seen = new Set(); let g = 0; while (!M.done && g++ < 400) { M.hand = true; const X = M.step(); if (X.over) break; if (!X.play || X.steal) continue; const [k, w] = kindOf(X.play); assert.ok(LINES[k], k); assert.ok(LINES[w], w); seen.add(k); if (X.play.dead === 'home_run') assert.equal(k, 'hr'); if (k === 'bb') assert.equal(X.play.kind, 'ball'); } assert.ok(seen.size > 4, [...seen].join());
});
test('관중: 홈런이면 치는 쪽이 일어서고 맞은 쪽은 머리를 감싼다', () => {
  const set = {}, yell = [], fans = { mode: [{ up: 0, left: Infinity }, { up: 0, left: Infinity }], set: (t, o) => { set[t] = o; } }, Y = new Cheer({ fans, sound: { crowd: (k) => yell.push(k) } }), P = { state: { half: 'bottom', outs: 0 }, log: [], dead: 'home_run', h: { speed: 44 } }; Y.see({ k: 'dead', why: 'home_run' }, P, {}, false); assert.ok(set[0].up > 0.9 && set[1].sad > 0.4); assert.deepEqual(yell, ['roar', 'groan']);
  yell.length = 0; new Cheer({ sound: { crowd: (k) => yell.push(k) } }).see({ k: 'out', outs: 1, how: 'force' }, { ...P, dead: null }, {}, true); assert.equal(yell.length, 0, '심판일 때는 관중이 답을 알려 주지 않음');
});
