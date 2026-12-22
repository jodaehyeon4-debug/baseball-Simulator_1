// 야구장 치수·땅 종류·담장 (blender/field_common.py와 같은 값) — 엔진 좌표(x=1루 쪽, y=3루 쪽, h=높이), 미터
export const BASE = 27.43;
export const RUBBER_FRONT = 18.44;
export const MOUND_CENTER = 17.98;
export const MOUND_R = 2.74;
export const GRASS_ARC = 28.96;
export const HOME_CIRCLE = 3.96;
export const CUTOUT = 2.74;
export const PATH_HALF = 0.91;
export const WALL_LINE = 98.0, WALL_CENTER = 122.0, WALL_H = 3.0, FOUL_WALL_H = 1.35, TRACK = 4.6;
export const POLES = [{ x: WALL_LINE, y: 0, r: 0.18, h: 26 }, { x: 0, y: WALL_LINE, r: 0.18, h: 26 }];   // 담장 선 위
export const BASES = {
  '1B': { x: BASE - 0.19, y: 0.19 }, '2B': { x: BASE, y: BASE }, '3B': { x: 0.19, y: BASE - 0.19 },
};
const S2 = Math.SQRT2;
const deg = (r) => (r * 180) / Math.PI;

export function wallRadius(thetaDeg) {
  const t = Math.min(Math.max(thetaDeg, 0), 90);
  return WALL_LINE + (WALL_CENTER - WALL_LINE) * Math.pow(Math.sin((2 * t * Math.PI) / 180), 1.3);
}

function catmull(points, n) {
  const out = [];
  const P = [points[0], ...points, points[points.length - 1]];
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
        + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3)));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

// 관중석 앞 벽(경기장 경계) — 극좌표 표(각도 → 반지름)
const PERIM = (() => {
  const arc = [];
  for (let t = 0; t <= 90; t++) arc.push([wallRadius(t) * Math.cos((t * Math.PI) / 180), wallRadius(t) * Math.sin((t * Math.PI) / 180)]);
  const left = catmull([[-5, 98], [-12, 50], [-15, 22], [-14.5, 6], [-12.73, -12.73]], 10);
  const right = catmull([[-12.73, -12.73], [6, -14.5], [22, -15], [50, -12], [98, -5]], 10);
  const pts = [...arc, ...left, ...right.slice(1)];
  const rows = pts.map(([x, y]) => {
    let a = deg(Math.atan2(y, x));
    if (a < -45) a += 360;
    return [a, Math.hypot(x, y)];
  }).sort((p, q) => p[0] - q[0]);
  return rows;
})();

export function perimeterRadius(x, y) {
  let a = deg(Math.atan2(y, x));
  if (a < -45) a += 360;
  const T = PERIM;
  if (a <= T[0][0]) return T[0][1];
  if (a >= T[T.length - 1][0]) return T[T.length - 1][1];
  let lo = 0, hi = T.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m][0] <= a) lo = m; else hi = m; }
  const k = (a - T[lo][0]) / (T[hi][0] - T[lo][0] || 1);
  return T[lo][1] + (T[hi][1] - T[lo][1]) * k;
}

export const isFair = (x, y) => x >= 0 && y >= 0;

// 파울 지역의 벽: 홈 바로 뒤에서 시작해 두 폴대까지 가는 두 줄 [x, y, 벽을 따라 잰 거리]
const SIDES = [(a) => a >= 225, (a) => a >= 90 && a <= 225].map((on, i) => {
  const L = PERIM.map(([a, r]) => [a < 0 ? a + 360 : a, r]).filter(([a]) => on(a)).sort((p, q) => (i ? q[0] - p[0] : p[0] - q[0])).map(([a, r]) => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180), 0]);
  for (let k = 1; k < L.length; k++) L[k][2] = L[k - 1][2] + Math.hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1]);
  return L;
});
// 파울 지역 벽 바깥의 자리: [벽에서 떨어진 거리, 홈 바로 뒤에서 벽을 따라 잰 거리]
export function foulLine(x, y) {
  let d = 1e9, s = 0;
  const L = SIDES[x > y ? 0 : 1];
  for (let k = 1; k < L.length; k++) {
    const [ax, ay, as] = L[k - 1], [bx, by, bs] = L[k], ux = bx - ax, uy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)));
    const e = Math.hypot(x - ax - ux * t, y - ay - uy * t);
    if (e < d) { d = e; s = as + (bs - as) * t; }
  }
  return [d, s];
}

// 땅 종류: 'grass' | 'dirt' | 'track' | 'outside'
export function surfaceAt(x, y) {
  const r = Math.hypot(x, y);
  const fair = isFair(x, y);
  const th = deg(Math.atan2(y, x));
  const P = perimeterRadius(x, y);
  const boundary = fair ? Math.max(P, wallRadius(th)) : P;
  if (r > boundary + 0.5) return 'outside';
  if (fair && r > wallRadius(th) - TRACK) return 'track';
  if (!fair && r > P - 3.0) return 'track';
  const fx = RUBBER_FRONT / S2, mx = MOUND_CENTER / S2;
  const arc = Math.hypot(x - fx, y - fx) < GRASS_ARC && x > -PATH_HALF && y > -PATH_HALF;
  const lo = PATH_HALF, hi = BASE - PATH_HALF, r0 = 4.0, cx = hi - r0;
  let infieldGrass = x > lo && y > lo && x < hi && y < hi;
  if (x > cx && y > cx && Math.hypot(x - cx, y - cx) > r0) infieldGrass = false;
  const path = (Math.abs(y) < PATH_HALF && x > 0 && x < BASE) || (Math.abs(x) < PATH_HALF && y > 0 && y < BASE);
  const home = Math.hypot(x - 0.16, y - 0.16) < HOME_CIRCLE;
  const cut = Math.hypot(x - BASE, y) < CUTOUT || Math.hypot(x, y - BASE) < CUTOUT || Math.hypot(x - BASE, y - BASE) < CUTOUT;
  const mound = Math.hypot(x - mx, y - mx) < MOUND_R;
  if ((arc && !infieldGrass) || path || home || cut || mound) return 'dirt';
  return 'grass';
}
