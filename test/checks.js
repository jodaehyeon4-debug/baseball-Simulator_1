// 여러 검사가 함께 쓰는 확인 방법: 상황 하나를 옳게 해 보기, 경기 한 판의 셈이 맞는지 보기
import assert from 'node:assert/strict';
import { Match } from '../src/game/match.js';
import { ALL, deal, makeGame, playAce, playMatch } from './headless.js';

// 상황마다 검사 하나: 옳게 고르면 별 셋이고, 결과 화면에 제목과 까닭이 있어야 한다
export function checkSits(test, roles, { seed = 5, level = 1 } = {}) {
  for (const s of ALL.filter((x) => roles.includes(x.role))) test(`${s.id} ${s.title}`, () => {
    const g = makeGame({ level }), r = playAce(g, deal(s, { seed, level }), { think: 0.6 }); assert.ok(r.done, '결과 화면까지 가지 못함'); assert.equal(r.res.stars, 3, r.res.title + ' / ' + r.res.why);
    assert.ok(r.res.title?.length > 1, '제목이 없음'); assert.doesNotMatch(JSON.stringify(r.res), /undefined|NaN|\[object/, JSON.stringify(r.res).slice(0, 300));
  });
}

// 수비수로 한 판: 반 이닝마다 아웃 셋, 점수판의 합과 점수, 기록이 서로 맞는지
export function checkMatch({ pos, seed, level }) {
  const M = new Match({ pos, seed, level }); let half = '', outs = 0, mine = 0; const r = playMatch(M, { level, each: (M, x) => {
    const S = M.st, k = S.inning + S.half; if (x.half || k !== half) { half = k; outs = 0; } assert.ok(S.outs >= outs && S.outs < 3, `아웃 ${outs} → ${S.outs}`); outs = S.outs; assert.equal(new Set(M.on.filter((v) => v !== null)).size, M.on.filter((v) => v !== null).length, '한 선수가 두 베이스에 있음 ' + M.on);
    S.bases.forEach((b, i) => assert.equal(!!b, M.on[i] !== null, `주자 표시가 다름 ${S.bases} ${M.on}`)); for (const t of ['away', 'home']) assert.equal(M.runs[t].reduce((a, v) => a + (v || 0), 0), S.score[t], '점수판의 합이 다름'); if (x.after) { mine++; assert.ok(x.after.title, '플레이 뒤의 한마디가 없음'); assert.doesNotMatch(JSON.stringify([x.after.title, x.after.sub, x.after.why]), /undefined|NaN/); }
  } });
  assert.ok(r.result, '경기가 끝나지 않음'); assert.ok(mine >= 4, '내 차례가 너무 적음 ' + mine); assert.ok(['win', 'walkoff', 'lose', 'tie'].includes(r.result.res)); const m = r.result.my; assert.ok(m.h <= m.ab && m.ab <= m.pa, JSON.stringify(m)); assert.doesNotMatch(JSON.stringify(r.result), /undefined|NaN/);
}
