// 판정 테스트 표 한 줄을 엔진에 돌려 보는 공용 코드 (Node 테스트·브라우저 화면 함께 사용)
import * as R from './rules.js';

const toBases = (b) => b.map(Boolean);
const toState = (st = {}) => R.newGame({ ...st, ...(st.bases ? { bases: toBases(st.bases) } : {}) });

export const RUNNERS = {
  position: (i) => R.POSITIONS[i.n],
  battingTeam: (i) => R.battingTeam({ half: i.half }),
  endHalf: (i) => R.endHalfIfNeeded(toState(i.state)),
  callPitch: (i) => R.callPitch(i),
  applyPitch: (i) => R.applyPitch(toState(i.state), i.kind, i.opts),
  fairFoul: (i) => R.fairFoul(i),
  awardOverFence: (i) => R.awardOverFence(i),
  battedBall: (i) => R.battedBall(i),
  judgeBase: (i) => R.judgeBase(i),
  overrunFirst: (i) => R.overrunFirst(i),
  forceBases: (i) => R.forceBases(toBases(i.bases)),
  isForced: (i) => R.isForced(toBases(i.bases), i.runner, i.opts),
  tagUp: (i) => R.tagUp(i),
  retouchRace: (i) => R.retouchRace(i),
  resolvePlay: (i) => R.resolvePlay(toState(i.state), i.events),
  homeRun: (i) => R.homeRun(toState(i.state)),
  groundRuleDouble: (i) => R.groundRuleDouble(toState(i.state)),
  judgeHitByPitch: (i) => R.judgeHitByPitch(i),
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 기대값에 적힌 항목만 비교. 다른 곳이 있으면 설명 문자열 목록을 돌려줌.
export function diff(actual, expect, path = '') {
  if (expect === null || typeof expect !== 'object' || Array.isArray(expect)) {
    const a = Array.isArray(actual) && path.endsWith('bases') ? actual.map(Number) : actual;
    return same(a, expect) ? [] : [`${path || '결과'}: 기대 ${JSON.stringify(expect)} / 엔진 ${JSON.stringify(a)}`];
  }
  return Object.entries(expect).flatMap(([k, v]) => diff(actual?.[k], v, path ? `${path}.${k}` : k));
}

export function runCase(c) {
  const fn = RUNNERS[c.fn];
  if (!fn) return { ok: false, problems: [`없는 함수: ${c.fn}`] };
  try {
    const actual = fn(c.input);
    const problems = diff(actual, c.expect);
    return { ok: problems.length === 0, actual, problems };
  } catch (e) {
    return { ok: false, problems: ['오류: ' + e.message] };
  }
}
