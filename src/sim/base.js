// 시뮬레이터가 함께 쓰는 수치와 셈: 베이스 자리, 주루 길, 송구·달리기 시간.
import * as R from '../rules.js';
import { clamp, ss } from './body.js';

export const B = R.BASE_DIST, S2 = Math.SQRT1_2, MX = 17.98 * S2;
export const uv = (u, v) => [(u + v) * S2, (u - v) * S2];                      // u: 투수 쪽, v: 1루 쪽
export const toUV = (x, y) => [(x + y) * S2, (x - y) * S2];
export const BAG = { 0: [0.15, 0.15], 1: [B - 0.23, 0.23], 2: [B, B], 3: [0.23, B - 0.23], 4: [0.15, 0.15] };
// 수비수가 공을 쥐고 베이스를 밟으러 갈 자리: 1루는 안쪽 모서리(바깥쪽은 타자가 밟고 지나감)
export const STEP_AT = (k) => (k === 1 ? [BAG[1][0] - 0.10, BAG[1][1] + 0.17] : BAG[k]);
// 주자의 발이 베이스에 닿는 셈. 홈에서부터 잰 길에서 k루의 자리는 k × 27.43m
// EDGE: 그 자리에서 베이스의 가까운 모서리까지, RC: 달려와 밟는 순간 몸과의 거리(앞발이 0.2~0.48m 앞에 놓임), INTO: 베이스 쪽으로 붙는 양(1·3루는 파울선 안쪽에 있음), REST: 베이스에 서서 기다리는 자리(다음 베이스 쪽 모서리에 한 발을 올림)
export const EDGE = { 1: 0.457, 2: 0.229, 3: 0.457, 4: 0.30 }, RC = { 1: 0.50, 2: 0.38, 3: 0.50, 4: 0.42 }, INTO = { 1: -0.11, 2: 0, 3: -0.14, 4: -0.15 }, REST = { 1: 0.42, 2: 0.20, 3: 0.42 };
const CORNER = [[0, 0], [B, 0], [B, B], [0, B], [0, 0]], DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const NAME = { 1: '투수', 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수', 6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수', B: '타자', R1: '1루 주자', R2: '2루 주자', R3: '3루 주자' };
export const BASE_KO = { 1: '1루', 2: '2루', 3: '3루', 4: '홈' };
export const FV = { 1: 6.2, 2: 6.0, 3: 6.5, 4: 7.0, 5: 6.7, 6: 7.1, 7: 7.1, 8: 7.5, 9: 7.1 }, ARM = { 1: 33, 2: 35, 3: 32, 4: 32, 5: 36, 6: 36, 7: 37, 8: 38, 9: 39 };
// OVER: 1루를 지나 곧장 달려 나가며 멈추는 거리(m)
export const OVER = 7;
export const TAU = 0.62, VR = 7.9, VB = 7.7;
// 공을 잡은 뒤 송구 동작으로 넘어갈 수 있는 때(그 동작의 초)
export const CUT = { Field: 0.62, FieldFH: 0.64, FieldBH: 0.62, Receive: 0.42, CatchHigh: 0.56, JumpCatch: 0.70, Dive: 1.28, Stretch: 0.70, TagLow: 0.88, TagRun: 0.42, CatchSet: 0.2, PopUp: 0.3, Block: 0.6 };
export const ZONE = { bottom: 0.5, top: 1.05 };

// 이웃한 씨앗(1, 2, 3…)은 처음 나오는 난수들이 서로 비슷함. 플레이마다 하나씩 늘려 쓰는 씨앗은 이것으로 뒤섞어서 넘김
export const stir = (n) => { for (let i = 0; i < 2; i++) n = Math.imul(n ^ n >>> 16, 0x45d9f3b); return (n ^ n >>> 16) >>> 0; };
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// 주루 길: 홈에서부터 잰 거리 s와 바깥쪽으로 벗어난 거리 o → 자리와 방향. turn: 베이스를 돌아 나갈 때 모퉁이를 둥글게 도는 정도(0이면 곧장)
export function pathAt(s, o = 0, turn = 0) {
  s = clamp(s, 0, 4 * B - 1e-6); const leg = Math.min(3, Math.floor(s / B)), at = (k, q) => { const c = CORNER[k], d = DIR[k]; return [c[0] + d[0] * q + d[1] * o, c[1] + d[1] * q - d[0] * o]; }, q = s - leg * B, w = 3.0;
  let p = at(leg, q), d = [...DIR[leg]];
  const mix = (k, a, e) => { const p2 = at(k, a), d2 = DIR[k]; p = [p[0] + (p2[0] - p[0]) * e, p[1] + (p2[1] - p[1]) * e]; d = [d[0] + (d2[0] - d[0]) * e, d[1] + (d2[1] - d[1]) * e]; };
  if (turn > 0) { if (q > B - w && leg < 3) mix(leg + 1, q - B, ss(q, B - w, B + w) * turn); else if (q < w && leg > 0) mix(leg - 1, B + q, (1 - ss(q, -w, w)) * turn); }
  const l = Math.hypot(...d) || 1; return { p, d: [d[0] / l, d[1] / l] };
}
// 송구가 w(m)를 가는 시간 어림: 멀수록 공기저항으로 느려짐
export const fly = (w, arm) => (w / (w > 58 ? arm : clamp(w * 1.5 + 12, 15, arm))) * (1.03 + w * 0.0042);
// 지금 빠르기 v에서 거리 D를 가는 시간
export function runTime(D, v, vmax) { if (D <= 0) return 0; let t = D / vmax + TAU * (1 - v / vmax); for (let i = 0; i < 6; i++) { const e = Math.exp(-t / TAU), f = vmax * t - (vmax - v) * TAU * (1 - e) - D, g = vmax - (vmax - v) * e; t = Math.max(0.01, t - f / Math.max(0.5, g)); } return t; }
// 타구의 회전(rpm, + 는 역회전): 낮게 뻗는 공은 적게, 높이 뜨는 공은 많이 돎. 땅볼은 앞으로 구름
export const backspin = (angle) => Math.max(-1200, Math.min(2900, 92 * angle - 250));
