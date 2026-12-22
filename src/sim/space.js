// 사람들이 서로 뚫고 지나가지 않게 설 자리를 고르는 셈
const off = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
// 선분 p-q와 a-b 사이의 거리(엇갈리면 0)
export const segGap = (p, q, a, b) => (side(p, q, a) * side(p, q, b) < 0 && side(a, b, p) * side(a, b, q) < 0 ? 0 : Math.min(off(p, a, b), off(q, a, b), off(a, p, q), off(b, p, q)));
// 꺾은선 L과 선분 p-q 사이의 거리
export const lineGap = (p, q, L) => { let m = 1e9; for (let i = 1; i < L.length; i++) m = Math.min(m, segGap(p, q, L[i - 1], L[i])); return m; };

const N = 12, WAY = 1.05, PASS = 0.9;
// 베이스 b를 비켜 설 자리. 둘레 열두 곳 가운데, 주자가 지나는 길 L에서 떨어져 있고 그 길을 건너지 않고 갈 수 있는 가까운 곳을 고름.
// p: 지금 자리, home: 베이스에서 마운드 쪽(서 있기 좋은 안쪽), keep: 앞서 고른 번호(자꾸 바꾸지 않게 함)
export function clearSpot(b, p, L, { r = 1.6, home = [0, 0], keep = -1 } = {}) {
  let best = null; const g0 = Math.min(PASS, lineGap(p, p, L)), hx = home[0] - b[0], hy = home[1] - b[1], hl = Math.hypot(hx, hy) || 1;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, e = [Math.cos(a), Math.sin(a)], q = [b[0] + e[0] * r, b[1] + e[1] * r], gap = lineGap(q, q, L), way = lineGap(p, q, L);
    const c = Math.hypot(q[0] - p[0], q[1] - p[1]) + 9 * Math.max(0, WAY - gap) + 14 * Math.max(0, g0 - 0.03 - way) - 0.5 * ((e[0] * hx + e[1] * hy) / hl) - (i === keep ? 0.7 : 0); if (!best || c < best.c) best = { c, i, q };
  }
  return best;
}
