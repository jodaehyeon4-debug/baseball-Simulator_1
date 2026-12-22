// 야구 규칙 판정 엔진 v0.1 — 야구 규칙 시뮬레이션·야구 시뮬레이션 공용
// 기준: 공식야구규칙(KBO, OBR 조항 번호 체계) + KBO 리그 규정.
// 화면 없이 동작하는 순수 함수 모음. 상태는 바꾸지 않고 새 상태를 돌려준다.
//
// 좌표(미터): 홈플레이트 (0,0), 1루 (27.43,0), 3루 (0,27.43), 2루 (27.43,27.43).
//   x = 1루 쪽, y = 3루 쪽. x ≥ 0 이고 y ≥ 0 이면 페어 지역(파울 라인 위도 페어).
// 주자 표기: 'B' = 타자(타자주자), 1·2·3 = 그 루에 있던 주자, 4 = 홈(득점).

export const BASE_DIST = 27.43;
export const PLATE_HALF_WIDTH = 0.2159;   // 홈플레이트 폭 43.18cm의 절반
export const BALL_RADIUS = 0.0366;        // 공 둘레 약 23cm → 반지름 약 3.66cm

// KBO 리그 규정 값 — 시즌마다 바뀔 수 있으니 배포 전 확인(README 참고).
export const KBO = {
  innings: 9,
  extraInningsMax: 11,          // 정규시즌 연장 최대 이닝(2025~), 끝나도 동점이면 무승부
  abs: {                        // 자동 투구 판정 시스템 존(타자 키 비율) — 디테일 과정용, 값 확인 필요
    topRatio: 0.5635,
    bottomRatio: 0.2764,
    sideMargin: 0.02,
  },
};

export const POSITIONS = {
  1: '투수', 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수',
  6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수',
};

// ── 경기 상태 ─────────────────────────────────────────
export function newGame(over = {}) {
  return {
    inning: 1, half: 'top', outs: 0, balls: 0, strikes: 0,
    bases: [false, false, false],          // 1루·2루·3루에 주자가 있는지
    score: { away: 0, home: 0 },
    over: false, result: null,
    ...over,
  };
}

const clone = (s) => ({ ...s, bases: [...s.bases], score: { ...s.score } });
export const battingTeam = (s) => (s.half === 'top' ? 'away' : 'home');
export const fieldingTeam = (s) => (s.half === 'top' ? 'home' : 'away');

// 득점 반영 + 끝내기 확인 (7.01 — 마지막 이닝 말에 홈팀이 앞서는 순간 경기 끝)
function addRuns(s, n) {
  if (n <= 0 || s.over) return s;
  s.score[battingTeam(s)] += n;
  if (s.half === 'bottom' && s.inning >= KBO.innings && s.score.home > s.score.away) {
    s.over = true; s.result = 'home_walkoff';
  }
  return s;
}

// 3아웃이 되면 공수 교대, 경기 끝 여부 판정 (5.08(a) 이닝 종료, 7.01 정규 이닝·연장)
export function endHalfIfNeeded(state) {
  const s = clone(state);
  if (s.outs < 3 || s.over) return s;
  const { away, home } = s.score;
  if (s.half === 'top') {
    // 마지막 이닝 이후 초가 끝났는데 홈팀이 앞서면 말 공격은 하지 않는다
    if (s.inning >= KBO.innings && home > away) { s.over = true; s.result = 'home_win'; return s; }
    s.half = 'bottom';
  } else {
    if (s.inning >= KBO.innings && home !== away) {
      s.over = true; s.result = home > away ? 'home_win' : 'away_win'; return s;
    }
    if (s.inning >= KBO.extraInningsMax && home === away) {
      s.over = true; s.result = 'tie'; return s;      // KBO 정규시즌 무승부
    }
    s.inning += 1; s.half = 'top';
  }
  s.outs = 0; s.balls = 0; s.strikes = 0; s.bases = [false, false, false];
  return s;
}

function resetCount(s) { s.balls = 0; s.strikes = 0; return s; }

// ── 투구 판정 ─────────────────────────────────────────
// 스트라이크 존 안인가? (정의: 스트라이크 존 — 공의 일부라도 존을 지나면 스트라이크)
// pitch: { x: 플레이트 가운데에서 가로 거리(m), z: 높이(m) }
// zone: { top, bottom } (m) 또는 { batterHeight, mode: 'abs' }
export function inStrikeZone(pitch, zone) {
  let top = zone.top, bottom = zone.bottom, half = PLATE_HALF_WIDTH;
  if (zone.mode === 'abs') {
    top = zone.batterHeight * KBO.abs.topRatio;
    bottom = zone.batterHeight * KBO.abs.bottomRatio;
    half += KBO.abs.sideMargin;
  }
  const r = BALL_RADIUS;
  return Math.abs(pitch.x) - r <= half && pitch.z - r <= top && pitch.z + r >= bottom;
}

// 심판 판정: 스트라이크인가 볼인가 (정의: 스트라이크·볼)
// p: { x, z, zone, swung, bounced(땅에 먼저 닿음), contact: 'none'|'foul'|'fair'|'foul_tip' }
export function callPitch(p) {
  if (p.swung && (p.contact === undefined || p.contact === 'none')) return 'strike';  // 헛스윙은 공 위치와 상관없이
  if (p.contact === 'foul') return 'foul';
  if (p.contact === 'foul_tip') return 'foul_tip';
  if (p.contact === 'fair') return 'in_play';
  // 치지 않은 공: 땅에 닿지 않고(in flight) 존을 지나야 스트라이크
  if (!p.bounced && inStrikeZone(p, p.zone)) return 'strike';
  return 'ball';
}

// 몸에 맞는 공 판정 (5.05(b)(2))
// hbp: { swung, inZone, triedToAvoid }
export function judgeHitByPitch(h) {
  if (h.swung) return 'strike';                 // 스윙했으면 스트라이크(볼데드)
  if (h.inZone) return 'strike';                // 존 안에서 맞으면 스트라이크
  if (h.triedToAvoid === false) return 'ball';  // 피하려 하지 않았으면 볼
  return 'hbp';
}

// 투구 하나를 카운트에 반영
// kind: 'ball' | 'strike' | 'foul' | 'foul_bunt' | 'foul_tip' (포수가 잡은 파울팁) | 'hbp'
// 세 번째 스트라이크를 포수가 못 잡으면 opts.thirdStrikeCaught = false
export function applyPitch(state, kind, opts = {}) {
  let s = clone(state);
  const events = [];
  const strike = () => {
    s.strikes += 1;
    if (s.strikes >= 3) {
      const caught = opts.thirdStrikeCaught !== false;
      // 낫아웃: 3번째 스트라이크를 못 잡았고, 1루가 비었거나 2아웃이면 타자가 1루로 뛸 수 있다 (5.09(a)(2)(3))
      if (!caught && (!s.bases[0] || s.outs === 2)) {
        events.push('dropped_third_strike'); resetCount(s);
        return 'dropped_third_strike';
      }
      s.outs += 1; resetCount(s); events.push('strikeout');
      return 'strikeout';
    }
    return 'strike';
  };
  let result;
  switch (kind) {
    case 'ball':
      s.balls += 1;
      if (s.balls >= 4) { const r = awardForced(s); s = r.state; events.push(...r.events); result = 'walk'; }
      else result = 'ball';
      break;
    case 'strike': result = strike(); break;
    case 'foul':      // 2스트라이크 이후 파울은 카운트 그대로 (정의: 스트라이크)
      if (s.strikes < 2) s.strikes += 1;
      result = 'foul'; break;
    case 'foul_bunt': // 번트 파울은 2스트라이크에서도 스트라이크 → 삼진 (5.09(a)(4))
      result = strike(); if (result === 'strike') result = 'foul'; break;
    case 'foul_tip':  // 잡은 파울팁은 스트라이크, 인플레이 (정의: 파울팁)
      result = strike(); break;
    case 'hbp': {
      const r = awardForced(s); s = r.state; events.push(...r.events); result = 'hbp'; break;
    }
    default: throw new Error('알 수 없는 투구: ' + kind);
  }
  s = endHalfIfNeeded(s);
  return { state: s, result, events };
}

// 볼넷·몸에 맞는 공: 타자가 1루, 밀려나는(포스) 주자만 한 베이스씩 (5.05(b)(1)(2), 5.06(b)(3))
export function awardForced(state) {
  const s = clone(state);
  const b = s.bases;
  const events = ['batter_to_1B'];
  let runs = 0;
  if (b[0]) {
    if (b[1]) {
      if (b[2]) { runs += 1; events.push('R3_scores'); }
      b[2] = true; events.push('R2_to_3B');
    }
    b[1] = true; events.push('R1_to_2B');
  }
  b[0] = true;
  resetCount(s);
  addRuns(s, runs);
  return { state: s, runs, events };
}

// ── 페어·파울 (정의: 페어볼·파울볼) ─────────────────────
export const isFairPoint = ([x, y]) => x >= 0 && y >= 0;
const beyondBases = ([x, y]) => x > BASE_DIST || y > BASE_DIST;

// b: {
//   hitPole        파울 폴에 맞음
//   overFence      [x,y] 공중으로 펜스를 넘어간 지점
//   touchedInAir   [x,y] 땅에 닿기 전에 사람(수비수 등)이 닿은 곳
//   firstLand      [x,y] 처음 떨어진 곳
//   hitBase        1루·3루 베이스에 맞음
//   passedBase     'fair'|'foul' 1루·3루를 지날 때 어느 쪽이었나
//   touchedAt      [x,y] 땅에 닿은 뒤 사람이 처음 닿은 곳
//   settled        [x,y] 멈춘 곳
// }
export function fairFoul(b) {
  if (b.hitPole) return 'fair';
  if (b.overFence) return isFairPoint(b.overFence) ? 'fair' : 'foul';
  if (b.touchedInAir) return isFairPoint(b.touchedInAir) ? 'fair' : 'foul';
  if (b.firstLand && beyondBases(b.firstLand)) return isFairPoint(b.firstLand) ? 'fair' : 'foul';
  // 내야에 떨어진 공: 베이스를 맞거나, 베이스를 지날 때 위치, 또는 처음 닿은/멈춘 곳으로
  if (b.hitBase) return 'fair';
  if (b.passedBase) return b.passedBase;
  if (b.touchedAt) return isFairPoint(b.touchedAt) ? 'fair' : 'foul';
  if (b.settled) return isFairPoint(b.settled) ? 'fair' : 'foul';
  throw new Error('페어·파울을 판단할 정보가 부족함');
}

// 펜스를 넘어간 공의 안전진루권: 공중으로 넘으면 홈런, 페어 지역에 바운드 후 넘으면 2루 (5.05(a)(5)(6))
export function awardOverFence({ fair, bounced }) {
  if (!fair) return { award: 'foul' };
  return bounced ? { award: 'ground_rule_double', bases: 2 } : { award: 'home_run', bases: 4 };
}

// 친 공을 땅에 닿기 전에 잡으면(페어·파울 모두) 타자 아웃 (5.09(a)(1))
export function battedBall({ fair, caughtInAir }) {
  if (caughtInAir) return 'batter_out';
  return fair ? 'in_play' : 'foul';
}

// ── 포스·태그 ─────────────────────────────────────────
// 타자가 주자가 되었을 때 밀려나는(포스) 주자 — 타자부터 빈틈없이 이어진 주자만 (정의: 포스 플레이)
// retired: 이번 플레이에서 이미 아웃된 'B'·1·2 (뒤 주자가 아웃되면 앞 주자의 포스가 풀린다 — 5.09(b)(6) 원주)
export function isForced(bases, runner, { batterRunning = true, retired = [] } = {}) {
  if (!batterRunning) return false;               // 뜬공이 잡히는 등 타자가 주자가 아니면 포스 없음
  if (runner === 'B') return !retired.includes('B');
  if (retired.includes('B')) return false;
  for (let k = 1; k <= runner; k++) {
    if (!bases[k - 1]) return false;              // 사이에 빈 루가 있으면 포스 아님
    if (k < runner && retired.includes(k)) return false;
  }
  return true;
}

// 포스 아웃을 잡을 수 있는 베이스 (1=1루 … 4=홈) — 수비 모드 '어디로 던질까'
export function forceBases(bases) {
  const out = [1];
  if (bases[0]) { out.push(2); if (bases[1]) { out.push(3); if (bases[2]) out.push(4); } }
  return out;
}

// 접전 판정. forced면 공을 가진 수비수가 베이스를 먼저 밟아야(ballT), 아니면 주자를 먼저 태그해야(tagT) 아웃.
// 규칙은 '먼저'일 때만 아웃이므로 같은 시각이면 세이프로 처리한다(동시=세이프는 관례, 규칙서에 따로 적힌 문장은 없음).
export function judgeBase({ forced, ballT = null, tagT = null, runnerT }) {
  const t = forced ? ballT : tagT;
  if (t === null || t === undefined) return 'safe';
  return t < runnerT ? 'out' : 'safe';
}

// 1루 오버런: 지나친 뒤 곧바로 돌아오면 태그되어도 아웃이 아니다. 2루로 가려는 동작을 하면 태그 아웃될 수 있다 (5.09(b)(11))
export function overrunFirst({ returnedImmediately, attemptedSecond, taggedOffBase }) {
  if (!taggedOffBase) return 'safe';
  if (attemptedSecond || !returnedImmediately) return 'out';
  return 'safe';
}

// ── 태그업 (정의: 포구 원주, 5.09(b)(5), 5.09(c)(1)) ──────
// 공에 수비수가 '처음 닿은 순간'부터 출발할 수 있다(완전히 잡은 순간이 아님).
export function tagUp({ caught, firstTouchT, leaveT }) {
  if (!caught) return 'not_needed';               // 뜬공이 떨어지면 다시 밟을 필요 없음
  return leaveT >= firstTouchT ? 'legal' : 'early';
}

// 원래 루로 돌아가기 전에 수비수가 그 루를 밟거나 주자를 태그하면 아웃(어필)
export function retouchRace({ ballAtBaseT, runnerBackT }) {
  return ballAtBaseT < runnerBackT ? 'out' : 'safe';
}

// ── 한 플레이 처리 (득점 인정 포함, 5.08(a)) ─────────────
// events: 시각 순서와 상관없이 넣어도 됨. 각 항목:
//   { t, type: 'out',   who: 'B'|1|2|3, how: 'force'|'batter_before_first'|'tag'|'fly'|'strikeout'|'retouch' }
//   { t, type: 'reach', who, base: 1|2|3 }
//   { t, type: 'score', who }
// 세 번째 아웃이 '타자주자가 1루 가기 전 아웃' 또는 '포스 아웃'이면 그 플레이의 득점은 모두 무효,
// 그 밖의 아웃(태그·리터치 어필 등)이면 세 번째 아웃보다 먼저 홈을 밟은 득점만 인정.
export function resolvePlay(state, events) {
  let s = clone(state);
  const evs = [...events].sort((a, b) => a.t - b.t);
  const pos = {};                                  // 주자 → 현재 베이스
  s.bases.forEach((on, i) => { if (on) pos[i + 1] = i + 1; });
  const scored = [];
  let thirdOut = null;
  let thirdOutNoRuns = false;
  let batterReached = false;
  let outs = s.outs;
  for (const e of evs) {
    if (thirdOut) break;                           // 3아웃 뒤의 일은 반영하지 않음
    if (e.type === 'out') {
      delete pos[e.who]; outs += 1;
      if (outs === 3) {
        thirdOut = e;
        // 타자가 1루에 닿기 전 아웃(삼진·뜬공 포함)이거나 포스 아웃이면 득점 무효
        thirdOutNoRuns = e.how === 'force' || e.how === 'batter_before_first' || (e.who === 'B' && !batterReached);
      }
    } else if (e.type === 'reach') {
      pos[e.who] = e.base;
      if (e.who === 'B') batterReached = true;
    } else if (e.type === 'score') {
      delete pos[e.who]; scored.push(e);
    }
  }
  let runs = scored.length;
  if (thirdOut) {
    if (thirdOutNoRuns) runs = 0;
    else runs = scored.filter((e) => e.t < thirdOut.t).length;
  }
  const occ = Object.values(pos);
  if (outs < 3 && new Set(occ).size !== occ.length) throw new Error('한 베이스에 주자 둘');
  s.outs = Math.min(outs, 3);
  s.bases = [1, 2, 3].map((b) => occ.includes(b));
  resetCount(s);
  addRuns(s, runs);
  s = endHalfIfNeeded(s);
  return { state: s, runs, thirdOut: thirdOut ? thirdOut.how : null };
}

// 그라운드 룰 더블: 타자는 2루, 주자는 투구 당시 있던 루에서 2개 루 (5.05(a)(6), 5.06(b)(4)(F))
export function groundRuleDouble(state) {
  const s = clone(state);
  const [r1, r2, r3] = s.bases;
  const runs = (r2 ? 1 : 0) + (r3 ? 1 : 0);
  s.bases = [false, true, r1];
  resetCount(s); addRuns(s, runs);
  return { state: endHalfIfNeeded(s), runs };
}

// 홈런: 타자와 모든 주자 득점
export function homeRun(state) {
  const n = 1 + state.bases.filter(Boolean).length;
  const s = clone(state);
  s.bases = [false, false, false]; resetCount(s); addRuns(s, n);
  return { state: s, runs: n };
}

// ════════════════════════════════════════════════════════
// 심화 과정 판정 (2026-11-29). 조항 번호는 공식야구규칙(OBR 체계).
// ════════════════════════════════════════════════════════

// 인필드 플라이 (정의: 인필드 플라이, 5.09(a)(5)):
// 0·1아웃 + 1·2루 또는 만루 + 내야수가 보통의 수비로 잡을 수 있는 페어 뜬공(라이너·번트 시도 제외)
// → 심판이 선언하면 공을 잡든 놓치든 타자는 아웃. 주자는 위험을 안고 진루할 수 있음(잡히면 리터치 필요).
export function infieldFly({ outs, bases, fair = true, ordinaryEffort = true, liner = false, bunt = false }) {
  const runnersOk = bases[0] && bases[1];
  if (outs >= 2 || !runnersOk || !fair || !ordinaryEffort || liner || bunt) return 'not_infield_fly';
  return 'batter_out';
}

// 보크 (6.02(a), 5.06(b)(3)(A)): 주자가 있을 때 투수의 반칙 동작 → 모든 주자가 한 베이스씩, 카운트는 그대로.
// 주자가 없으면 보크가 아니라 '반칙 투구' → 볼 하나 (6.02(b)).
export function balk(state) {
  const s = clone(state);
  if (!s.bases.some(Boolean)) {
    s.balls += 1;
    if (s.balls >= 4) { const r = awardForced(s); return { state: r.state, call: 'illegal_pitch_walk', runs: r.runs }; }
    return { state: s, call: 'illegal_pitch', runs: 0 };
  }
  const runs = s.bases[2] ? 1 : 0;
  s.bases = [false, s.bases[0], s.bases[1]];
  addRuns(s, runs);
  return { state: s, call: 'balk', runs };
}

// 도루: 주자는 포스가 아니므로 태그로만 아웃 (judgeBase와 같은 원리)
export function steal({ tagT, runnerT }) {
  return judgeBase({ forced: false, tagT, runnerT });
}

// 폭투·포일 뒤 진루는 주자의 위험 부담(안전진루권 아님). 단, 볼넷이 되는 4번째 볼이 빠지면
// 타자·밀려나는 주자는 안전하게 1베이스 + 그 이상은 위험 부담. 투구가 관중석·더그아웃으로 들어가면 모두 1베이스 (5.06(b)(4)(H)).
export function pitchOutOfPlay(state) {
  const s = clone(state);
  const runs = s.bases[2] ? 1 : 0;
  s.bases = [false, s.bases[0], s.bases[1]];
  addRuns(s, runs);
  return { state: s, runs };
}

// 타격방해 (6.01(c), 5.05(b)(3)): 포수가 스윙하는 방망이에 닿는 등 → 타자 1루, 밀려나는 주자 한 베이스.
// (공격 측이 플레이 결과를 더 원하면 선택할 수 있지만 기본 과정에서는 1루 부여만 다룸)
export function catcherInterference(state) {
  const r = awardForced(state);
  return { state: endHalfIfNeeded(r.state), runs: r.runs };
}

// 주자가 페어 타구에 맞음 (5.09(b)(7), 5.06(c)(6)): 내야수(투수 제외)를 지나간 뒤가 아니면 그 주자 아웃, 볼데드,
// 타자는 1루(안타), 밀려나는 주자만 진루. 베이스를 밟고 있어도 마찬가지(인필드 플라이 선언 때만 예외).
export function runnerHitByBall({ passedInfielder = false, onBaseWithInfieldFly = false }) {
  if (passedInfielder || onBaseWithInfieldFly) return 'play_on';
  return 'runner_out';
}

// 주루방해 (6.01(h)): 공을 갖지 않은(받으려는 중도 아닌) 수비수가 주자를 막음.
// (1) 그 주자에게 플레이가 이뤄지는 중이면 → 즉시 볼데드, 그 주자는 마지막 밟은 루에서 적어도 1베이스 (6.01(h)(1))
// (2) 플레이가 없으면 → 플레이는 계속, 끝난 뒤 심판이 방해가 없었다면 갔을 루를 줌 (6.01(h)(2))
export function obstruction({ playOnRunner }) {
  return playOnRunner ? 'dead_award_one_base' : 'play_on_award_judged';
}

// 수비방해 (6.01(a)): 주자가 공을 처리하려는 수비수를 일부러 막음 → 그 주자 아웃, 볼데드
export function runnerInterference({ intentional = true, fielderFieldingBall = true }) {
  return intentional || fielderFieldingBall ? 'runner_out' : 'no_call';
}

// 베이스를 밟지 않고 지나감(어필, 5.09(c)(2)): 수비가 공을 가지고 그 베이스를 밟거나 주자를 태그하며 어필하면 아웃.
// 어필 전에 주자가 돌아와 밟으면(볼인플레이 중) 세이프. 어필은 다음 투구 전에 해야 함 (5.09(c) 끝 문단).
export function appealMissedBase({ missed, appealed, returnedFirst = false, beforeNextPitch = true }) {
  if (!missed) return 'safe';
  if (!appealed || !beforeNextPitch || returnedFirst) return 'safe';
  return 'out';
}

// 송구가 관중석·더그아웃으로(볼데드) (5.06(b)(4)(G)): 모든 주자(타자 포함) 2베이스.
// 기준: 내야수의 첫 플레이에서 나온 악송구면 '투구 당시' 위치, 그 밖에는 '송구한 순간' 위치.
export function throwOutOfPlay(state, { batterRunnerReached = 0, firstPlayByInfielder = true, runnerPosAtThrow = null }) {
  const s = clone(state);
  const pos = firstPlayByInfielder ? s.bases.map((on, i) => (on ? i + 1 : 0)).filter(Boolean) : (runnerPosAtThrow || []);
  const batterFrom = firstPlayByInfielder ? 0 : batterRunnerReached;
  const all = [...pos.map((p) => p + 2), batterFrom + 2];
  const runs = all.filter((b) => b >= 4).length;
  s.bases = [1, 2, 3].map((b) => all.includes(b));
  resetCount(s); addRuns(s, runs);
  return { state: endHalfIfNeeded(s), runs };
}

// 관중 방해 (6.01(e)): 관중이 경기장 안으로 손을 뻗어 공을 건드림 → 볼데드, 심판이 방해가 없었다면 됐을 결과를 줌.
// 담장 위 경기장 쪽으로 넘어온 뜬공을 관중이 막아 수비수가 못 잡았다면 → 타자 아웃.
export function spectatorInterference({ overField, wouldBeCaught }) {
  if (!overField) return 'no_interference';            // 관중석 쪽(담장 너머)이면 관중이 잡아도 방해 아님
  return wouldBeCaught ? 'batter_out' : 'award_bases';
}

// 자동 고의4구 (KBO 2018~, 5.05(b)(1)): 수비 팀이 알리면 공을 던지지 않고 타자 1루
export function intentionalWalk(state) {
  const r = awardForced(state);
  return { state: endHalfIfNeeded(r.state), runs: r.runs };
}
