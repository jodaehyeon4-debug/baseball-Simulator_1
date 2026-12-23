// 컴퓨터 타자: 공이 손을 떠난 뒤 휘두를지 참을지 정하고, 휘둘렀다면 얼마나 잘 맞았는지를 정한다.
// 가운데로 몰린 공은 잘 치고, 구석·유인구·빠르기가 달라진 공에는 헛스윙하거나 빗맞는다.
import { BEND, KIND, PITCHES } from '../play/pitches.js';
import { batContact, foulHit } from './pitching.js';
import { ZONE } from './base.js';
import { clamp } from './body.js';

const TRICK = { four: 0.03, two: 0.06, cutter: 0.09, slider: 0.15, curve: 0.14, change: 0.14, split: 0.17, sweeper: 0.16, slurve: 0.14, kcurve: 0.15, fork: 0.18, palm: 0.12, knuckle: 0.17, screw: 0.13, eephus: 0.06, kick: 0.17 };
const HW = 0.2525, gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
// 존에서 벗어난 거리(m). 안이면 0보다 작음
export const offZone = ([x, h]) => Math.max(Math.abs(x) - HW, h - ZONE.top - 0.0366, ZONE.bottom - 0.0366 - h);

// seen: 이번 타석에서 앞서 본 공들 [{ type, kmh, to }], skill: 0(약함)~1(강함), power: 타구에 더해지는 빠르기(m/s), weak: 약한 갈래, read: 이 구종을 얼마나 기다리고 있나(0~1. 한 가지만 자꾸 던지면 커짐)
// keen: 헛스윙이 줄어드는 정도(0~1. 경기에서는 한 타석이 짧아지고 인플레이가 늘도록 높여 줌)
export function aiSwing(P, { seen = [], skill = 0.5, weak = null, read = 0, power = 0, keen = 0, take = false } = {}) {
  const r = P.r, p = P.p, to = p.to, kmh = P.pt.kmh, d = offZone(to), st = P.state, last = seen[seen.length - 1], two = st.strikes === 2, soft = weak && KIND[p.type] === weak ? 1 : 0, tr = (TRICK[p.type] ?? 0.1) * (1 - 0.5 * read) + 0.07 * soft, bounce = to[1] < 0.12;
  const same = seen.filter((q) => q.type === p.type && Math.hypot(q.to[0] - to[0], q.to[1] - to[1]) < 0.18).length, jump = last ? Math.abs((last.kmh || PITCHES[last.type].kmh) - kmh) : 0; // 같은 공이 이어지면 눈에 익고, 빠르기가 달라지면 헷갈림
  let go = d <= 0 ? 0.6 + (two ? 0.3 : 0) + clamp(-d / 0.2, 0, 1) * 0.16 - (st.balls === 3 && !two ? 0.3 : 0) : (0.42 + tr * 1.1 + (two ? 0.22 : 0) + jump * 0.004 - skill * 0.18) * Math.exp(-d / 0.12) - (st.balls === 3 ? 0.06 : 0);
  if (take || bounce && r() < 0.55) go = 0; if (r() > go) return null;
  const c = Math.min(1.3, Math.hypot(to[0] / 0.26, (to[1] - 0.8) / 0.33)), k0 = (1 + 0.22 * soft) * (1 - 0.22 * read) * (1 - keen), sd = clamp((0.018 + tr * 0.05 + jump * 0.0008 + c * 0.004 - same * 0.006 - skill * 0.008) * k0, 0.008, 0.06), sa = clamp((0.055 + c * 0.06 + tr * 0.34 - same * 0.02 - skill * 0.03 + Math.max(0, d) * 0.5) * k0, 0.02, 0.24);
  const e = gauss(r) * sd - (kmh < 132 && jump > 9 ? 0.017 : 0), aim = [to[0] + gauss(r) * sa, to[1] + gauss(r) * sa * 0.9 - 0.008], k = batContact({ e, W: 0.05, R: 0.2, aim, at: to, left: P.batter.b.left, r, power: (skill - 0.5) * 5 - c * 2 + power });
  if (k.kind === 'miss') return { clip: P.swingClip, miss: true, why: k.why }; if (k.kind === 'fair' && r() < clamp(0.74 - k.q * 0.62, 0.1, 0.62)) return { clip: P.swingClip, hit: foulHit(r), q: k.q, foul: true };
  return { clip: P.swingClip, hit: k.hit, q: k.q, foul: k.kind === 'foul' };
}
// 포수가 내는 사인: 볼카운트와 앞서 던진 공, 타자가 약한 갈래를 보고 구종과 자리를 고름. 자리는 [가로, 높이]
// weak: 타자가 약한 갈래. 휘는 공은 휘어 나가는 쪽으로 불러서 가운데로 몰리지 않게 함(오른손 투수 기준)
export function catcherSign(st, { arms, seen = [], left = false, weak = null, r = Math.random }) {
  const out = left ? -1 : 1, last = seen[seen.length - 1], n = (t) => seen.slice(-3).filter((q) => q.type === t).length, ahead = st.strikes === 2 && st.balls < 3, behind = st.balls === 3 || st.balls >= 2 && st.strikes < 2, W = { fast: ahead ? 0.8 : behind ? 3 : 2.1, side: behind ? 0.6 : 1, drop: ahead ? 1.7 : behind ? 0.5 : 0.9, slow: behind ? 0.5 : 0.9 };
  const kinds = [...new Set(arms.map((t) => KIND[t]))], choose = (L, w) => { let k = r() * L.reduce((s, x) => s + w(x), 0); for (const x of L) if ((k -= w(x)) <= 0) return x; return L[L.length - 1]; }, kind = choose(kinds, (k) => W[k] * (k === weak ? 2.2 : 1) * (last && KIND[last.type] === k ? (k === 'fast' ? 0.55 : 0.7) : 1)), type = choose(arms.filter((t) => KIND[t] === kind), (t) => 1 / (1 + n(t)));
  const P = (x, h) => ({ type, to: [x, h], say: type === 'knuckle' ? '가운데로' : (Math.abs(x) < 0.08 ? '' : x * out > 0 ? '바깥쪽 ' : '몸쪽 ') + (h > 0.9 ? '높게' : h < 0.68 ? '낮게' : '') }), k = r(), T = BEND[type]?.[0] || 0, side = T < -0.3 ? 1 : T > 0.3 ? -1 : 0;
  if (type === 'knuckle') return P(0, 0.78); if (type === 'eephus') return P(0.05 * out, 0.86); if (kind === 'fast') return trim(ahead ? (k < 0.5 ? P(0.1 * out, 1.09) : P(0.27 * out, 0.62)) : behind ? P(0.12 * out, 0.68) : k < 0.55 ? P(0.18 * out, 0.58) : P(-0.17 * out, 0.74));
  if (side) return trim(ahead ? P(0.31 * side, 0.44) : behind ? P(0.1 * side, 0.6) : P(0.19 * side, k < 0.5 ? 0.54 : 0.6)); return trim(ahead ? P(0.05 * out, 0.41) : behind ? P(0.05 * out, 0.6) : P(0.07 * out, 0.53));
}
const trim = (s) => ({ ...s, say: s.say.trim() || '가운데로' });
