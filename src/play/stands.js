// 담장이나 그물을 넘어간 공의 뒷이야기: 관중석, 전광판, 가운데 벽, 지붕에 부딪혀 튀다가 멈춤. 판정은 이미 끝났으므로 눈에 보이는 길만 이어 붙임
// 높이와 자리는 야구장 모델(blender/pro/park.py)과 같은 값
import { wallRadius, perimeterRadius, foulLine, isFair, WALL_H, FOUL_WALL_H, POLES } from './field.js';
import { airAccel, R } from './physics.js';

const S2 = Math.SQRT1_2, deg = (r) => (r * 180) / Math.PI;
// 층계 자리: d0에서 시작해 한 줄마다 앞뒤로 tread, 위로 r0→r1만큼 올라감
const rows = (d0, z0, n, tread, r0, r1, first = 0) => { const L = []; let z = z0; for (let i = 0; i < n; i++) { z += i || first ? r0 + ((r1 - r0) * i) / Math.max(1, n - 1) : 0; L.push([d0 + tread * (i + 1), z]); } return L; };
const OUT = rows(1.6, WALL_H + 0.05, 13, 0.82, 0.4, 0.4, 1), LOW = rows(1.9, FOUL_WALL_H + 0.1, 20, 0.8, 0.33, 0.42), dL = LOW[19][0], zL = LOW[19][1], dU = dL - 4.6, zU = zL + 3.9, UP = rows(dU + 1.5, zU + 0.1, 15, 0.78, 0.44, 0.52), dT = UP[14][0], zT = UP[14][1];
const step = (L, d) => { for (const [e, z] of L) if (d < e) return z; return null; };
const SIGN = { th: (63.5 * Math.PI) / 180, s: 146.18, w: 16.6, lo: 12.2, hi: 27 };                      // 왼쪽 가운데의 전광판

// (x, y)에서 높이 z 바로 아래에 있는 것: { z 윗면 높이, k 종류, slope 기운 정도(바깥으로 갈수록 높아지는 비율) }
export function below(x, y, z = 1e9) {
  const r = Math.hypot(x, y), G = { z: 0, k: 'ground', slope: 0 };
  if (isFair(x, y)) {
    const th = deg(Math.atan2(y, x)), d = r - wallRadius(th); if (d < 0) return G;
    if ((th >= 5 && th <= 36.25) || (th >= 53.75 && th <= 85)) return d < 1.6 ? { z: WALL_H, k: 'rail', slope: 0 } : d < OUT[12][0] ? { z: step(OUT, d), k: 'seat', slope: 0.49 } : d < OUT[12][0] + 3 ? { z: OUT[12][1], k: 'deck', slope: 0 } : G;
    if (th >= 38.75 && th <= 51.25) return d < 0.5 ? { z: WALL_H, k: 'rail', slope: 0 } : d < 3.2 ? { z: WALL_H - 0.4, k: 'ground', slope: 0 } : d < 4.2 ? { z: 9.5, k: 'wall', slope: 0 } : G;
    return d < 0.5 ? { z: WALL_H, k: 'rail', slope: 0 } : G;
  }
  if (r < perimeterRadius(x, y)) return G; const [d, s] = foulLine(x, y);
  if (s < 84) { const a = (dT + 3 - d) / (dT + 2.5 - dU); if (a >= 0 && a <= 1) { const zr = zT + 5.6 + 2.8 * a ** 0.8; if (z >= zr) return { z: zr, k: 'roof', slope: -0.15 }; } if (d >= dU && d < dT + 1.4 && z >= zU - 0.3) return d < dU + 1.5 ? { z: zU + 0.7, k: 'rail', slope: 0 } : { z: step(UP, d) ?? zT, k: 'seat', slope: d < dT ? 0.61 : 0 }; }
  return d < 1.9 ? { z: FOUL_WALL_H, k: 'rail', slope: 0 } : d < dL ? { z: step(LOW, d), k: 'seat', slope: 0.47 } : d < dL + 4.5 ? { z: zL, k: 'deck', slope: 0 } : G;
}

/**
 * tr(담장, 폴대, 파울 지역 벽 위에서 끝난 길)에 그다음 길을 이어 붙임.
 * tr.past = { hits: [{ t, x, y, h, k, v }], rest(멈춘 때), carry(가린 것이 없다면 땅에 떨어졌을 거리), out(관중석 밖), sign(전광판) }
 */
export function beyond(tr, seed = Math.round(Math.abs(tr.end.x * 97 + tr.end.y * 1013 + tr.end.h * 31)) + 1) {
  if (tr.past) return tr.past; const E = tr.end, dt = 1 / 240, w = E.w || [0, 0, 0], hits = []; let p = [E.x, E.y, E.h], v = [...(E.v || [0, 0, 0])], t = E.t, n = 0, q0 = seed >>> 0 || 7;
  const rnd = () => { q0 ^= q0 << 13; q0 >>>= 0; q0 ^= q0 >> 17; q0 ^= q0 << 5; q0 >>>= 0; return q0 / 4294967296; };
  const past = (tr.past = { hits, rest: 0, carry: carryOf(p, v, w), out: false, sign: false }), hit = (k, s) => hits.push({ t, x: p[0], y: p[1], h: p[2], k, v: s });
  if (tr.events.hitPole) { const P = POLES.reduce((a, b) => (Math.hypot(p[0] - a.x, p[1] - a.y) < Math.hypot(p[0] - b.x, p[1] - b.y) ? a : b)), l = Math.hypot(p[0] - P.x, p[1] - P.y) || 1, nx = (p[0] - P.x) / l, ny = (p[1] - P.y) / l, c = v[0] * nx + v[1] * ny; hit('pole', Math.abs(c)); if (c < 0) { v[0] -= 1.45 * c * nx; v[1] -= 1.45 * c * ny; } p[0] = P.x + nx * (P.r + R + 0.01); p[1] = P.y + ny * (P.r + R + 0.01); }
  const ex = Math.cos(SIGN.th), ey = Math.sin(SIGN.th);
  for (let last = below(p[0], p[1], p[2]); t < E.t + 15; ) {
    const a = airAccel(v, w), o = [...p]; for (let i = 0; i < 3; i++) { v[i] += a[i] * dt; p[i] += v[i] * dt; } t += dt; const s0 = o[0] * ex + o[1] * ey, s1 = p[0] * ex + p[1] * ey;
    if (s0 < SIGN.s && s1 >= SIGN.s && Math.abs(p[1] * ex - p[0] * ey) < SIGN.w && p[2] > SIGN.lo && p[2] < SIGN.hi) { const c = v[0] * ex + v[1] * ey; hit('sign', c); past.sign = true; v[0] = (v[0] - c * ex) * 0.75 - c * ex * 0.22; v[1] = (v[1] - c * ey) * 0.75 - c * ey * 0.22; v[2] *= 0.75; p = o; }
    if (p[2] > 30) { if (++n % 2 === 0) tr.samples.push({ t, x: p[0], y: p[1], h: p[2] }); continue; }                      // 어떤 구조물보다 높음
    let S = below(p[0], p[1], o[2] + 0.05); const r = Math.hypot(p[0], p[1]) || 1, c = (v[0] * p[0] + v[1] * p[1]) / r;
    if (S.z > last.z + 0.62 && p[2] < S.z - 0.15) { hit('wall', Math.hypot(v[0], v[1])); v[0] *= -0.35; v[1] *= -0.35; p[0] = o[0]; p[1] = o[1]; S = last; }          // 앞이나 옆을 막은 벽: 온 쪽으로 튀어 나옴
    if (p[2] <= S.z + R && v[2] < Math.max(0.5, c * S.slope)) {
      const m = Math.hypot(1, S.slope), nx = (-S.slope * p[0]) / r / m, ny = (-S.slope * p[1]) / r / m, nz = 1 / m, k = Math.min(0, v[0] * nx + v[1] * ny + v[2] * nz), soft = S.k === 'ground', e = soft ? 0.38 : 0.34 + 0.2 * rnd(), f = soft ? 0.66 : 0.56, side = soft ? 0 : (rnd() - 0.5) * 0.7 * -k; if (-k > 0.8) hit(S.k, -k); if (S.k === 'ground' && r > (isFair(p[0], p[1]) ? wallRadius(deg(Math.atan2(p[1], p[0]))) : perimeterRadius(p[0], p[1])) + 6) past.out = true;
      const V = [v[0] - k * nx, v[1] - k * ny, v[2] - k * nz]; v = [V[0] * f - k * e * nx - (side * p[1]) / r, V[1] * f - k * e * ny + (side * p[0]) / r, V[2] * f - k * e * nz]; p[2] = S.z + R; if (Math.hypot(...v) < 1.5) { past.rest = t; tr.samples.push({ t, x: p[0], y: p[1], h: p[2] }); break; }
    }
    last = S; if (++n % 2 === 0) tr.samples.push({ t, x: p[0], y: p[1], h: p[2] });
  }
  past.rest ||= t; tr.end = { t, x: p[0], y: p[1], h: p[2] }; return past;
}
// 막는 것이 없을 때 땅에 닿을 거리(m): 중계에서 말하는 비거리
function carryOf(p, v, w) { p = [...p]; v = [...v]; for (let i = 0; i < 240 * 9 && p[2] > 0; i++) { const a = airAccel(v, w); for (let j = 0; j < 3; j++) { v[j] += a[j] / 240; p[j] += v[j] / 240; } } return Math.hypot(p[0], p[1]); }
