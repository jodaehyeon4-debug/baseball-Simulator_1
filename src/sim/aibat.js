// 컴퓨터 타자: 공이 손을 떠난 뒤 휘두를지 참을지 정하고, 휘둘렀다면 얼마나 잘 맞았는지를 정한다.
// 가운데로 몰린 공은 잘 치고, 구석·유인구·빠르기가 달라진 공에는 헛스윙하거나 빗맞는다.
import { PITCHES } from '../play/pitches.js';
import { batContact, foulHit } from './pitching.js';
import { ZONE } from './base.js';
import { clamp } from './body.js';

const TRICK = { four: 0.03, two: 0.06, cutter: 0.09, slider: 0.15, curve: 0.14, change: 0.14, split: 0.17, sweeper: 0.16, slurve: 0.14, kcurve: 0.15, fork: 0.18, palm: 0.12, knuckle: 0.17, screw: 0.13, eephus: 0.06 };
const HW = 0.2525, gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
// 존에서 벗어난 거리(m). 안이면 0보다 작음
export const offZone = ([x, h]) => Math.max(Math.abs(x) - HW, h - ZONE.top - 0.0366, ZONE.bottom - 0.0366 - h);

// seen: 이번 타석에서 앞서 본 공들 [{ type, kmh, to }], skill: 0(약함)~1(강함)
export function aiSwing(P, { seen = [], skill = 0.5, take = false } = {}) {
  const r = P.r, p = P.p, to = p.to, kmh = P.pt.kmh, d = offZone(to), st = P.state, last = seen[seen.length - 1], two = st.strikes === 2, tr = TRICK[p.type] ?? 0.1, bounce = to[1] < 0.12;
  const same = seen.filter((q) => q.type === p.type && Math.hypot(q.to[0] - to[0], q.to[1] - to[1]) < 0.18).length, jump = last ? Math.abs((last.kmh || PITCHES[last.type].kmh) - kmh) : 0; // 같은 공이 이어지면 눈에 익고, 빠르기가 달라지면 헷갈림
  let go = d <= 0 ? 0.6 + (two ? 0.3 : 0) + clamp(-d / 0.2, 0, 1) * 0.16 - (st.balls === 3 && !two ? 0.3 : 0) : (0.42 + tr * 1.1 + (two ? 0.22 : 0) + jump * 0.004 - skill * 0.18) * Math.exp(-d / 0.12) - (st.balls === 3 ? 0.06 : 0);
  if (take || bounce && r() < 0.55) go = 0; if (r() > go) return null;
  const c = Math.min(1.3, Math.hypot(to[0] / 0.26, (to[1] - 0.8) / 0.33)), sd = clamp(0.018 + tr * 0.05 + jump * 0.0008 + c * 0.004 - same * 0.006 - skill * 0.008, 0.008, 0.06), sa = clamp(0.055 + c * 0.06 + tr * 0.34 - same * 0.02 - skill * 0.03 + Math.max(0, d) * 0.5, 0.02, 0.24);
  const e = gauss(r) * sd - (kmh < 132 && jump > 9 ? 0.017 : 0), aim = [to[0] + gauss(r) * sa, to[1] + gauss(r) * sa * 0.9 - 0.008], k = batContact({ e, W: 0.05, R: 0.2, aim, at: to, left: P.batter.b.left, r, power: (skill - 0.5) * 5 - c * 2 });
  if (k.kind === 'miss') return { clip: P.swingClip, miss: true, why: k.why }; if (k.kind === 'fair' && r() < clamp(0.74 - k.q * 0.62, 0.1, 0.62)) return { clip: P.swingClip, hit: foulHit(r), q: k.q, foul: true };
  return { clip: P.swingClip, hit: k.hit, q: k.q, foul: k.kind === 'foul' };
}
// 포수가 내는 사인: 볼카운트와 앞서 던진 공을 보고 구종과 자리를 고름. 자리는 [가로, 높이]
export function catcherSign(st, { arms, seen = [], left = false, r = Math.random }) {
  const out = left ? -1 : 1, has = (...L) => L.find((t) => arms.includes(t)), last = seen[seen.length - 1], fast = has('four', 'two', 'cutter') || arms[0], slow = has('change', 'curve', 'split', 'fork', 'kcurve', 'palm') || arms[arms.length - 1], bend = has('slider', 'sweeper', 'slurve', 'curve', 'cutter') || slow, k = r();
  const P = (type, x, h, say) => ({ type, to: [x * out, h], say }), ahead = st.strikes === 2 && st.balls < 3, behind = st.balls >= 2 && st.balls > st.strikes + 0.5;
  if (ahead) return last?.type === fast ? (k < 0.5 ? P(bend, 0.31, 0.44, '바깥쪽 낮게') : P(slow, 0.12, 0.42, '낮게')) : k < 0.4 ? P(fast, 0.1, 1.09, '높게') : P(bend, 0.31, 0.44, '바깥쪽 낮게');
  if (behind) return k < 0.75 ? P(fast, 0.12, 0.68, '바깥쪽 낮게') : P(slow, 0.05, 0.6, '낮게'); if (last?.type === fast && k < 0.6) return k < 0.3 ? P(slow, 0.13, 0.54, '바깥쪽 낮게') : P(bend, 0.2, 0.58, '바깥쪽 낮게');
  return k < 0.45 ? P(fast, 0.18, 0.58, '바깥쪽 낮게') : k < 0.75 ? P(fast, -0.17, 0.72, '몸쪽') : P(bend, 0.18, 0.6, '바깥쪽 낮게');
}
