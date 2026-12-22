// 상황 모음: 역할마다 어떤 상황이 있는지, 상황 하나를 실제 판으로 까는 법.
import { INFIELD } from './infield.js';
import { OUTFIELD } from './outfield.js';
import { UMPIRE } from './umpire.js';
import { RUNNER } from './runner.js';
import { BATTER } from './batter.js';
import { PITCHER } from './pitcher.js';
import { CATCHER } from './catcher.js';
import { PRACTICE } from './practice.js';
import { rng } from '../../sim/base.js';
import { DEALS } from '../deals.js';

export const ALL = [...INFIELD, ...OUTFIELD, ...RUNNER, ...UMPIRE, ...BATTER, ...PITCHER, ...CATCHER, ...PRACTICE];
export const byId = (id) => ALL.find((s) => s.id === id);
// 타구를 골라 돌려 볼 필요가 없어서 그때그때 까는 상황
const QUICK = new Set(['r1-steal', 'u1-balk', 'u0-zone', 'b-atbat', 'b-bunt', 'b-sacfly', 'b-d3', 'c-steal', 'c-catch', 'c-d3', 'p-inning', 'p-pick', 'x-bat', 'x-derby', 'x-pitch']);
// 나머지는 미리 깔아 둔 판(deals.js)을 씀. byLevel: 난이도에 따라 판이 달라지는가
export const needsBake = (s) => !QUICK.has(s.id), byLevel = (s) => s.rounds?.length > 2;
const last = {};
function prepared(s, seed, level) { const L = DEALS[s.id]?.[byLevel(s) ? level : 0]; if (!L?.length) return null; let i = seed % L.length; if (seed >= 1e6 && last[s.id] === i) i = (i + 1) % L.length; last[s.id] = i; return L[i]; }   // 같은 판이 잇달아 나오지 않게
const plain = (s, seed) => { const d = { ...s, seed, key: s.id + seed, pitch: s.pitch || { type: 'four', to: [0.02, 0.7] } }; if (s.askFor) d.o = { ...d.o, askFor: s.askFor }; return d; };
// 상황이 스스로 고른 것만(미리 깔 때 씀)
export const rawDeal = (s, seed, level) => { const r = rng(seed), d = plain(s, seed); return s.rounds ? s.rounds(d, r, level) : s.deal(d, r); };
// 상황 → 바로 할 수 있는 판. 여러 번 이어 하는 상황은 list에 판마다 다른 것을 담음. fresh: 미리 깐 판을 쓰지 않음, set: 그 판을 씀
export function deal(s, { seed = 1e6 + ((Math.random() * 1e9) | 0), level = 1, opt, fresh = false, set } = {}) {
  if (s.opts) s = { ...s, opt: Object.fromEntries(s.opts.map((o) => { const v = opt?.[o.id]; return [o.id, o.L.some(([k]) => k === v) ? v : o.v]; })) };
  const e = set || (fresh || !needsBake(s) ? null : prepared(s, seed, level)); if (e) seed = e.s; const d = plain(s, seed), v = e ? structuredClone(e.v) : s.rounds || s.deal ? rawDeal(s, seed, level) : null;
  if (s.rounds) { d.list = v.map((x, i) => ({ state: d.state, ...x, seed: x.seed ?? seed + i, key: d.key + '-' + i, o: { ...d.o, ...x.o }, pitch: x.pitch || d.pitch })); if (d.list[0].state) d.state = d.list[0].state; } else Object.assign(d, v);
  return d;
}
