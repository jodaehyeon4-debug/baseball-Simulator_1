// 한 타석 엔진(3D 없이 계산): 존 구역·AI 투수 볼배합·AI 타자 스윙 판단·컨택·타구 만들기·자동 수비.
// 수치 기준(어사이드·웹 조사, 2026-11-29):
//  · Statcast 공격 구역(heart·shadow·chase·waste)별 리그 평균 스윙률 약 73%·53%·24%·7%
//  · 구역×결정별 득실(100구당 득점): heart 스윙 +0.42 / 참기 −5.92, shadow −3.62 / −0.06, chase −8.09 / +6.07, waste −12.29 / +5.63
//  · 헛스윙은 chase 구역에서 가장 많고, shadow가 heart보다 조금 많음
//  · 카운트: 3-0 뒤 wOBA .544, 0-2 뒤 삼진 47% / 2스트라이크면 방망이 속도가 느려짐(3-0보다 약 9km/h)
//  · 볼배합: 같은 길(터널)로 오다 다르게 휘는 공, 구속 차, 몸쪽 높은 공은 더 빠르게 느껴짐(effective velocity)
import { simulate, launch } from './physics.js';
import { planPlay, FIELD_POS, CONTACT } from './plan.js';
import { PITCHES, BREAKING } from './pitches.js';
import * as R from '../rules.js';

export const PLATE_HALF = 0.2159, BALL = 0.0366;
export const ZONE = { bottom: 0.5, top: 1.05 };
const BW = 2 * BALL;                                  // 공 한 개 너비

// 공이 지나간 곳(x: 홈플레이트 가운데에서 1루 쪽 +, z: 높이) → 공격 구역
export function attackZone(x, z, zone = ZONE) {
  const hw = PLATE_HALF, top = zone.top, bot = zone.bottom;
  const inZone = Math.abs(x) <= hw + BALL && z <= top + BALL && z >= bot - BALL;
  const dx = Math.abs(x) - hw, dzTop = z - top, dzBot = bot - z;
  const edge = Math.max(dx, dzTop, dzBot);            // 존 가장자리에서 바깥으로 얼마나(음수 = 안쪽)
  if (edge <= -BW) return 'heart';
  if (edge <= BW) return 'shadow';
  if (edge <= 0.25) return 'chase';
  return 'waste';
}
export const ZONE_KO = { heart: '한가운데(하트)', shadow: '경계(섀도)', chase: '유인구(체이스)', waste: '아주 먼 공(웨이스트)' };
export const isStrikeLoc = (x, z, zone = ZONE) => Math.abs(x) <= PLATE_HALF + BALL && z <= zone.top + BALL && z >= zone.bottom - BALL;

// 9칸 + 바깥 4칸 표적(투수·포수 모드에서 고르는 곳)
export function gridTarget(col, row, zone = ZONE) {      // col −2..2(타자 쪽 −), row −2..2(아래 −)
  const w = PLATE_HALF * 2 / 3, h = (zone.top - zone.bottom) / 3;
  const cx = col * w, cz = (zone.top + zone.bottom) / 2 + row * h;
  return [Math.max(-0.55, Math.min(0.55, cx)), Math.max(0.15, Math.min(1.45, cz))];
}

// 결정적 난수(같은 씨앗 → 같은 결과: 다시 보기·테스트용)
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const gauss = (r) => { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// ── 투수 제구: 노린 곳 + 오차(구종마다 다름) ─────────────────
const COMMAND = { four: 0.15, two: 0.16, cutter: 0.16, slider: 0.19, curve: 0.21, change: 0.19, split: 0.21,
  sweeper: 0.2, slurve: 0.21, kcurve: 0.21, fork: 0.23, palm: 0.2, screw: 0.22, knuckle: 0.3, eephus: 0.24, kick: 0.2 };
export function execute(pitch, target, r, skill = 1) {
  const sd = (COMMAND[pitch] || 0.13) / skill;
  return [target[0] + gauss(r) * sd, target[1] + gauss(r) * sd * 0.9];
}

// ── AI 투수(포수가 사인을 안 낼 때 / 타자 모드): 카운트에 맞춘 볼배합 ───────
export function aiPitchCall(state, repertoire, prev, r) {
  const { balls: b, strikes: s } = state;
  const ahead = s > b, behind = b > s + 0 && b >= 2;
  const offs = repertoire.filter((p) => p !== 'four' && p !== 'two');
  let pitch, col, row;
  if (behind || (b === 3)) {                          // 볼카운트가 불리: 스트라이크를 넣어야 함 → 패스트볼, 존 안쪽 가장자리
    pitch = r() < 0.75 ? 'four' : (offs[0] || 'four');
    col = r() < 0.5 ? -1 : 1; row = r() < 0.5 ? 0 : -1;
  } else if (ahead && s === 2) {                      // 2스트라이크: 결정구를 존 밖 아래·바깥으로(유인)
    pitch = offs.length && r() < 0.7 ? offs[Math.floor(r() * offs.length)] : 'four';
    if (pitch === 'four') { col = r() < 0.5 ? -1 : 1; row = 2; }   // 높은 패스트볼로 헛스윙 노리기
    else { col = r() < 0.6 ? 2 : 1; row = -2; }
  } else {                                            // 처음·같은 카운트: 섞어서 가장자리로
    pitch = r() < 0.55 ? 'four' : (offs.length ? offs[Math.floor(r() * offs.length)] : 'four');
    col = [-1, 1, 1, -1, 0, -2, 2][Math.floor(r() * 7)]; row = [-1, 0, 1, -1, -2][Math.floor(r() * 5)];
  }
  if (prev && prev.pitch === pitch && Math.abs(prev.col - col) < 1 && Math.abs(prev.row - row) < 1 && r() < 0.6) col = -col;   // 같은 공 같은 곳 연속은 피함
  return { pitch, col, row };
}

// ── AI 타자: 스윙할지 ───────────────────────────────────────
const BASE_SWING = { heart: 0.73, shadow: 0.53, chase: 0.24, waste: 0.07 };
export function batterSwings(state, pitch, x, z, profile, prev, r) {
  const zn = attackZone(x, z);
  let p = BASE_SWING[zn] * (profile?.aggr ?? 1);
  const { balls: b, strikes: s } = state;
  if (s === 2) p += zn === 'waste' ? 0.04 : 0.14;        // 2스트라이크: 비슷하면 친다(삼진 막기)
  if (b === 3 && s === 0) p *= 0.35;                     // 3-0: 대부분 하나 기다림
  else if ((b === 2 && s === 0) || (b === 3 && s === 1)) p += zn === 'heart' ? 0.12 : -0.05;   // 타자 카운트: 노리는 공만
  const brk = BREAKING.has(pitch);
  if (brk && zn === 'chase') p += 0.06;                  // 변화구 유인구는 처음엔 스트라이크처럼 보임
  if (prev && Math.abs(PITCHES[prev.pitch].kmh - PITCHES[pitch].kmh) > 15 && brk) p += 0.04;     // 빠른 공 뒤 느린 공에 속음
  return { swing: r() < Math.max(0, Math.min(0.97, p)), zone: zn, pSwing: p };
}

// ── 컨택(맞혔나·파울·인플레이)과 타구 ─────────────────────────
const CONTACT_P = { heart: 0.88, shadow: 0.79, chase: 0.56, waste: 0.36 };
const WHIFF_ADD = { four: 0, two: 0.02, cutter: 0.04, slider: 0.1, curve: 0.09, change: 0.08, split: 0.12,
  sweeper: 0.12, slurve: 0.09, kcurve: 0.1, fork: 0.13, palm: 0.06, screw: 0.08, knuckle: 0.11, eephus: -0.04, kick: 0.12 };   // 헛스윙을 더 끌어내는 정도(이퓨스는 느려서 오히려 맞히기 쉬움 — 대신 타이밍이 무너짐)
// 노림수: 타자가 '높은 공'·'낮은 공'·'가운데'를 노리고 들어감. 노린 곳에 오면 잘 맞고, 아니면 덜 맞음
export const GUESS_KO = { high: '높은 공', low: '낮은 공', mid: '가운데' };
export function inGuess(guess, x, z) {
  const mid = (ZONE.top + ZONE.bottom) / 2;
  if (guess === 'high') return z > mid + 0.1 && z < ZONE.top + 0.12;
  if (guess === 'low') return z < mid - 0.1 && z > ZONE.bottom - 0.12;
  if (guess === 'mid') return Math.abs(x) < 0.14 && Math.abs(z - mid) < 0.16;
  return null;
}
export function contactResult({ state, pitch, x, z, prev, timing = 0, r, profile, guess = null }) {
  const zn = attackZone(x, z);
  let pc = CONTACT_P[zn] - (WHIFF_ADD[pitch] || 0) + (profile?.contact ?? 0);
  const hitG = inGuess(guess, x, z);                                                 // null = 노림수 없음
  if (hitG === true) pc += 0.08; else if (hitG === false) pc -= 0.07;
  if (pitch === 'four' && z > ZONE.top - 0.05) pc -= 0.05;                         // 높은 패스트볼: 방망이 위로 지나감
  if (prev) {
    const dv = Math.abs(PITCHES[prev.pitch].kmh - PITCHES[pitch].kmh);
    if (dv > 15) pc -= 0.06;                                                         // 구속 차로 타이밍 뺏김
    if (prev.pitch === pitch && Math.hypot(prev.x - x, prev.z - z) < 0.15) pc += 0.06;   // 같은 공·같은 곳: 눈에 익음
  }
  const tAbs = Math.abs(timing);                                                     // 사람 타자: 타이밍(초) 오차
  pc -= tAbs > 0.09 ? 0.6 : tAbs > 0.05 ? 0.2 : 0;
  if (r() > Math.max(0.05, pc)) return { kind: 'whiff', zone: zn };
  // 맞힘: 파울인가
  let pf = { heart: 0.36, shadow: 0.48, chase: 0.58, waste: 0.68 }[zn] + (state.strikes === 2 ? 0.08 : 0) + Math.min(0.3, tAbs * 3);
  if (r() < pf) return { kind: 'foul', zone: zn, early: timing < -0.03, late: timing > 0.03 };
  // 인플레이: 구역이 좋을수록 세게, 공 높이로 뜨는 각, 타이밍으로 당겨 치기/밀어 치기
  const evMean = { heart: 38.5, shadow: 36.5, chase: 32, waste: 29 }[zn] + (profile?.power ?? 0) - (state.strikes === 2 ? 1.5 : 0) - tAbs * 25 + (hitG === true ? 2.5 : hitG === false ? -2 : 0);
  const speed = Math.max(18, evMean + gauss(r) * 5.5);                               // m/s(약 150km/h가 42m/s)
  const laMean = 4 + (z - 0.5) * 34 + (['curve', 'kcurve', 'slurve', 'split', 'fork', 'change', 'palm', 'screw', 'two'].includes(pitch) ? -6 : 0);
  const angle = Math.max(-25, Math.min(70, laMean + gauss(r) * 16));
  const pull = timing < 0 ? 1 : timing > 0 ? -1 : 0;                                // 빨리 치면 당겨서(3루 쪽), 늦으면 밀어서
  const spray = Math.max(3, Math.min(87, 45 + pull * 18 + gauss(r) * 20 + (profile?.pullBias ?? 6)));
  const rpm = angle > 10 ? 2000 + angle * 10 : angle < 0 ? -1100 : 1200;
  return { kind: 'inplay', zone: zn, hit: { speed, angle, spray, rpm } };
}

// ── 자동 수비: 공을 잡을 선수, 던질 곳(가장 좋은 선택) ─────────────
const FV = { 1: 6.6, 2: 5.8, 3: 6.8, 4: 7.2, 5: 6.8, 6: 7.3, 7: 7.6, 8: 7.9, 9: 7.6 };
export function chooseFielder(hit) {
  const L = launch({ ...hit, from: CONTACT });
  const tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 9 });
  const land = tr.events.firstLand?.t ?? Infinity;
  let best = null;
  for (let n = 1; n <= 9; n++) {
    if (n === 2 && !(hit.angle > 50)) continue;      // 포수는 높이 뜬 공만
    for (const s of tr.samples) {
      const air = s.t < land;
      if (air && !(s.h < 2.2 && s.h > 0.5)) continue;
      if (!air && s.h > 1.0) continue;
      const need = (air ? 0.55 : 0.35) + Math.hypot(s.x - FIELD_POS[n][0], s.y - FIELD_POS[n][1]) / FV[n] * (air ? 1.08 : 1);   // 뜬공은 낙하 지점 읽는 시간·곧지 않은 길
      if (need <= s.t) {
        if (!best || s.t < best.t) best = { n, t: s.t, air };
        break;
      }
    }
  }
  if (!best) {                                       // 아무도 못 닿음: 멈춘 공에 가장 가까운 선수
    const e = tr.samples[tr.samples.length - 1];
    let d0 = 1e9;
    for (let n = 3; n <= 9; n++) { const d = Math.hypot(e.x - FIELD_POS[n][0], e.y - FIELD_POS[n][1]); if (d < d0) { d0 = d; best = { n, t: e.t, air: false }; } }
  }
  return { by: best.n, air: best.air, tr };
}

// 안타일 때 주자가 갈 수 있는 만큼(공을 잡는 시각·거리로 어림)
export function autoRunners(state, field, catchT, catchDist) {
  const deep = catchDist > 70, mid = catchDist > 45;
  const run = {};
  if (field.air) {                                   // 뜬공: 잡히면 태그업(3루 주자, 깊으면 2루 주자도)
    if (state.bases[2] && catchDist > 60) run[3] = { to: 4, go: 'catch' };
    if (state.bases[1] && catchDist > 80) run[2] = { to: 3, go: 'catch' };
    return run;
  }
  if (!mid) return null;                             // 내야 땅볼: 기본(밀려나는 주자만)
  run.B = catchT > 7.5 ? 3 : catchT > 5.6 || catchDist > 82 ? 2 : 1;
  if (state.bases[2]) run[3] = { to: 4 };
  if (state.bases[1]) run[2] = { to: 4 };
  if (state.bases[0]) run[1] = { to: deep || run.B >= 2 ? 3 : 2 };
  // 앞 주자보다 뒤 주자가 같은 베이스로 가지 않게
  if (run[1] && run[2] && run[1].to >= 4) run[1].to = 3;
  if (run.B >= 2 && run[1] && run[1].to <= run.B) run[1].to = Math.min(4, run.B + 1);
  return run;
}

const THROW_SETS = [[], [1], [2], [3], [4], [2, 1], [3, 1], [4, 1]];
export function bestThrows(spec) {
  const bs = spec.state?.bases || [0, 0, 0], rn = spec.runners || {};
  const coming = (b) => b === 1 || (b === 2 && bs[0]) || (b === 3 && (bs[1] || bs[0])) || (b === 4 && (bs[2] || bs[1] || rn[1]?.to === 4));
  let best = null;
  for (const th of THROW_SETS) {
    if (th.length && !coming(th[0])) continue;       // 그 베이스로 오는 주자가 없으면 던질 까닭이 없음
    let p;
    try { p = planPlay({ ...spec, throws: th }); } catch { continue; }
    const outs = p.events.filter((e) => e.type === 'out').length, runs = p.result.runs;
    const score = outs * 1.0 - runs * 1.3 - th.length * 0.01;
    if (!best || score > best.score) best = { score, throws: th, plan: p };
  }
  return best;
}

// 맞은 공 → 플레이(수비가 가장 좋은 곳으로 던짐). override: { throws, runners } 사람이 고른 것
export function resolveBattedBall(state, hit, override = {}) {
  const f = chooseFielder(hit);
  const st = { outs: state.outs, bases: state.bases.map((x) => (x ? 1 : 0)) };
  const base = { state: st, hit, field: { by: f.by, air: f.air } };
  const probe = planPlay({ ...base, throws: [] });
  const dist = Math.hypot(probe.catch.x, probe.catch.y);
  const runners = override.runners ?? autoRunners(state, base.field, probe.catch.t, dist);
  const spec = runners ? { ...base, runners } : base;
  if (override.throws) return { spec: { ...spec, throws: override.throws }, plan: planPlay({ ...spec, throws: override.throws }) };
  if (probe.overFence || probe.caught && !Object.keys(runners || {}).length) return { spec: { ...spec, throws: [] }, plan: planPlay({ ...spec, throws: [] }) };
  const b = bestThrows(spec);
  return { spec: { ...spec, throws: b.throws }, plan: b.plan };
}

// ── 결과 이름·득실 ──────────────────────────────────────────
// 카운트별 기대 득점 변화 근사(100구당 수치를 1구로): 볼 +0.04~+0.09, 스트라이크 −0.04~−0.10
export function pitchValue(before, after) {
  const w = (s) => 0.048 * s.balls - 0.055 * s.strikes;
  return w(after) - w(before);
}
export function describe(plan) {
  if (plan.overFence === 'home_run') return '홈런';
  if (plan.overFence === 'ground_rule_double') return '인정 2루타';
  const outs = plan.events.filter((e) => e.type === 'out');
  if (plan.caught) return outs.length > 1 ? '뜬공 아웃(주자까지 더블 플레이)' : '뜬공 아웃';
  if (outs.length >= 2) return '병살';
  const B = plan.runners.B;
  if (outs.some((e) => e.who === 'B')) return '땅볼 아웃';
  if (outs.length === 1) return '야수 선택(앞 주자 아웃)';
  return B?.to >= 3 ? '3루타' : B?.to === 2 ? '2루타' : '안타';
}

// 볼배합 해설(투수·포수 모드): 방금 공이 왜 좋았나/나빴나
export function adviseSequence(state, call, prev, zone) {
  const tips = [];
  const { balls: b, strikes: s } = state;
  if (b === 0 && s === 0) tips.push(zone === 'heart' || zone === 'shadow' ? '초구 스트라이크를 노리는 건 좋아요. 0-1이 되면 타자 성적이 크게 떨어져요.' : '초구부터 존 밖이면 1-0으로 불리해지기 쉬워요.');
  if (b >= 2 && b > s && (zone === 'chase' || zone === 'waste')) tips.push('볼이 많을 때 존 밖으로 던지면 볼넷 위험이 커요.');
  if (s === 2 && (zone === 'chase' || zone === 'shadow') && call.pitch !== 'four') tips.push('2스트라이크에서 변화구를 존 밖으로! 헛스윙이 가장 많이 나오는 곳이 유인구(체이스) 구역이에요.');
  if (s === 2 && zone === 'heart') tips.push('2스트라이크에서 한가운데는 타자가 가장 치기 좋은 공이에요.');
  if (b === 3 && s === 0 && zone === 'heart') tips.push('3-0에서는 타자가 대부분 기다려요. 한가운데로 스트라이크를 잡아도 괜찮아요.');
  if (prev) {
    const dv = Math.abs(PITCHES[prev.pitch].kmh - PITCHES[call.pitch].kmh);
    if (dv >= 15) tips.push(`앞 공과 구속 차이 ${dv}km/h: 타자의 타이밍을 흔들어요.`);
    if (prev.pitch === call.pitch && Math.abs(prev.col - call.col) <= 0 && Math.abs(prev.row - call.row) <= 0) tips.push('같은 공을 같은 곳에 연속으로 던지면 타자 눈에 익어요.');
    if (prev.pitch === 'four' && ['slider', 'sweeper', 'cutter', 'split', 'fork', 'change', 'kcurve'].includes(call.pitch) && Math.abs(prev.row - call.row) <= 1) tips.push('패스트볼과 비슷한 길로 오다 꺾이는 공(터널링): 타자가 늦게 알아채요.');
  }
  return tips;
}

export { R };
