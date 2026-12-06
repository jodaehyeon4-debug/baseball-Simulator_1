// 문항 → 정답(엔진으로 계산). 화면 코드와 Node 테스트가 함께 씀.
import * as R from '../rules.js';
import { planPlay } from '../play/plan.js';

const toBases = (b) => b.map(Boolean);
const toState = (st = {}) => R.newGame({ ...st, ...(st.bases ? { bases: toBases(st.bases) } : {}) });
const matches = (obj, m) => Object.entries(m).every(([k, v]) => JSON.stringify(obj[k]) === JSON.stringify(v));

export const countLabel = (b, s) => `${b}볼 ${s}스트라이크`;

export function answerFor(chapter, q, data = {}) {
  switch (chapter) {
    case 1: {
      if (q.type === 'pick') return { correct: q.pos, label: R.POSITIONS[q.pos] };
      if (q.fn === 'battingTeam') {
        const t = R.battingTeam(q.input);
        return { correct: q.labels[t], options: Object.values(q.labels) };
      }
      const st = R.endHalfIfNeeded(toState(q.input.state));
      const hit = q.options.find((o) => matches(st, o.match));
      return { correct: hit ? hit.label : null, options: q.options.map((o) => o.label) };
    }
    case 2: {
      const call = R.callPitch({ ...q.pitch, zone: data.zone, contact: 'none' });
      return { correct: call === 'strike' ? '스트라이크' : '볼', options: ['스트라이크', '볼'] };
    }
    case 3: {
      const s0 = R.newGame({ balls: q.start.balls, strikes: q.start.strikes });
      const r = R.applyPitch(s0, q.kind);
      const label = r.result === 'strikeout' ? '삼진 아웃' : r.result === 'walk' ? '볼넷(타자 1루로)'
        : countLabel(r.state.balls, r.state.strikes);
      // 보기: 정답 + 비슷한 오답
      const { balls: b, strikes: s } = q.start;
      const cand = new Set([label, countLabel(b, s), countLabel(Math.min(b + 1, 3), s), countLabel(b, Math.min(s + 1, 2)), '삼진 아웃', '볼넷(타자 1루로)']);
      const options = [...cand].filter((x) => x !== label).slice(0, 3);
      options.splice(Math.floor((b + s) % 4), 0, label);
      return { correct: label, options, result: r };
    }
    case 4: {
      const ff = R.fairFoul(q.ball);
      return { correct: ff === 'fair' ? '페어' : '파울', options: ['페어', '파울'], raw: ff };
    }
    default:
      return answerAdvanced(q);
  }
  return { correct: null };
}

// ── 5~10장: 플레이 시간표(plan.js) 또는 투구 한 개로 정답 계산 ──────────
export const basesLabel = (b) => {
  const on = [1, 2, 3].filter((k) => b[k - 1]);
  if (!on.length) return '주자 없음';
  if (on.length === 3) return '만루';
  return on.map((k) => `${k}루`).join('·').replace(/루·/g, '·');
};
const ALL_BASES = ['주자 없음', '1루', '2루', '3루', '1·2루', '1·3루', '2·3루', '만루'];
// 문제 글로 만든 고정 seed(문제마다 다르고, 다시 열어도 같음). 전에는 seed가 없어 모두 0 → 오답이 늘 목록 앞쪽, 정답 자리는 글자 수로 정해짐
const hashStr = (t = '') => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };
const seedOf = (q) => q.seed ?? hashStr(`${q.ask || ''}|${q.fn || q.type || ''}`);
const baseSet = (l) => (l === '만루' ? [1, 2, 3] : l === '주자 없음' ? [] : l.replace(/루/g, '').split('·').map(Number));
const pickOptions = (correct, pool, n = 4, seed = 0) => {
  let rest = pool.filter((x) => x !== correct);
  if (pool === ALL_BASES) {                        // 주자 보기는 정답과 한 명 차이 나는 헷갈리는 것부터(1·2루 ↔ 1·3루 등)
    const c = baseSet(correct);
    const diff = (l) => { const b = baseSet(l); return b.filter((k) => !c.includes(k)).length + c.filter((k) => !b.includes(k)).length; };
    rest = rest.map((l) => ({ l, d: diff(l), r: (hashStr(l) ^ seed) % 97 })).sort((a, b) => a.d - b.d || a.r - b.r).map((x) => x.l);
  } else {
    const k = rest.length ? seed % rest.length : 0;
    rest = [...rest.slice(k), ...rest.slice(0, k)];
  }
  const out = rest.slice(0, n - 1);
  out.splice(seed % (out.length + 1), 0, correct);   // 정답 자리도 문제마다 다르게
  return out;
};
const outsLabel = (start, res) => (res.state.half !== start.half || res.state.inning !== start.inning ? '3아웃(공수 교대)' : `${res.state.outs}아웃`);
const st0 = (i) => toState(i.state || {});
// 심화 판정 함수 이름 → 계산(문항의 input을 받음)
export const RULE_FNS = {
  infieldFly: (i) => R.infieldFly({ outs: i.outs ?? 0, bases: (i.bases || [0, 0, 0]).map(Boolean), ...i.ball }),
  balk: (i) => R.balk(st0(i)),
  steal: (i) => R.steal(i),
  pitchOutOfPlay: (i) => R.pitchOutOfPlay(st0(i)),
  catcherInterference: (i) => R.catcherInterference(st0(i)),
  runnerHitByBall: (i) => R.runnerHitByBall(i),
  obstruction: (i) => R.obstruction(i),
  runnerInterference: (i) => R.runnerInterference(i),
  appealMissedBase: (i) => R.appealMissedBase(i),
  throwOutOfPlay: (i) => R.throwOutOfPlay(st0(i), i.opts || {}),
  spectatorInterference: (i) => R.spectatorInterference(i),
  intentionalWalk: (i) => R.intentionalWalk(st0(i)),
  groundRuleDouble: (i) => R.groundRuleDouble(st0(i)),
  overrunFirst: (i) => R.overrunFirst(i),
  pitch: (i) => { const r = R.applyPitch(st0(i), i.kind, i.opts || {}); return { ...r, call: r.result }; },
};
export const HOW = { force: '포스 아웃: 공을 가지고 베이스만 밟으면 돼요', tag: '태그 아웃: 공을 든 손(글러브)으로 주자를 건드려야 해요' };

export function answerAdvanced(q) {
  if (q.type === 'static') return { correct: q.correct, options: q.options };
  if (q.type === 'pitch') {                         // 투구 하나(삼진·낫아웃·볼넷)
    const s0 = R.newGame({ ...q.state, bases: (q.state.bases || [0, 0, 0]).map(Boolean) });
    const r = R.applyPitch(s0, q.pitch, q.opts || {});
    let label;
    if (q.answer === 'bases') label = basesLabel(r.state.bases);
    else if (q.answer === 'runs') label = `${r.state.score.away + r.state.score.home - (s0.score.away + s0.score.home)}점`;
    else label = r.result === 'strikeout' ? '삼진 아웃' : r.result === 'dropped_third_strike' ? '타자가 1루로 뛸 수 있어요' : r.result === 'walk' ? '볼넷: 타자 1루로' : r.result;
    const pools = { bases: ALL_BASES, runs: ['0점', '1점', '2점'], default: ['삼진 아웃', '타자가 1루로 뛸 수 있어요', '볼넷: 타자 1루로', '아직 2스트라이크'] };
    return { correct: label, options: pickOptions(label, pools[q.answer] || pools.default, 3, seedOf(q)), result: r };
  }
  if (q.type === 'hbp') {
    const c = R.judgeHitByPitch(q.hbp);
    const label = { hbp: '몸에 맞는 공: 타자 1루로', ball: '볼(1루로 못 감)', strike: '스트라이크' }[c];
    return { correct: label, options: ['몸에 맞는 공: 타자 1루로', '볼(1루로 못 감)', '스트라이크'], raw: c };
  }
  if (q.type === 'play') {
    const p = planPlay(q.spec);
    const res = p.result;
    let label, pool;
    switch (q.answer) {
      case 'call': {
        const th = p.throws.find((t) => String(t.who) === String(q.focus ?? 'B'));
        const flyOut = p.caught && (q.focus ?? 'B') === 'B';
        label = flyOut || th?.call === 'out' ? '아웃' : '세이프';
        pool = ['아웃', '세이프'];
        return { correct: label, options: pool, plan: p };
      }
      case 'runs': label = `${res.runs}점`; pool = ['0점', '1점', '2점', '3점', '4점']; break;
      case 'outs': label = outsLabel(p.startState, res); pool = ['0아웃', '1아웃', '2아웃', '3아웃(공수 교대)']; break;
      case 'bases': label = basesLabel(res.state.bases); pool = ALL_BASES; break;
      case 'how': {
        const k = q.focus;
        label = R.isForced(p.startState.bases, k === 'B' ? 'B' : +k) ? HOW.force : HOW.tag;
        return { correct: label, options: [HOW.force, HOW.tag], plan: p };
      }
      default: label = '?'; pool = [];
    }
    return { correct: label, options: pickOptions(label, pool, Math.min(4, pool.length), seedOf(q)), plan: p };
  }
  if (q.type === 'rule') {                          // 심화: 판정 함수 하나로 정답 계산
    const fn = RULE_FNS[q.fn];
    if (!fn) return { correct: null };
    const raw = fn(q.input || {});
    let label, pool;
    if (q.answer === 'bases') { label = basesLabel(raw.state.bases); pool = ALL_BASES; }
    else if (q.answer === 'runs') { label = `${raw.runs}점`; pool = ['0점', '1점', '2점', '3점']; }
    else if (q.answer === 'count') { label = countLabel(raw.state.balls, raw.state.strikes); pool = q.pool; }
    else {
      const key = typeof raw === 'string' ? raw : raw.call;
      label = q.labels[key];
      pool = [...new Set(Object.values(q.labels).concat(q.extra || []))];
    }
    const options = q.answer && q.answer !== 'call' ? pickOptions(label, pool, Math.min(4, pool.length), seedOf(q)) : pool;
    return { correct: label, options, raw, result: raw.state ? { state: raw.state } : undefined };
  }
  if (q.type === 'choice' && q.fn === 'nextBatting') {   // 공수 교대 뒤 공격 팀
    const s = R.endHalfIfNeeded(R.newGame(q.input));
    const t = R.battingTeam(s);
    return { correct: q.labels[t], options: Object.values(q.labels) };
  }
  return { correct: null };
}
