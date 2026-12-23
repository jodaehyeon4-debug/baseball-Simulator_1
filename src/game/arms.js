// 구종을 고를 때 쓰는 것: 짧은 이름, 내가 던질 여덟 가지, 휘는 모양을 그린 작은 그림.
import { BEND, PITCHES } from '../play/pitches.js';

const NAME = { four: '직구', two: '투심', cutter: '커터', slider: '슬라이더', sweeper: '스위퍼', curve: '커브', kcurve: '너클커브', slurve: '슬러브', change: '체인지업', kick: '킥 체인지업', split: '스플리터', fork: '포크볼', palm: '팜볼', screw: '스크루볼', knuckle: '너클볼', eephus: '이퓨스' };
export const pitchName = (t) => NAME[t] || PITCHES[t]?.name || t;

// 던질 공은 여덟 가지까지. 따로 고르지 않았으면 이대로 던짐
export const SLOTS = 8, ARSENAL = ['four', 'slider', 'curve', 'change', 'sweeper', 'fork', 'kick', 'knuckle'];
export const cleanArms = (L) => { const k = [...new Set(Array.isArray(L) ? L : [])].filter((t) => PITCHES[t]).slice(0, SLOTS); return k.length > 1 ? k : [...ARSENAL]; };

export const KIND_KO = { fast: '빠른 공', side: '옆으로 휘는 공', drop: '떨어지는 공', slow: '느린 공' };
// 구종 단추에 그리는 작은 그림: 곧은 공은 점, 휘는 공은 화살표, 너클볼은 물결, 느린 공은 무지개
export function bendIcon(t) {
  const [x, y] = BEND[t] || [0, 0], l = Math.hypot(x, y); let d;
  if (t === 'knuckle') d = '<path d="M16 3c-6 4 6 7 0 11s6 7 0 11"/><path class="h" d="M11.5 22.5 16 29l4-7z"/>'; else if (t === 'eephus') d = '<path d="M4 24C7 4 22 3 25 19"/><path class="h" d="M20.5 18.5 26 26l3.5-8.5z"/>'; else if (!l) d = '<circle cx="16" cy="16" r="11"/><circle class="h" cx="16" cy="16" r="4.5"/>';
  else { const L = 9 + l * 15, u = x / l, v = -y / l, s = 16 - (L / 2) * u, q = 16 - (L / 2) * v, ex = s + u * L, ey = q + v * L, bx = ex - u * 8, by = ey - v * 8, f = (n) => n.toFixed(1); d = `<path d="M${f(s)} ${f(q)}L${f(bx)} ${f(by)}"/><path class="h" d="M${f(ex + u * 1.5)} ${f(ey + v * 1.5)}L${f(bx - v * 6)} ${f(by + u * 6)}L${f(bx + v * 6)} ${f(by - u * 6)}z"/>`; }
  return `<svg class="bend" viewBox="0 0 32 32" aria-hidden="true">${d}</svg>`;
}
