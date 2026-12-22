// 땅 높이(m): 마운드만 볼록하고 나머지는 평평. 투수판 둘레는 평평하고 앞쪽은 30cm마다 2.5cm씩 낮아짐
import { RUBBER_FRONT, MOUND_CENTER, MOUND_R } from '../play/field.js';
const S2 = Math.SQRT1_2, MX = MOUND_CENTER * S2, MOUND_H = 0.254, ss = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function groundH(x, y) {
  const dx = x - MX, dy = y - MX, d = Math.hypot(dx, dy); if (d >= MOUND_R) return 0;
  const f = -(dx + dy) * S2, l = (dx - dy) * S2, rf = f + (RUBBER_FRONT - MOUND_CENTER); // rf: 투수판 앞끝에서 홈 쪽으로 나아간 거리
  let h = MOUND_H; if (rf > 0.15) h -= (rf - 0.15) * 0.0833;
  const side = Math.max(Math.abs(l) - 0.76, 0), back = Math.max(-rf - 0.72, 0), q = Math.hypot(side, back); h -= q * 0.155;
  h = Math.min(h, (MOUND_R - d) * 0.23); return Math.max(0, h * ss(MOUND_R - d, -0.02, 0.35) + 0.004 * ss(MOUND_R - d, 0, 0.3));
}
