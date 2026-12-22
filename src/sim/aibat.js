// 컴퓨터 타자: 공이 손을 떠난 뒤 휘두를지 참을지 정하고, 휘둘렀다면 얼마나 잘 맞았는지를 정한다.
// 가운데로 몰린 공은 잘 치고, 구석·유인구·빠르기가 달라진 공에는 헛스윙하거나 빗맞는다.
import { PITCHES } from '../play/pitches.js';
import { batContact } from './pitching.js';
import { ZONE } from './base.js';
import { clamp } from './body.js';

const TRICK = { four: 0, two: 0.05, cutter: 0.08, slider: 0.15, curve: 0.13, change: 0.13, split: 0.17, sweeper: 0.16, slurve: 0.13, kcurve: 0.15, fork: 0.18, palm: 0.1, knuckle: 0.17, screw: 0.12, eephus: 0.05 };
const HW = 0.2525, gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
// 존에서 벗어난 거리(m). 안이면 0보다 작음
export const offZone = ([x, h]) => Math.max(Math.abs(x) - HW, h - ZONE.top - 0.0366, ZONE.bottom - 0.0366 - h);

// seen: 이번 타석에서 앞서 본 공들 [{ type, kmh, to }], skill: 0(약함)~1(강함)
export function aiSwing(P, { seen = [], skill = 0.5, take = false } = {}) {
  const r = P.r, p = P.p, to = p.to, kmh = P.pt.kmh, d = offZone(to), st = P.state, last = seen[seen.length - 1], two = st.strikes === 2, tr = TRICK[p.type] ?? 0.1, bounce = to[1] < 0.12;
  const same = seen.filter((q) => q.type === p.type && Math.hypot(q.to[0] - to[0], q.to[1] - to[1]) < 0.16).length, jump = last ? Math.abs((last.kmh || PITCHES[last.type].kmh) - kmh) : 0; // 같은 공이 이어지면 눈에 익고, 빠르기가 달라지면 헷갈림
  let go = d <= 0 ? 0.62 + (two ? 0.3 : 0) + clamp(-d / 0.2, 0, 1) * 0.16 - (st.balls === 3 && !two ? 0.35 : 0) : (0.34 + tr + (two ? 0.2 : 0) - skill * 0.16) * Math.exp(-d / 0.11) - (st.balls === 3 ? 0.08 : 0);
  if (take || bounce && r() < 0.6) go = 0; if (r() > go) return null;
  const sd = clamp(0.021 + tr * 0.06 + jump * 0.0006 - same * 0.004 - skill * 0.007, 0.008, 0.06), c = Math.min(1, Math.hypot(to[0] / 0.26, (to[1] - 0.8) / 0.33)), sa = clamp(0.034 + c * 0.05 + tr * 0.22 - same * 0.012 - skill * 0.018 + Math.max(0, d) * 0.35, 0.012, 0.2);
  const e = gauss(r) * sd - (kmh < 130 && jump > 10 ? 0.016 : 0), aim = [to[0] + gauss(r) * sa, to[1] + gauss(r) * sa * 0.9 - 0.008], k = batContact({ e, W: 0.05, R: 0.2, aim, at: to, left: P.batter.b.left, r, power: (skill - 0.5) * 5 - c * 2 });
  return k.kind === 'miss' ? { clip: P.swingClip, miss: true, why: k.why } : { clip: P.swingClip, hit: k.hit, q: k.q, foul: k.kind === 'foul' };
}
