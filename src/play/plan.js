// 한 플레이의 시간표 짜기(3D 없이 계산만): 타구 → 수비가 잡음 → 송구 → 주자 도착 → 판정 엔진(rules.js)으로 아웃·세이프·득점.
// 화면(src/app/plays.js)과 Node 테스트·정답 계산(src/app/judge.js)이 같은 시간표를 쓰므로 장면과 정답이 늘 같음.
import { simulate, launch, sampleAt } from './physics.js';
import * as R from '../rules.js';

const S2 = Math.SQRT1_2;
export const uv = (u, v) => [(u + v) * S2, (u - v) * S2];
export const B = R.BASE_DIST;
export const BASE_POS = { 0: [0, 0], 1: [B, 0], 2: [B, B], 3: [0, B], 4: [0, 0] };   // 0 = 타석(홈), 4 = 홈(득점)
export const FIELD_POS = {   // 수비 위치(엔진 좌표)
  1: uv(18.5, 0), 2: uv(-0.85, 0), 3: [25.5, 3.6], 4: [33.5, 17.5], 5: [3.6, 25.5], 6: [17.5, 33.5],
  7: [28, 80], 8: [68, 68], 9: [80, 28],
};
export const CONTACT = [...uv(0.25, 0), 0.85];        // 타구가 시작되는 곳(엔진 x, y, 높이)
export const BATTER_SPOT = [-0.28, -0.74];   // 오른손 타자 서는 자리(u, v): 스윙 동작에서 방망이가 맞는 점(CONTACT)에 오도록
export const T = {
  react: 0.3,            // 수비가 타구를 보고 출발
  batterGo: 0.85,        // 타자가 스윙을 마치고 1루로 출발
  runnerGo: 0.25,        // 주자 출발(맞는 순간부터)
  vRunner: 8.0, vBatter: 7.5,
  lead: 3.5,             // 주자 리드(투구 때 베이스에서 떨어진 거리 + 2차 리드)
  transferGround: 0.55, transferFly: 0.7, relay: 0.45,   // 잡고 던지기까지·중계(병살 피벗)
  vThrowIn: 30, vThrowOut: 34,
  tagApply: 0.18,        // 공을 받고 주자 몸에 태그하기까지
};
const FV = { 1: 6.6, 2: 5.8, 3: 6.8, 4: 7.2, 5: 6.8, 6: 7.3, 7: 7.6, 8: 7.9, 9: 7.6 };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// 베이스를 지키러 가는 수비수
export function coverer(base, fielder) {
  if (base === 1) return fielder === 3 ? 1 : 3;
  if (base === 2) { const right = [3, 4, 9].includes(fielder); const c = right ? 6 : 4; return c === fielder ? (c === 6 ? 4 : 6) : c; }
  if (base === 3) return fielder === 5 ? 6 : 5;
  return 2;
}

// 주자 경로: from 베이스(0=홈 타석,1,2,3)에서 to 베이스까지 베이스를 차례로 지나는 점들
function basePath(from, to, lead = 0) {
  const pts = [];
  const p0 = BASE_POS[from], p1 = BASE_POS[from + 1];
  const d = dist(p0, p1);
  pts.push(lead ? [p0[0] + (p1[0] - p0[0]) * lead / d, p0[1] + (p1[1] - p0[1]) * lead / d] : [...p0]);
  for (let b = from + 1; b <= to; b++) pts.push([...BASE_POS[b]]);
  return pts;
}
// 경로 위를 일정한 빠르기로 달릴 때 각 베이스 도착 시각
function timeline(pts, t0, v) {
  const ts = [t0];
  for (let i = 1; i < pts.length; i++) ts.push(ts[i - 1] + dist(pts[i - 1], pts[i]) / v);
  return ts;
}

/**
 * spec = {
 *   state: { outs, bases:[1루,2루,3루] },
 *   hit: { speed, angle, spray, rpm }            // 타구(physics.launch)
 *   field: { by: 수비 번호, air: true|false, drop: false }   // air: 뜬공을 땅에 닿기 전에 잡음 / drop: 놓침
 *   throws: [1|2|3|4, ...]                        // 공을 잡은 뒤 차례로 던질 베이스(4 = 홈)
 *   runners: { B: 목표 베이스, 1: {to, go:'contact'|'catch'|'early'}, 2: …, 3: … }   // go: 출발 시점(뜬공 태그업)
 * }
 */
export function planPlay(spec) {
  const st = R.newGame(spec.state || {});
  const L = launch({ ...spec.hit, from: CONTACT });
  const tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 9 });
  const fd = spec.field || {};
  const by = fd.by;
  const fp = FIELD_POS[by];
  const of = tr.events.overFence;
  if (of && of.fair) return overFence(spec, st, tr, of);
  // ── 수비가 공을 잡는 순간 ───────────────────────────
  let catchS = null, air = false;
  const S = tr.samples;
  const land = tr.events.firstLand?.t ?? Infinity;
  if (fd.air && !fd.drop) {
    // 땅에 닿기 전, 떨어지는 공이 허리~머리 높이일 때(달려가서 닿을 수 있는 가장 이른 때)
    const cand = S.filter((s, i) => s.t < land && s.h < 2.2 && s.h > 0.5 && i > 0 && S[i - 1].h > s.h);
    catchS = cand.find((s) => T.react + dist([s.x, s.y], fp) / FV[by] <= s.t) || cand[cand.length - 1];
    air = true;
  } else {
    const t0 = fd.drop ? land + 0.5 : 0;
    catchS = S.find((s) => s.t >= t0 && s.h < 1.0 && T.react + dist([s.x, s.y], fp) / FV[by] <= s.t);
    if (!catchS) {                                             // 공이 먼저 멈춤: 수비가 멈춘 공까지 달려가 잡음
      const e = S[S.length - 1];
      catchS = { ...e, t: Math.max(e.t, T.react + dist([e.x, e.y], fp) / FV[by]), h: 0 };
    }
  }
  const tCatch = catchS.t;
  const caught = air;                                          // 뜬공을 땅에 닿기 전에 잡았나
  const fair = R.fairFoul(fairInput(tr, catchS, air)) === 'fair';
  // ── 주자 ──────────────────────────────────────────
  const runners = {};
  const batterRuns = fair && !caught;
  if (spec.runners?.B !== undefined || batterRuns) {
    const to = spec.runners?.B ?? 1;
    const pts = basePath(0, to);
    runners.B = { from: 0, to: caught ? 0 : to, pts, ts: timeline(pts, T.batterGo, T.vBatter), go: 'contact' };
  }
  for (const k of [1, 2, 3]) {
    if (!st.bases[k - 1]) continue;
    // 따로 정하지 않은 주자: 타자가 달리면 밀려나는(포스) 주자만 한 베이스, 아니면 제자리
    const forcedHere = batterRuns && R.isForced(st.bases, k);
    const r = spec.runners?.[k] || { to: forcedHere ? k + 1 : k };
    const go = r.go || 'contact';
    const lead = go === 'catch' ? 0 : T.lead;
    const pts = basePath(k, Math.max(k, r.to), lead);
    const t0 = go === 'catch' ? tCatch + 0.12 : T.runnerGo;
    runners[k] = { from: k, to: Math.max(k, r.to), pts, ts: timeline(pts, t0, T.vRunner), go };
  }
  const arrive = (who, base) => {                              // 그 주자가 base에 닿는 시각
    const r = runners[who];
    if (!r || base > r.to || base <= r.from) return Infinity;
    return r.ts[base - r.from];
  };
  // ── 송구 ──────────────────────────────────────────
  const throws = [];
  let holder = by, tHold = tCatch + (air ? T.transferFly : T.transferGround), at = [catchS.x, catchS.y];
  const retired = [];
  const events = [];
  if (caught) {
    events.push({ t: tCatch, type: 'out', who: 'B', how: 'fly' });
    retired.push('B');
    if (runners.B) runners.B.out = tCatch;
  }
  for (const base of spec.throws || []) {
    const rec = coverer(base, by === holder ? by : holder);
    const to = BASE_POS[base];
    const v = Math.hypot(...at) > 45 ? T.vThrowOut : T.vThrowIn;
    const tRel = tHold, tArr = tRel + dist(at, to) / v + 0.05;
    // 이 베이스로 오는 주자(아직 아웃되지 않은): 뜬공이 잡혔으면 원래 베이스로 돌아오는 주자(리터치)
    let who = null, forced = false, runnerT = Infinity, kind = 'tag';
    if (caught) {
      for (const k of [1, 2, 3]) {
        const r = runners[k];
        if (!r || retired.includes(k)) continue;
        if (r.go === 'early' && r.from === base % 4 && base !== 4) {           // 일찍 떠난 주자: 원래 베이스로 돌아가야 함
          who = k; kind = 'retouch';
          const left = T.runnerGo, out = Math.min(tCatch, r.ts[r.ts.length - 1]);
          const gone = (out - left) * T.vRunner + T.lead;                       // 잡힐 때까지 간 거리(리드 포함)
          runnerT = tCatch + 0.25 + Math.min(gone, dist(BASE_POS[r.from], BASE_POS[r.from + 1])) / T.vRunner;
          r.back = { t0: tCatch + 0.25, t1: runnerT };
          break;
        }
        if (r.to >= base && r.from < base) { who = k; runnerT = arrive(k, base); break; }
      }
    } else {
      // 공이 가는 베이스로 오는 주자: 포스면 앞 주자부터
      const cands = ['B', 1, 2, 3].filter((k) => runners[k] && !retired.includes(k) && runners[k].to >= base && runners[k].from < base);
      who = cands.length ? cands[cands.length - 1] : null;
      if (who !== null) {
        runnerT = arrive(who, base);
        const idx = who === 'B' ? 'B' : who;
        forced = R.isForced(st.bases, idx, { batterRunning: !caught, retired });
        kind = forced ? 'force' : 'tag';
      }
    }
    let call = 'safe';
    if (who !== null) {
      if (kind === 'retouch') call = R.retouchRace({ ballAtBaseT: tArr, runnerBackT: runnerT });
      else call = R.judgeBase({ forced, ballT: tArr, tagT: tArr + T.tagApply, runnerT });
    }
    const tCall = kind === 'force' || kind === 'retouch' ? tArr : Math.min(tArr + T.tagApply, runnerT);
    throws.push({ from: holder, to: base, rec, tRel, tArr, fromPos: at, toPos: to, who, kind, call, runnerT, tCall });
    if (who !== null && call === 'out') {
      retired.push(who);
      runners[who].out = tCall;
      events.push({ t: tCall, type: 'out', who, how: kind === 'force' ? (who === 'B' ? 'batter_before_first' : 'force') : kind });
    }
    holder = rec; at = to; tHold = tArr + T.relay;
  }
  // ── 도착(세이프)·득점 ──────────────────────────────
  for (const [k, r] of Object.entries(runners)) {
    const who = k === 'B' ? 'B' : +k;
    if (retired.includes(who) || (who === 'B' && caught)) continue;
    if (r.go === 'early' && caught) {                       // 일찍 떠났지만 아웃 안 됨: 원래 베이스로 돌아감
      if (!r.back) {
        const gone = (Math.min(tCatch, r.ts[r.ts.length - 1]) - T.runnerGo) * T.vRunner + T.lead;
        r.back = { t0: tCatch + 0.25, t1: tCatch + 0.25 + gone / T.vRunner };
      }
      continue;
    }
    if (r.to === 4) events.push({ t: r.ts[r.ts.length - 1], type: 'score', who });
    else if (r.to > r.from) events.push({ t: r.ts[r.ts.length - 1], type: 'reach', who, base: r.to });
  }
  const res = R.resolvePlay(st, events);
  const end = Math.max(tCatch + 1.2, ...throws.map((x) => x.tArr + 1.0),
    ...Object.values(runners).map((r) => (r.out ?? r.back?.t1 ?? r.ts[r.ts.length - 1]) + 0.6));
  return { spec, tr, catch: { by, t: tCatch, x: catchS.x, y: catchS.y, h: catchS.h, air }, fair, caught, throws, runners, events, result: res, end, startState: st };
}

// 담장을 넘어간 공: 공중으로 넘으면 홈런(모두 득점), 바운드 뒤 넘으면 그라운드 룰 더블(타자 2루, 주자 2개 루)
function overFence(spec, st, tr, of) {
  const hr = !of.bounced;
  const res = hr ? R.homeRun(st) : R.groundRuleDouble(st);
  const runners = {};
  const trot = 8.5;                                            // 홈런: 장면이 너무 길지 않게 조금 빠르게 돎
  const tb = { B: hr ? 4 : 2 };
  for (const k of [1, 2, 3]) if (st.bases[k - 1]) tb[k] = hr ? 4 : Math.min(4, k + 2);
  for (const [k, to] of Object.entries(tb)) {
    const from = k === 'B' ? 0 : +k;
    const pts = basePath(from, to, from ? T.lead : 0);
    runners[k] = { from, to, pts, ts: timeline(pts, k === 'B' ? T.batterGo : T.runnerGo, hr ? trot : T.vRunner), go: 'contact' };
  }
  const by = spec.field?.by ?? 8;
  const end = Math.max(of.t + 1.5, ...Object.values(runners).map((r) => r.ts[r.ts.length - 1] + 0.6));
  const r = Math.hypot(of.x, of.y);
  return { spec, tr, catch: { by, t: of.t, x: of.x * (1 - 2 / r), y: of.y * (1 - 2 / r), h: 0, air: false, none: true }, fair: true, caught: false,
    throws: [], runners, events: [], result: { state: res.state, runs: res.runs }, end, startState: st, overFence: hr ? 'home_run' : 'ground_rule_double' };
}

function fairInput(tr, c, air) {
  if (air) return { touchedInAir: [c.x, c.y] };
  const e = tr.events;
  const b = {};
  if (e.firstLand) b.firstLand = [e.firstLand.x, e.firstLand.y];
  if (e.passedBase) b.passedBase = e.passedBase.side;
  b.touchedAt = [c.x, c.y];
  return b;
}

// 주자·수비 위치(엔진 좌표)를 시각 t에서
export function runnerAt(r, t) {
  if (r.back && t >= r.back.t0) {                         // 원래 베이스로 돌아가는 중
    const p0 = posOnPath(r, r.back.t0), p1 = BASE_POS[r.from];
    const k = Math.min(1, (t - r.back.t0) / Math.max(0.01, r.back.t1 - r.back.t0));
    return { pos: [p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k], moving: k < 1, dir: [p1[0] - p0[0], p1[1] - p0[1]] };
  }
  const stopT = r.out ?? Infinity;
  const tt = Math.min(t, stopT);
  const pos = posOnPath(r, tt);
  const last = r.ts[r.ts.length - 1];
  if (r.pts.length < 2) return { pos, moving: false, dir: [0, 1] };   // 제자리에 있는 주자(점 하나짜리 길)
  const i = Math.max(0, Math.min(r.pts.length - 2, r.ts.findIndex((x) => x > tt) - 1));
  const dir = [r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]];
  return { pos, moving: tt > r.ts[0] && tt < last && t < stopT, dir };
}
function posOnPath(r, t) {
  const { pts, ts } = r;
  if (t <= ts[0]) return [...pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (t <= ts[i]) {
      const k = (t - ts[i - 1]) / (ts[i] - ts[i - 1]);
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
    }
  }
  return [...pts[pts.length - 1]];
}
export { sampleAt };
